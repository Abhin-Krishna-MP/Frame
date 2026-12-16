import { expect, test } from "@playwright/test";

for (const [width, height] of [[1920,1080], [1648,928], [1536,864], [1440,900], [1366,768], [1300,735], [1024,768], [768,1024], [390,844], [360,800]]) {
  test(`homepage remains usable at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    const panels = page.locator(".home-scenes :is(.hero, .mv-section, .roadmap-section, .showcase-section)");
    await expect(panels).toHaveCount(4);
    const viewportLayout = await panels.evaluateAll(elements => {
      const topbarHeight = document.querySelector(".topbar")!.getBoundingClientRect().height;
      return elements.map(element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, width: rect.width, height: rect.height, fitsScreen: rect.height + 1 >= window.innerHeight - topbarHeight };
      });
    });
    for (const panel of viewportLayout) {
      expect(panel.left).toBe(0);
      expect(panel.width).toBe(width);
      if (width > 900) expect(panel.fitsScreen).toBeTruthy();
    }
    if (width <= 760) {
      expect(viewportLayout[0].height).toBeLessThanOrEqual(530);
      expect(viewportLayout[2].height).toBeLessThan(440);
      expect(viewportLayout[3].height).toBeLessThan(580);
    }
    const title = page.getByRole("heading", { name: "Every Universe. A New Possibility." });
    await expect(title).toBeVisible();
    const scene = page.locator(".cinematic-scene");
    await expect(scene.locator("img")).toHaveCount(2);
    const images = await scene.locator("img").evaluateAll(async elements => {
      const images = elements as HTMLImageElement[];
      await Promise.all(images.map(image => image.decode()));
      return images.map(image => image.currentSrc);
    });
    expect(new Set(images).size).toBe(2);
    const artworkSize = width <= 760 ? "mobile" : width <= 1149 ? "tablet" : "desktop";
    for (const layer of ["far", "near"]) {
      await expect(scene.locator(`.cinematic-film-${layer}`)).toHaveCSS("background-image", new RegExp(`ribbon-${artworkSize}-${layer}\\.webp`));
      await expect(scene.locator(`.cinematic-film-${layer}`)).toHaveCSS("opacity", "1");
    }
    await expect(page.getByRole("link", { name: /Submit Project|Explore Gallery|View Premiere/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const [titleBox, countdownBox] = await Promise.all([title.boundingBox(), page.getByRole("timer").boundingBox()]);
    expect(titleBox).not.toBeNull();
    expect(countdownBox).not.toBeNull();
    const titleRight = titleBox!.x + titleBox!.width;
    const titleBottom = titleBox!.y + titleBox!.height;
    expect(titleRight <= countdownBox!.x || titleBottom <= countdownBox!.y).toBeTruthy();
    if (width <= 760) expect(images.every(image => image.endsWith("-small.webp"))).toBeTruthy();
    expect(await page.locator("main").evaluate(main => main.getBoundingClientRect().left)).toBe(0);
    const menu = page.getByRole("button", { name: "Open navigation" });
    await menu.click();
    const navigation = page.getByRole("navigation", { name: "Main navigation" });
    await expect(navigation.getByRole("link", { name: "Challenges" })).toBeVisible();
    await navigation.getByRole("link", { name: "Challenges" }).focus();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await expect(navigation).toBeHidden();
    expect(errors).toEqual([]);
  });
}
