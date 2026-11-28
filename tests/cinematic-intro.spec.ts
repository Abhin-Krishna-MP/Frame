import { expect, test } from "@playwright/test";

test.describe("cinematic opening", () => {
  test.use({ reducedMotion: "no-preference" });

  test("cuts into the existing scene and finishes at its normal geometry", async ({ page }) => {
    await page.goto("/");
    const overlay = page.getByRole("dialog", { name: "FRAME cinematic opening" });
    const scene = page.locator(".cinematic-scene");
    await expect(overlay).toBeVisible();
    await expect(overlay.getByRole("button", { name: /Skip intro/ })).toBeFocused();
    await expect(page.locator(".opening-board-hinge")).toHaveCSS("animation-name", "opening-hinge");
    await expect(scene).toHaveCSS("position", "fixed");
    await expect(overlay).toHaveCount(0, { timeout: 5000 });
    await expect(scene).toHaveCSS("position", "absolute");
    const end = await scene.boundingBox();
    await page.reload();
    await expect(page.getByRole("heading", { name: /Every Universe/ })).toBeVisible();
    await expect(overlay).toHaveCount(0);
    expect(await scene.boundingBox()).toEqual(end);
  });

  test("skip returns keyboard focus to the hero and consumes the session opening", async ({ page }) => {
    await page.goto("/rules");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto("/");
    const overlay = page.getByRole("dialog");
    await overlay.getByRole("button", { name: /Skip intro/ }).click();
    await expect(overlay).toHaveCount(0);
    await expect(page.locator("#hero-title")).toBeFocused();
    await page.reload();
    await expect(overlay).toHaveCount(0);
  });

  test("a failed hero image bypasses the opening", async ({ page }) => {
    await page.route("**/images/hero/director*.webp", route => route.abort());
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Every Universe/ })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".cinematic-scene")).toHaveCSS("position", "absolute");
  });
});
