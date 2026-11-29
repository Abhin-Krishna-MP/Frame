import { expect, test } from "@playwright/test";

test("the mobile roadmap centres the live act and provides keyboard-accessible milestone details", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const timeline = page.getByRole("region", { name: "Event Timeline" });
  const scroller = timeline.locator(".roadmap-scroll");
  await scroller.scrollIntoViewIfNeeded();
  await expect(timeline.getByRole("listitem")).toHaveCount(6);
  const active = timeline.locator(".roadmap-clapper[aria-current=step]");
  await expect(active).toHaveCount(1);
  await expect.poll(async () => {
    const [card, bounds] = await Promise.all([active.boundingBox(), scroller.boundingBox()]);
    return !!card && !!bounds && card.x >= bounds.x && card.x + card.width <= bounds.x + bounds.width;
  }).toBeTruthy();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await active.focus();
  await page.keyboard.press("Enter");
  const popover = timeline.locator(":popover-open");
  await expect(popover).toContainText("Now playing");
  const currentDate = await active.locator("time").getAttribute("datetime");
  await expect(popover.locator("time").first()).toHaveAttribute("datetime", currentDate!);
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await expect(active).toBeFocused();
  await expect(timeline.locator(".roadmap-film-pin[data-state=current] ellipse")).toHaveCSS("animation-name", "none");
});
