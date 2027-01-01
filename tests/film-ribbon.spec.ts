import { expect, test } from "@playwright/test";
import { cameraDepth, ribbonGeometry, viewScale } from "../components/film-ribbon-path";
import { characterPairings } from "../lib/character-pairings";

test.use({
  reducedMotion: "no-preference",
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

test("the projected ribbon stays continuous without folded or overlapping rails", () => {
  type Point = { x: number; y: number };
  const signedArea = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (const [width, height] of [[1920, 893], [3840, 800], [1440, 340], [1024, 713], [768, 329], [390, 524]]) {
    const geometry = ribbonGeometry(width, height, width <= 760, width <= 1149, characterPairings.length);
    try {
      const positions = geometry.getAttribute("position");
      const triangles = geometry.getIndex()!;
      const projected = Array.from({ length: positions.count }, (_, vertex) => {
        const scale = (cameraDepth - positions.getZ(vertex)) * viewScale;
        return { x: positions.getX(vertex) / scale, y: positions.getY(vertex) / scale };
      });
      const folds = [];
      for (let i = 0; i < triangles.count; i += 3) {
        const a = projected[triangles.getX(i)];
        const b = projected[triangles.getX(i + 1)];
        const c = projected[triangles.getX(i + 2)];
        if (signedArea(a, b, c) <= 0) folds.push(i / 3);
      }
      expect(folds, `folded triangles at ${width} × ${height}`).toEqual([]);

      const outline = [...projected.filter((_, i) => i % 2 === 0), ...projected.filter((_, i) => i % 2 !== 0).reverse()];
      const crossings = [];
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i];
        const b = outline[(i + 1) % outline.length];
        const end = i === 0 ? outline.length - 1 : outline.length;
        for (let j = i + 2; j < end; j++) {
          const c = outline[j];
          const d = outline[(j + 1) % outline.length];
          if (signedArea(a, b, c) * signedArea(a, b, d) < 0 && signedArea(c, d, a) * signedArea(c, d, b) < 0) {
            crossings.push([i, j]);
          }
        }
      }
      expect(crossings, `crossing rails at ${width} × ${height}`).toEqual([]);
    } finally {
      geometry.dispose();
    }
  }
});

test("the 3D ribbon renders and falls back to the illustration after WebGL context loss", async ({ page }) => {
  await page.goto("/");
  const canvas = page.locator(".cinematic-ribbon");
  const portrait = page.locator(".cinematic-director");
  const illustration = page.locator(".cinematic-film-near");
  await expect(canvas).toHaveAttribute("data-ready", "");
  await expect(canvas).toHaveAttribute("data-settled", "", { timeout: 20000 });
  await expect(canvas).toHaveCSS("opacity", "1");
  await expect(illustration).toHaveCSS("opacity", "0");
  await expect(portrait).toHaveCSS("opacity", "0");

  const colours = await canvas.evaluate(async element => {
    const canvas = element as HTMLCanvasElement;
    const webgl = canvas.getContext("webgl2")!;
    // Sample several render callbacks because the ribbon caps idle GPU updates.
    for (let frame = 0; frame < 12; frame++) {
      const alpha = await new Promise<number[]>(resolve => requestAnimationFrame(() => {
        const pixel = new Uint8Array(4);
        const samples: number[] = [];
        for (let row = 1; row < 9; row++) {
          for (let column = 1; column < 9; column++) {
            webgl.readPixels(Math.floor(canvas.width * column / 9), Math.floor(canvas.height * row / 9), 1, 1, webgl.RGBA, webgl.UNSIGNED_BYTE, pixel);
            samples.push(pixel[3]);
          }
        }
        resolve(samples);
      }));
      if (alpha.some(value => value > 240)) {
        webgl.getExtension("WEBGL_lose_context")!.loseContext();
        return alpha;
      }
    }
    return [];
  });
  expect(colours.some(alpha => alpha > 240)).toBe(true);
  expect(colours.some(alpha => alpha < 10)).toBe(true);
  await expect(illustration).toHaveCSS("opacity", "1");
  await expect(page.locator(".cinematic-film-far")).toHaveCSS("opacity", "1");
  await expect(portrait).toHaveCSS("opacity", "1");
  await expect(canvas).not.toHaveAttribute("data-ready", "");
});
