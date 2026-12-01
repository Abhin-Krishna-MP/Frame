import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";

type Knot = [x: number, y: number, depth: number];
export const cameraDepth = 11;
export const cameraFov = 36;
export const viewScale = 2 * Math.tan(cameraFov * Math.PI / 360);

// Screen-space staging is projected onto depth planes before the spline is sampled.
const desktop: Knot[] = [
  [-.17, 1.03, 4.2], [.035, .883, 3.6], [.231, .82, 2.8], [.41, .777, 2.05],
  [.581, .708, 1.8], [.708, .609, 1.5], [.768, .502, .69], [.761, .404, -.32],
  [.701, .351, -1.1], [.604, .325, -1.48], [.49, .335, -1.65], [.379, .385, -1.42],
  [.322, .451, -1.02], [.307, .526, -.57], [.352, .589, -.7], [.439, .611, -1.13],
  [.539, .564, -1.55], [.619, .503, -1.68], [.651, .438, -1.54], [.643, .383, -1.41],
  [.597, .337, -1.22], [.554, .278, -.94], [.566, .214, -.67], [.621, .163, -.58], [.711, .128, -.78],
  [.816, .101, -1.35], [.894, .057, -1.9], [.947, -.15, -2.8],
];

const tablet: Knot[] = [
  [-.16, 1.05, 3.65], [.047, .912, 3.1], [.286, .831, 2.48], [.514, .753, 1.78],
  [.697, .68, 1.42], [.796, .569, .42], [.789, .469, -.3], [.699, .421, -1.15],
  [.546, .422, -1.63], [.423, .465, -1.4], [.361, .54, -.87], [.382, .617, -.68],
  [.494, .648, -1.2], [.611, .586, -1.6], [.695, .493, -1.35], [.675, .394, -.94],
  [.618, .322, -.7], [.623, .245, -.6], [.73, .18, -.85], [.867, .142, -1.42],
  [.967, .074, -2.02], [1.035, -.12, -2.65],
];

const mobile: Knot[] = [
  [-.25, .765, 2.7], [.014, .731, 2.05], [.332, .711, 1.48], [.648, .66, 1.13],
  [.87, .563, .42], [.878, .478, -.42], [.739, .428, -1.37], [.49, .444, -1.43],
  [.259, .475, -1.01], [.117, .533, -.62], [.161, .592, -.71], [.36, .606, -1.11],
  [.603, .553, -1.6], [.767, .463, -1.42], [.783, .387, -1.31], [.952, .32, -1.62],
  [1.24, .246, -2.22],
];

export function ribbonGeometry(width: number, height: number, compact: boolean, tabletLayout: boolean, frames: number) {
  const knots = compact ? mobile : tabletLayout ? tablet : desktop;
  const baseWidth = (compact ? .058 : tabletLayout ? .091 : .104) * cameraDepth * viewScale;
  const positions = knots.map(([x, y, depth]) => {
    const scale = (cameraDepth - depth) * viewScale;
    return new Vector3((x - .5) * width / height * scale, (.5 - y) * scale, depth);
  });
  const spline = new CatmullRomCurve3(positions);
  spline.arcLengthDivisions = 700;
  const segments = compact ? 144 : 280;
  const vertices: number[] = [];
  const uvs: number[] = [];
  const progress: number[] = [];
  const indices: number[] = [];
  const repeats = spline.getLength() / (baseWidth * 1.72 * frames);
  const orientation = new Vector3(.045, 1, -.44).normalize();
  const center = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    spline.getPointAt(t, center);
    spline.getTangentAt(t, tangent);

    // Project a stable up axis onto the tangent plane, then add a controlled roll.
    side.copy(orientation).addScaledVector(tangent, -orientation.dot(tangent)).normalize();
    side.applyAxisAngle(tangent, .16 * Math.sin(t * 15 - .7) + .12 * Math.sin(t * 23));
    side.multiplyScalar(baseWidth * (.47 + .045 * Math.sin(t * 10 + .8)));
    vertices.push(
      center.x - side.x, center.y - side.y, center.z - side.z,
      center.x + side.x, center.y + side.y, center.z + side.z,
    );
    uvs.push(t * repeats, 0, t * repeats, 1);
    progress.push(t, t);
    if (i < segments) {
      const corner = i * 2;
      indices.push(corner, corner + 2, corner + 1, corner + 1, corner + 2, corner + 3);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("along", new Float32BufferAttribute(progress, 1));
  geometry.setIndex(indices);
  return geometry;
}
