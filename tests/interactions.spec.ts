import { expect, test } from "@playwright/test";
import { characterPairings } from "../lib/character-pairings";

test.describe("cinematic interaction & multiverse portal experience", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });

  test("multiverse selector independent ignition, persistent filmstrip, all 10 character pairs, keyboard, and global motion", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Close navigation" }).click();

    // 1. Primary MagneticButton tracks cursor and resets smoothly without shifting inner label
    const exploreBtn = page.getByRole("link", { name: "Explore Challenges" });
    await expect(exploreBtn).toBeVisible();
    const btnBox = (await exploreBtn.boundingBox())!;
    await page.mouse.move(btnBox.x + btnBox.width * 0.85, btnBox.y + btnBox.height * 0.25);
    await expect.poll(async () =>
      exploreBtn.evaluate(el => parseFloat(el.style.getPropertyValue("--spot-opacity") || "0"))
    ).toBeGreaterThan(0.4);
    const outerShift = await exploreBtn.evaluate(el => el.style.getPropertyValue("--mag-x"));
    expect(Math.abs(parseFloat(outerShift || "0"))).toBeGreaterThan(0.5);
    expect(Math.abs(parseFloat(outerShift || "0"))).toBeLessThanOrEqual(4);
    expect(await exploreBtn.evaluate(el => el.style.getPropertyValue("--mag-inner-x"))).toBe("");

    await page.mouse.move(20, 20);
    await expect.poll(async () =>
      exploreBtn.evaluate(el => parseFloat(el.style.getPropertyValue("--spot-opacity") || "0"))
    ).toBeLessThan(0.05);

    // 2. Hidden vertical scrollbars preserved
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).toBe("none");

    // 3. Homepage Multiverse Portal Section & layered Menu Selector resting composition
    const mvSection = page.locator("#choose-universe");
    await expect(mvSection).toBeVisible();
    await mvSection.scrollIntoViewIfNeeded();
    await expect(mvSection).toHaveAttribute("data-theme", "shammi-batman");
    await expect(mvSection.locator(".mv-scene-tag")).toContainText("SCENE 01");
    await expect(mvSection.locator(".mv-scene-tag")).toContainText("CONTROLLED");
    await expect(mvSection.locator(".mv-portal-canvas")).toBeVisible();
    await expect(mvSection.locator(".mv-filmstrip-base")).toBeVisible();
    await expect(mvSection.locator(".mv-prop")).toHaveCount(0);

    // 3b. Independent layered portal resting vs hovered states without title jitter or sibling glow leaks
    const portalButtons = mvSection.locator(".mv-portal-btn");
    await expect(portalButtons).toHaveCount(10);
    const firstBtn = portalButtons.nth(0);
    const secondBtn = portalButtons.nth(1);
    const thirdBtn = portalButtons.nth(2);

    // First selected portal stays illuminated; inactive portals stay dormant
    await expect(firstBtn).toHaveAttribute("data-selected", "true");
    await expect.poll(async () =>
      firstBtn.locator(".mv-portal-glow-layer").evaluate(el => parseFloat(getComputedStyle(el).opacity))
    ).toBeGreaterThan(0.95);
    await expect.poll(async () =>
      secondBtn.locator(".mv-portal-glow-layer").evaluate(el => parseFloat(getComputedStyle(el).opacity))
    ).toBeLessThan(0.05);

    // Hovering an inactive portal ignites ONLY that portal, illuminates hover filmstrip spot, keeps title locked
    const titleBefore = (await thirdBtn.locator(".mv-portal-title").boundingBox())!;
    await thirdBtn.hover();
    await expect.poll(async () =>
      thirdBtn.locator(".mv-portal-glow-layer").evaluate(el => parseFloat(getComputedStyle(el).opacity))
    ).toBeGreaterThan(0.85);
    await expect(mvSection.locator(".mv-filmstrip-spot--hover")).toHaveAttribute("data-active", "true");
    // Unhovered sibling (#2) remains dormant AND selected (#1) stays lit
    expect(await secondBtn.locator(".mv-portal-glow-layer").evaluate(el => parseFloat(getComputedStyle(el).opacity))).toBeLessThan(0.05);
    expect(await firstBtn.locator(".mv-portal-glow-layer").evaluate(el => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThan(0.95);
    const titleAfter = (await thirdBtn.locator(".mv-portal-title").boundingBox())!;
    expect(Math.abs(titleAfter.y - titleBefore.y)).toBeLessThanOrEqual(0.5);

    // Hover exit smoothly extinguishes inactive portal back to resting dormant state
    await page.mouse.move(40, 40);
    await expect.poll(async () =>
      thirdBtn.locator(".mv-portal-glow-layer").evaluate(el => parseFloat(getComputedStyle(el).opacity))
    ).toBeLessThan(0.05);

    // 2.5D pointer parallax reacts smoothly inside multiverse section
    const mvBox = (await mvSection.boundingBox())!;
    const frameIntervals = await page.evaluate(async () => {
      const times: number[] = [];
      return new Promise<number[]>(resolve => {
        const start = performance.now();
        let last = start;
        function tick(now: number) {
          times.push(now - last);
          last = now;
          if (now - start < 650) requestAnimationFrame(tick);
          else resolve(times.slice(1));
        }
        requestAnimationFrame(tick);
      });
    });
    await page.mouse.move(mvBox.x + mvBox.width * 0.86, mvBox.y + mvBox.height * 0.35);
    await expect.poll(async () =>
      mvSection.evaluate(el => parseFloat(el.style.getPropertyValue("--mv-px") || "0"))
    ).toBeGreaterThan(0.35);
    expect(frameIntervals.length).toBeGreaterThan(8);

    // Every pairing changes the active scene and accent.
    for (const [index, pairing] of characterPairings.entries()) {
      await portalButtons.nth(index).click();
      await expect(mvSection).toHaveAttribute("data-theme", pairing.slug);
      await expect(portalButtons.nth(index)).toHaveAttribute("data-selected", "true");
      await expect(mvSection.locator(".mv-scene-tag")).toContainText(`SCENE ${String(index + 1).padStart(2, "0")}`);
      await expect(mvSection).toHaveCSS("--mv-accent", pairing.palette[0]);
    }

    await portalButtons.last().focus();
    await page.keyboard.press("ArrowLeft");
    await expect(mvSection).toHaveAttribute("data-theme", "mukundan-unni-georgekutty");
    await page.keyboard.press("Home");
    await expect(mvSection).toHaveAttribute("data-theme", "shammi-batman");
    await portalButtons.nth(0).click();
    await expect(mvSection).toHaveAttribute("data-theme", "shammi-batman");

    await expect(mvSection.locator(".mv-portal-light-pass")).toHaveCount(1);
    const activeArtwork = mvSection.locator(".mv-portal-art--incoming");
    await expect(activeArtwork).toHaveCount(1);
    await expect(activeArtwork).toHaveCSS("transform", "none");
    await expect(activeArtwork).toHaveCSS("scale", "none");

    // 5. View Challenge launches smooth portal transition to universe-themed detail page
    await mvSection.getByRole("link", { name: "View Challenge" }).click();
    const shutter = page.locator(".cin-portal-shutter");
    await expect(shutter).toBeVisible();
    await expect(shutter.locator("img")).toHaveCount(0);
    await expect(page).toHaveURL(/\/challenges\/shammi-batman$/);
    await expect(shutter).toHaveCount(0);
    await expect(page.locator(".detail-banner--universe")).toHaveAttribute("data-theme", "shammi-batman");
    await expect(page.getByRole("heading", { name: "Shammi × Batman", level: 1 })).toBeVisible();
    const characters = page.getByRole("region", { name: "Meet the Characters" });
    await expect(characters.getByRole("heading", { name: "Shammi", exact: true })).toBeVisible();
    await expect(characters.getByRole("heading", { name: "Batman", exact: true })).toBeVisible();
    for (const name of ["Shammi", "Batman"]) {
      const portrait = characters.getByRole("img", { name: `Portrait of ${name}` });
      await portrait.scrollIntoViewIfNeeded();
      await expect.poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
    await expect(page.getByRole("list", { name: "Suggested colours" }).getByRole("listitem")).toHaveCount(4);
    await expect(page.getByRole("heading", { name: "Your mission" })).toBeVisible();
    await expect(page.getByText("Plot twist may arrive during development!")).toBeVisible();

    // The directory lists all ten challenges and retains card tilt.
    const indicator = page.locator(".cin-nav-indicator");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(indicator).toHaveAttribute("data-ready", "true");
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Challenges" }).click();
    await expect(page).toHaveURL(/\/challenges$/);
    await expect(page.getByRole("button", { name: "Open navigation" })).toHaveAttribute("aria-expanded", "false");

    await expect(page.locator(".challenge-index .challenge-card")).toHaveCount(10);

    const firstCard = page.locator(".challenge-index .challenge-card").first();
    const cardBox = (await firstCard.boundingBox())!;
    await page.mouse.move(cardBox.x + cardBox.width * 0.88, cardBox.y + cardBox.height * 0.2);
    await expect.poll(async () =>
      firstCard.evaluate(el => Math.abs(parseFloat(el.style.getPropertyValue("--tilt-y") || "0")))
    ).toBeGreaterThan(1);

    // 7. Return home & verify timeline tooltips, top stats spotlight, bell popover
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/\/$/);
    const milestone = page.locator(".milestone").first();
    await milestone.hover();
    await expect(milestone.locator(".roadmap-tooltip")).toHaveCSS("opacity", "1");
    const firstStat = page.locator(".stat").first();
    await firstStat.scrollIntoViewIfNeeded();
    const statBox = (await firstStat.boundingBox())!;
    await page.mouse.move(statBox.x + statBox.width * 0.5, statBox.y + statBox.height * 0.5);
    await expect.poll(async () =>
      firstStat.evaluate(el => parseFloat(el.style.getPropertyValue("--spot-opacity") || "0"))
    ).toBeGreaterThan(0.5);

    const bell = page.getByLabel("Announcements");
    await bell.click();
    await expect(page.getByRole("heading", { name: "Announcements" })).toBeVisible();
    await page.keyboard.press("Tab");
    const outlineStyle = await page.evaluate(() => document.activeElement ? getComputedStyle(document.activeElement).outlineStyle : "none");
    expect(outlineStyle).not.toBe("");

    expect(errors).toEqual([]);
  });

  test("mobile touch layout renders scrollable portal menu with continuous filmstrip and zero overflow", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "no-preference"
    });
    const page = await context.newPage();
    await page.goto("/");

    const exploreBtn = page.getByRole("link", { name: "Explore Challenges" });
    await expect(exploreBtn).toBeVisible();
    const box = (await exploreBtn.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
    expect(await exploreBtn.evaluate(el => el.style.getPropertyValue("--mag-x"))).toBe("");

    const mvSection = page.locator("#choose-universe");
    await mvSection.scrollIntoViewIfNeeded();
    await expect(mvSection).toBeVisible();
    await mvSection.locator(".mv-portal-btn").last().click();
    await expect(mvSection).toHaveAttribute("data-theme", "pranchiyettan-joy-thakkolkkaran");

    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.locator("#site-navigation")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await context.close();
  });

  test("reduced motion preserves resting and selected portal states without parallax or loops", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce"
    });
    const page = await context.newPage();
    await page.goto("/");
    const mvSection = page.locator("#choose-universe");
    await mvSection.scrollIntoViewIfNeeded();
    const mvBox = (await mvSection.boundingBox())!;
    await page.mouse.move(mvBox.x + mvBox.width * 0.85, mvBox.y + mvBox.height * 0.25);
    expect(await mvSection.evaluate(el => el.style.getPropertyValue("--mv-px"))).toBe("");

    const targetPortal = mvSection.locator(".mv-portal-btn").nth(1);
    await targetPortal.click();
    await expect(mvSection).toHaveAttribute("data-theme", "dr-sunny-dr-anwar-hussain");
    await expect(mvSection).toHaveAttribute("data-phase", "idle");
    await expect(targetPortal.locator(".mv-portal-glow-layer")).toHaveCSS("opacity", "1");

    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.locator(".cin-nav-indicator")).toHaveAttribute("data-ready", "true");
    await expect(page.locator(".film-path-glow")).toHaveCSS("animation-name", "none");
    await context.close();
  });
});
