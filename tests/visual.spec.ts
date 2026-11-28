import { expect, test } from "@playwright/test";

for (const [width, height] of [[1920,1080], [1536,864], [1440,900], [1366,768], [1024,768], [768,1024], [390,844], [360,800]]) {
  test(`homepage remains usable at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    const title = page.getByRole("heading", { name: "Every Universe. A New Possibility." });
    await expect(title).toBeVisible();
    await expect(page.getByRole("link", { name: /Submit Project|Explore Gallery|View Premiere/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const [titleBox, countdownBox] = await Promise.all([title.boundingBox(), page.getByRole("timer").boundingBox()]);
    expect(titleBox).not.toBeNull();
    expect(countdownBox).not.toBeNull();
    const titleRight = titleBox!.x + titleBox!.width;
    const titleBottom = titleBox!.y + titleBox!.height;
    expect(titleRight <= countdownBox!.x || titleBottom <= countdownBox!.y).toBeTruthy();
    if (width <= 760) {
      await page.getByRole("button", { name: "Open navigation" }).click();
      await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Challenges" })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
