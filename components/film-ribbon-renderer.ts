import {
  BufferGeometry, CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry,
  RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, WebGLRenderer
} from "three";
import { cameraDepth, cameraFov, ribbonGeometry, viewScale } from "./film-ribbon-path";
import { characterArtwork } from "@/lib/character-artwork";

const frames = Object.values(characterArtwork);
const cellWidth = 320;
const cellHeight = 220;

async function paintAtlas() {
  const images = await Promise.all(frames.map(async name => {
    const image = new Image();
    image.src = `/art/${name}.webp`;
    await image.decode();
    return image;
  }));
  const canvas = document.createElement("canvas");
  canvas.width = cellWidth * frames.length;
  canvas.height = cellHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");

  const rail = ctx.createLinearGradient(0, 0, 0, cellHeight);
  for (const [stop, color] of [[0, "#3b1c0b"], [.009, "#ffdaa0"], [.021, "#a85d25"], [.047, "#71451e"], [.115, "#241909"], [.5, "#0a0810"], [.885, "#26190e"], [.951, "#72451c"], [.979, "#a66c35"], [.991, "#ffe2a2"], [1, "#3b1c0b"]] as const) {
    rail.addColorStop(stop, color);
  }
  ctx.fillStyle = rail;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  images.forEach((image, index) => {
    const left = index * cellWidth + 6;
    const width = cellWidth - 12;
    const height = cellHeight - 50;
    const cropHeight = Math.min(image.height, image.width * height / width);
    const cropWidth = Math.min(image.width, image.height * width / height);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, 25, width, height, 5);
    ctx.clip();
    ctx.drawImage(image, (image.width - cropWidth) / 2, (image.height - cropHeight) / 2, cropWidth, cropHeight, left, 25, width, height);
    const vignette = ctx.createLinearGradient(0, 25, 0, cellHeight - 25);
    vignette.addColorStop(0, "#120c0d70");
    vignette.addColorStop(.44, "#03080b00");
    vignette.addColorStop(1, "#160d0d77");
    ctx.fillStyle = vignette;
    ctx.fillRect(left, 25, width, height);
    ctx.restore();
  });

  // The 32px pitch divides each frame exactly, including at the texture repeat.
  for (const top of [7, cellHeight - 20]) {
    for (let left = 8; left < canvas.width; left += 32) {
      ctx.beginPath();
      ctx.roundRect(left - 1.5, top - 1.5, 18, 16, 2.4);
      ctx.fillStyle = "#c58345";
      ctx.fill();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.roundRect(left, top, 15, 13, 1.5);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }
  return canvas;
}

let atlasSource: Promise<HTMLCanvasElement> | undefined;
async function createAtlas() {
  const source = await (atlasSource ??= paintAtlas().catch(error => {
    atlasSource = undefined;
    throw error;
  }));
  const texture = new CanvasTexture(source);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  return texture;
}

const vertexShader = `
  uniform float time;
  uniform vec2 pointer;
  uniform float motionStrength;
  attribute float along;
  varying vec2 filmUv;
  varying vec3 filmPosition;
  varying float filmAlong;

  void main() {
    vec3 film = position;
    float foreground = smoothstep(-2., 3.5, film.z);
    float wave = sin(along * 13. - time * 1.08);
    float roll = (uv.y - .5) * sin(along * 22. - time * .68);
    film.xy += pointer * mix(.046, .24, foreground);
    film.y += wave * mix(.023, .072, foreground) + roll * .025;
    film.z += sin(along * 14. + time * .83) * .105 + roll * .16;
    film = mix(position, film, motionStrength);
    filmUv = uv;
    filmAlong = along;
    filmPosition = film;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(film, 1.);
  }
`;

const fragmentShader = `
  uniform sampler2D atlas;
  uniform float time;
  uniform float reveal;
  varying vec2 filmUv;
  varying vec3 filmPosition;
  varying float filmAlong;

  void main() {
    if (filmAlong > reveal) discard;
    vec2 uv = filmUv + vec2(-time * .030, 0.);
    vec4 film = texture2D(atlas, uv);
    if (film.a < .44) discard;

    float foreground = smoothstep(-1.8, 2.7, filmPosition.z);
    float softFocus = smoothstep(2.45, 4.05, filmPosition.z);
    if (softFocus > .02) {
      vec2 smear = vec2(.0027, .01) * softFocus;
      film.rgb = mix(film.rgb, (texture2D(atlas, uv + smear).rgb + texture2D(atlas, uv - smear).rgb) * .5, softFocus * .57);
    }
    float rim = step(filmUv.y, .114) + step(.886, filmUv.y);
    float edge = 1. - smoothstep(.007, .043, min(filmUv.y, 1. - filmUv.y));
    float horizonOffset = (filmPosition.x - .35 + filmPosition.z * .34) * .48;
    float horizon = exp(-horizonOffset * horizonOffset);
    float travellingLight = pow(.5 + .5 * sin(filmAlong * 34. - time * 1.6), 13.);
    float headLight = 1. - smoothstep(0., .035, reveal - filmAlong);
    film.rgb *= mix(vec3(.60, .65, .74), vec3(1.04, 1.02, 1.01), foreground);
    film.rgb += vec3(.36, .132, .025) * rim * (.27 + horizon * .73 + travellingLight * .51);
    film.rgb += vec3(.59, .249, .062) * edge * (.27 + horizon + travellingLight * .70 + headLight);
    gl_FragColor = vec4(film.rgb, 1.);
    #include <colorspace_fragment>
  }
`;

const smooth = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
export const ribbonEntranceDuration = 4.2;

export async function createFilmRibbon(canvas: HTMLCanvasElement, portrait: HTMLImageElement) {
  await portrait.decode();
  const renderer = new WebGLRenderer({ canvas, alpha: true, powerPreference: "low-power" });
  let atlas: CanvasTexture;
  try {
    atlas = await createAtlas();
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  atlas.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  let shaderFailed = false;
  renderer.debug.onShaderError = () => { shaderFailed = true; };
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(cameraFov, 1, .1, 30);
  camera.position.z = cameraDepth;
  const uniforms = {
    atlas: { value: atlas }, time: { value: 0 }, pointer: { value: [0, 0] },
    motionStrength: { value: 1 }, reveal: { value: 1 },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: DoubleSide });
  const ribbon = new Mesh(new BufferGeometry(), material);

  const portraitCanvas = document.createElement("canvas");
  const portraitContext = portraitCanvas.getContext("2d");
  if (!portraitContext) {
    atlas.dispose();
    renderer.dispose();
    throw new Error("Canvas is unavailable");
  }
  const portraitTexture = new CanvasTexture(portraitCanvas);
  portraitTexture.colorSpace = SRGBColorSpace;
  function refreshPortrait() {
    portraitCanvas.width = portrait.naturalWidth;
    portraitCanvas.height = portrait.naturalHeight;
    portraitContext!.drawImage(portrait, 0, 0);
    portraitTexture.needsUpdate = true;
  }
  refreshPortrait();
  const portraitMaterial = new MeshBasicMaterial({
    map: portraitTexture, transparent: true, depthWrite: false, alphaTest: .025, toneMapped: false,
  });
  const director = new Mesh(new PlaneGeometry(), portraitMaterial);
  director.frustumCulled = false;
  // The camera-facing portrait is depth-tested against the film, so the same mesh
  // can cross in front of the chair and behind the actor without a split in the path.
  scene.add(ribbon, director);
  let width = 0;
  let height = 0;
  let homeX = 0;
  let homeY = 0;
  let baseRatio = 1;
  let bufferRatio = 0;
  let resolution = 1;
  let busyFrames = 0;
  const context = renderer.getContext();
  const gl = "fenceSync" in context ? context : null;
  let frameFence: WebGLSync | null = null;

  return {
    resize(view: DOMRect, chair: DOMRect, compact: boolean, tablet: boolean) {
      if (width !== view.width || height !== view.height) {
        width = view.width;
        height = view.height;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        // Keep the bends stable in shallow viewports and on compact screens while the film still advances.
        uniforms.motionStrength.value = Math.min(compact ? .8 : 1, Math.max(0, (5 - camera.aspect) / 1.6) ** 2);
        ribbon.geometry.dispose();
        ribbon.geometry = ribbonGeometry(width, height, compact, tablet, frames.length);
        const budget = compact ? 680_000 : 1_350_000;
        baseRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.5, Math.sqrt(budget / (width * height)));
        bufferRatio = 0;
      }
      const unitsPerPixel = cameraDepth * viewScale / height;
      director.scale.set(chair.width * unitsPerPixel, chair.height * unitsPerPixel, 1);
      homeX = (chair.left + chair.width / 2 - view.left - width / 2) * unitsPerPixel;
      homeY = (height / 2 - chair.top - chair.height / 2 + view.top) * unitsPerPixel;
    },
    refreshPortrait,
    pace(frameTime: number, target: number) {
      busyFrames = frameTime > target * 1.7 ? busyFrames + 1 : Math.max(0, busyFrames - 1);
      if (busyFrames >= 5 && resolution > 0.5) {
        resolution = Math.max(0.5, resolution * 0.8);
        busyFrames = 0;
      }
    },
    render(x: number, y: number, elapsed: number, entrance: boolean) {
      if (gl && frameFence) {
        const status = gl.clientWaitSync(frameFence, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) return false;
        gl.deleteSync(frameFence);
        frameFence = null;
      }
      const pixelRatio = baseRatio * resolution;
      if (bufferRatio !== pixelRatio) {
        renderer.setDrawingBufferSize(width, height, pixelRatio);
        bufferRatio = pixelRatio;
      }
      uniforms.time.value = elapsed;
      uniforms.pointer.value[0] = x;
      uniforms.pointer.value[1] = -y;
      uniforms.reveal.value = entrance
        ? .22 * smooth((elapsed - .68) / .95) + .50 * smooth((elapsed - 1.33) / 1.72) + .30 * smooth((elapsed - 2.62) / 1.54)
        : 1.02;
      director.position.set(homeX + x * .022, homeY - y * .018, 0);
      portraitMaterial.opacity = entrance ? smooth((elapsed - .45) / .84) : 1;
      renderer.render(scene, camera);
      if (shaderFailed) throw new Error("The film ribbon shader could not compile");
      if (gl) {
        frameFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
      }
      return true;
    },
    dispose() {
      if (frameFence) gl?.deleteSync(frameFence);
      ribbon.geometry.dispose();
      material.dispose();
      atlas.dispose();
      director.geometry.dispose();
      portraitMaterial.dispose();
      portraitTexture.dispose();
      renderer.dispose();
    },
  };
}
