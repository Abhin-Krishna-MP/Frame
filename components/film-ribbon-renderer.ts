import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Mesh,
  MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, WebGLRenderer
} from "three";

const frontFrames = ["sherlock", "wick", "interstellar", "inception", "avengers"];
const frames = [...frontFrames, ...frontFrames];
const cellWidth = 320;
const cellHeight = 220;

function loadFrame(name: string) {
  const image = new Image();
  image.src = `/art/${name}.webp`;
  return image.decode().then(() => image);
}

async function createAtlas() {
  const images = await Promise.all(frontFrames.map(loadFrame));
  const canvas = document.createElement("canvas");
  canvas.width = cellWidth * frames.length;
  canvas.height = cellHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");

  const rail = ctx.createLinearGradient(0, 0, 0, cellHeight);
  for (const [stop, color] of [[0, "#271509"], [.01, "#ffe0a0"], [.021, "#a16230"], [.039, "#4e2c15"], [.12, "#211812"], [.5, "#0a0810"], [.88, "#211812"], [.961, "#653719"], [.979, "#a5652f"], [.99, "#ffdb95"], [1, "#271509"]] as const) {
    rail.addColorStop(stop, color);
  }
  ctx.fillStyle = rail;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  frames.forEach((_, index) => {
    const image = images[index % images.length];
    const left = index * cellWidth;
    const width = cellWidth - 12;
    const height = cellHeight - 52;
    const cropHeight = Math.min(image.height, image.width * height / width);
    const cropWidth = Math.min(image.width, image.height * width / height);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left + 6, 26, width, height, 7);
    ctx.clip();
    ctx.drawImage(image, (image.width - cropWidth) / 2, (image.height - cropHeight) / 2, cropWidth, cropHeight, left + 6, 26, width, height);
    const vignette = ctx.createLinearGradient(0, 26, 0, cellHeight - 26);
    vignette.addColorStop(0, "#160d0d56");
    vignette.addColorStop(.43, "#03080b00");
    vignette.addColorStop(1, "#160d0d72");
    ctx.fillStyle = vignette;
    ctx.fillRect(left + 6, 26, width, height);
    ctx.restore();
    ctx.strokeStyle = "#eaa5657d";
    ctx.stroke();
  });
  // Cut the sprocket holes through both rails so the landscape shows through the ribbon.
  for (const top of [8, cellHeight - 21]) {
    for (let left = 9; left < canvas.width - 15; left += 32) {
      ctx.beginPath();
      ctx.roundRect(left - 1.5, top - 1.5, 18, 15, 2.8);
      ctx.strokeStyle = "#efad68ad";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.roundRect(left, top, 15, 12, 2.4);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function ribbonGeometry() {
  const vertices: number[] = [];
  const uvs: number[] = [];
  const distance = [0];
  const indices: number[] = [];
  const segments = 180;
  for (let index = 0; index <= segments; index++) {
    const u = index / segments;
    const angle = -Math.PI * .57 + u * Math.PI * 1.975;
    const x = 3.48 * Math.sin(angle);
    const z = 1.35 * Math.cos(angle);
    const y = x * .16 - z * .55 - .19 + (u - .5) * .34;
    if (index > 0) {
      const previous = vertices.length - 6;
      const segmentLength = Math.hypot(x - vertices[previous], y - (vertices[previous + 1] + .42), z - vertices[previous + 2]);
      distance.push(distance[index - 1] + segmentLength);
    }
    vertices.push(x, y - .42, z, x, y + .42, z);
    if (index < segments) {
      const corner = index * 2;
      indices.push(corner, corner + 2, corner + 1, corner + 1, corner + 2, corner + 3);
    }
  }
  // Film frames have equal lengths along the reel, including around its tighter turns.
  const totalLength = distance[segments];
  for (const length of distance) uvs.push(length / totalLength, 0, length / totalLength, 1);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

const vertexShader = `
  varying vec2 filmUv;
  varying vec3 filmPosition;
  void main() {
    filmUv = uv;
    filmPosition = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const fragmentShader = `
  uniform sampler2D atlas;
  varying vec2 filmUv;
  varying vec3 filmPosition;
  void main() {
    vec4 film = texture2D(atlas, filmUv);
    if (film.a < .5) discard;
    float nearSide = smoothstep(-1.45, 1.15, filmPosition.z);
    float rim = step(filmUv.y, .115) + step(.885, filmUv.y);
    float light = exp(-pow((filmPosition.x - .5 + filmPosition.z * .55) * .55, 2.));
    film.rgb *= mix(vec3(.38, .46, .55), vec3(1.08, 1.03, .99), nearSide);
    film.rgb += vec3(.23, .084, .019) * rim * light * (.5 + nearSide * .5);
    gl_FragColor = vec4(film.rgb, 1.);
    #include <colorspace_fragment>
  }
`;

export async function createFilmRibbon(canvas: HTMLCanvasElement, portrait: HTMLImageElement) {
  await portrait.decode();
  const atlas = await createAtlas();
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch (error) {
    atlas.dispose();
    throw error;
  }
  let failed = false;
  renderer.debug.onShaderError = () => { failed = true; };
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 2.11, .1, 35);
  camera.position.set(0, .1, 10);
  const geometry = ribbonGeometry();
  const material = new ShaderMaterial({
    uniforms: { atlas: { value: atlas } }, vertexShader, fragmentShader, side: DoubleSide
  });
  const ribbon = new Mesh(geometry, material);
  const portraitCanvas = document.createElement("canvas");
  const portraitContext = portraitCanvas.getContext("2d")!;
  const portraitTexture = new CanvasTexture(portraitCanvas);
  const refreshPortrait = () => {
    portraitCanvas.width = portrait.naturalWidth;
    portraitCanvas.height = portrait.naturalHeight;
    portraitContext.drawImage(portrait, 0, 0);
    portraitTexture.needsUpdate = true;
  };
  refreshPortrait();
  portraitTexture.colorSpace = SRGBColorSpace;
  portraitTexture.needsUpdate = true;
  const portraitGeometry = new PlaneGeometry();
  const portraitMaterial = new MeshBasicMaterial({
    map: portraitTexture, transparent: true, depthWrite: false, alphaTest: .025, toneMapped: false
  });
  const director = new Mesh(portraitGeometry, portraitMaterial);
  director.frustumCulled = false;
  // At z=0 the chair sits between the two arcs. Only the nearer ribbon can occlude it.
  scene.add(ribbon, director);

  return {
    resize(view: DOMRect, film: DOMRect, chair: DOMRect) {
      camera.setViewOffset(film.width, film.height, view.left - film.left, view.top - film.top, view.width, view.height);
      const unitsPerPixel = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360) / film.height;
      director.scale.set(chair.width * unitsPerPixel, chair.height * unitsPerPixel, 1);
      director.position.set(
        (chair.left + chair.width / 2 - film.left - film.width / 2) * unitsPerPixel,
        camera.position.y - (chair.top + chair.height / 2 - film.top - film.height / 2) * unitsPerPixel,
        0
      );
      renderer.setSize(view.width, view.height, false);
    },
    refreshPortrait,
    render(x: number, y: number, elapsed: number) {
      ribbon.rotation.y = .12 + x * .46 + Math.sin(elapsed * .43) * .07;
      ribbon.rotation.x = -.075 + y * .25 + Math.sin(elapsed * .71) * .037;
      ribbon.rotation.z = Math.sin(elapsed * .55) * .028;
      ribbon.position.y = Math.sin(elapsed * .91) * .078;
      renderer.render(scene, camera);
      if (failed) throw new Error("The film ribbon shader could not compile");
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      atlas.dispose();
      portraitGeometry.dispose();
      portraitMaterial.dispose();
      portraitTexture.dispose();
      renderer.dispose();
    }
  };
}
