import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector2, Vector3 } from "three";

type Knot = [x: number, y: number, depth: number];
export const cameraDepth = 11;
export const cameraFov = 36;
export const viewScale = 2 * Math.tan(cameraFov * Math.PI / 360);

// Screen-space staging is projected onto depth planes before the spline is sampled.
const desktop: Knot[] = [
  [-.17, 1.03, 4.2], [.035, .883, 3.6], [.231, .82, 2.8], [.41, .777, 2.05],
  [.581, .708, 1.8], [.708, .609, 1.5], [.768, .502, .69], [.755, .437, -.32],
  [.696, .411, -1.12], [.61, .433, -1.48], [.514, .484, -1.65], [.426, .507, -1.42],
  [.36, .476, -1.16], [.333, .412, -.96], [.352, .34, -.83], [.413, .282, -.65],
  [.505, .234, -.57], [.617, .206, -.66], [.737, .169, -.93], [.844, .114, -1.35],
  [.916, .035, -1.89], [.953, -.15, -2.8],
];

const tablet: Knot[] = [
  [-.16, 1.05, 3.65], [.047, .912, 3.1], [.286, .831, 2.48], [.514, .753, 1.78],
  [.697, .68, 1.42], [.796, .569, .42], [.779, .499, -.36], [.702, .47, -1.15],
  [.608, .501, -1.58], [.515, .55, -1.63], [.444, .54, -1.37], [.403, .484, -1.09],
  [.412, .409, -.91], [.471, .339, -.79], [.564, .281, -.74], [.676, .235, -.78],
  [.793, .186, -1.04], [.899, .121, -1.53], [.979, .025, -2.02], [1.035, -.12, -2.65],
];

const mobile: Knot[] = [
  [-.25, .765, 2.7], [.014, .731, 2.05], [.332, .711, 1.48], [.648, .66, 1.13],
  [.87, .563, .42], [.846, .518, -.44], [.691, .515, -1.29], [.469, .554, -1.54],
  [.305, .557, -1.22], [.215, .52, -.89], [.267, .472, -.80], [.458, .441, -.95],
  [.691, .419, -1.18], [.898, .394, -1.51], [1.24, .335, -2.22],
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
  const centers = spline.getSpacedPoints(segments);
  const screen = centers.map(({ x, y, z }) => {
    const scale = (cameraDepth - z) * viewScale;
    return new Vector2(x / scale, y / scale);
  });
  const tangent = new Vector3();
  const toCamera = new Vector3();
  const side = new Vector3();

  // The inner rail would fold back on itself if it reached the turn's center.
  // Cap the width there and spread the taper to adjacent samples on both sides.
  const limits = screen.map((point, i) => {
    const before = screen[Math.max(0, i - 1)];
    const after = screen[Math.min(segments, i + 1)];
    const area = Math.abs((point.x - before.x) * (after.y - point.y) - (point.y - before.y) * (after.x - point.x));
    const radius = area ? before.distanceTo(point) * point.distanceTo(after) * before.distanceTo(after) / (2 * area) : Infinity;
    return Math.min(baseWidth * .515 / ((cameraDepth - centers[i].z) * viewScale), radius * .56);
  });
  for (let i = 1; i <= segments; i++) {
    limits[i] = Math.min(limits[i], limits[i - 1] + screen[i].distanceTo(screen[i - 1]) * .42);
  }
  for (let i = segments - 1; i >= 0; i--) {
    limits[i] = Math.min(limits[i], limits[i + 1] + screen[i].distanceTo(screen[i + 1]) * .42);
  }

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const center = centers[i];
    tangent.subVectors(centers[Math.min(segments, i + 1)], centers[Math.max(0, i - 1)]).normalize();

    // Keep the width across the visible path through the bends, then add a small roll.
    toCamera.set(-center.x, -center.y, cameraDepth - center.z);
    side.crossVectors(toCamera, tangent).normalize();
    side.applyAxisAngle(tangent, .16 * Math.sin(t * 15 - .7) + .12 * Math.sin(t * 23));
    const halfWidth = baseWidth * (.47 + .045 * Math.sin(t * 10 + .8));
    side.multiplyScalar(Math.min(halfWidth, limits[i] * (cameraDepth - center.z) * viewScale));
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
