import { expect, test } from "@playwright/test";

test.use({
  reducedMotion: "no-preference",
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

test("the 3D ribbon renders and falls back to the illustration after WebGL context loss", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("frame-ribbon-entrance", "true"));
  await page.goto("/");
  const canvas = page.locator(".cinematic-ribbon");
  const portrait = page.locator(".cinematic-director");
  const illustration = page.locator(".cinematic-film-near");
  await expect(canvas).toHaveAttribute("data-ready", "");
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
