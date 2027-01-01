import { expect, test } from "@playwright/test";

test.use({
  reducedMotion: "no-preference",
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

test("the spline entrance plays behind accessible controls and replays after a refresh", async ({ page }) => {
  await page.goto("/");
  const canvas = page.locator(".cinematic-ribbon");
  const explore = page.getByRole("link", { name: "Explore Challenges" });
  const heading = page.getByRole("heading", { name: "Ten Character Pairs. One Mission." });
  await expect(canvas).toHaveAttribute("data-ready", "", { timeout: 20000 });
  await expect(canvas).not.toHaveAttribute("data-settled", "");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await explore.focus();
  await expect(explore).toBeFocused();
  await explore.click({ trial: true });

  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const bounds = await heading.boundingBox();
  await expect(canvas).toHaveAttribute("data-settled", "", { timeout: 20000 });
  expect(await heading.boundingBox()).toEqual(bounds);
  await page.reload();
  await expect(canvas).toHaveAttribute("data-ready", "", { timeout: 20000 });
  await expect(canvas).not.toHaveAttribute("data-settled", "");
  await expect(canvas).toHaveAttribute("data-settled", "", { timeout: 20000 });
});

test("a failed frame asset keeps the layered illustration and navigation usable", async ({ page }) => {
  await page.route("**/art/dr-sunny-dr-anwar-hussain.webp", route => route.abort());
  const failedFrame = page.waitForEvent("requestfailed", request => request.url().endsWith("/art/dr-sunny-dr-anwar-hussain.webp"));
  await page.goto("/");
  await failedFrame;
  const scene = page.locator(".cinematic-scene");
  await expect(scene.locator(".cinematic-film-near")).toHaveCSS("opacity", "1");
  await expect(scene.locator(".cinematic-film-far")).toHaveCSS("opacity", "1");
  await expect(scene.locator(".cinematic-director")).toHaveCSS("opacity", "1");
  await expect(scene.locator("canvas")).not.toHaveAttribute("data-ready", "");
  await page.getByRole("link", { name: "Explore Challenges" }).click();
  await expect(page).toHaveURL(/\/challenges$/);
});
