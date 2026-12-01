import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 400 }, reducedMotion: "no-preference" });

test("only the filmstrip follows the pointer while the scene and controls stay fixed", async ({ page }) => {
  await page.goto("/");
  const scene = page.locator(".cinematic-scene");
  const film = scene.locator(".cinematic-film-float");
  const hero = page.locator(".hero");
  await expect(scene).toHaveAttribute("data-running", "");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const bounds = (await scene.boundingBox())!;
  const heading = hero.getByRole("heading");
  const controls = hero.locator(".hero-deadline");
  await expect(controls).toHaveCSS("transform", "none");
  const headingBefore = await heading.boundingBox();
  const controlsBefore = await controls.boundingBox();
  const transforms = () => scene.evaluate(element => {
    const distance = (selector: string) => {
      const layer = element.querySelector(selector)!;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(layer).transform);
      return [matrix.m41, matrix.m42];
    };
    return [distance(".cinematic-landscape"), distance(".cinematic-film-parallax"), distance(".cinematic-director")];
  });
  const neutral = await transforms();
  const fixedLayers = scene.locator(".cinematic-landscape picture, .cinematic-director picture, .cinematic-glow, .cinematic-dust i");
  expect(await fixedLayers.evaluateAll(layers => layers.every(layer => getComputedStyle(layer).animationName === "none"))).toBe(true);

  for (const [x, y] of [[.06,.1],[.94,.1],[.94,.9],[.06,.9]]) {
    await page.mouse.move(bounds.x + bounds.width * x, bounds.y + bounds.height * y);
    await expect.poll(async () => {
      const moved = await transforms();
      const filmMoved = moved[1].every((value, axis) => (value - neutral[1][axis]) * Math.sign([x, y][axis] - .5) > 2);
      return filmMoved && moved[0].every((value, axis) => value === neutral[0][axis])
        && moved[2].every((value, axis) => value === neutral[2][axis]);
    }).toBeTruthy();
    const coverage = await scene.evaluate(element => {
      const scene = element.getBoundingClientRect();
      const landscape = element.querySelector(".cinematic-landscape")!.getBoundingClientRect();
      return landscape.left <= scene.left && landscape.right >= scene.right &&
        landscape.top <= scene.top && landscape.bottom >= scene.bottom;
    });
    expect(coverage).toBeTruthy();
  }

  expect(await heading.boundingBox()).toEqual(headingBefore);
  expect(await controls.boundingBox()).toEqual(controlsBefore);
  await page.mouse.move(5, 5);
  await expect.poll(transforms).toEqual(neutral);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(scene).not.toHaveAttribute("data-running", "");
  await expect(film).toHaveCSS("animation-play-state", "paused");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(film).toHaveCSS("animation-play-state", "running");

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(film).toHaveCSS("animation-play-state", "paused");
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(film).toHaveCSS("animation-play-state", "running");

  await hero.getByRole("link", { name: "Explore Challenges" }).click();
  await expect(page).toHaveURL(/challenges$/);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Home", exact: true }).click();
  await expect(scene).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(film).toHaveCSS("animation-name", "none");
  await page.mouse.move(bounds.x + bounds.width * .8, bounds.y + bounds.height * .75);
  await expect.poll(transforms).toEqual(neutral);

  const clock = hero.getByRole("timer");
  await expect(clock).toBeVisible();
  const remaining = await clock.textContent();
  await expect.poll(() => clock.textContent()).not.toBe(remaining);

  await hero.getByRole("link", { name: "Register Team" }).click();
  await expect(page).toHaveURL(/register$/);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Home", exact: true }).click();
  await hero.getByRole("link", { name: "Submit Project" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/workspace?section=submission");
});
