import { test, expect } from "@playwright/test";

const sandboxSteps = ["Worktree", "Review", "Accept"];

async function expectSandboxBeat(stage, beat) {
  await expect(stage).toHaveAttribute("data-sandbox-beat", String(beat));
  const buttons = stage.locator(".sandbox-steps button");
  for (let index = 0; index < sandboxSteps.length; index++) {
    await expect(buttons.nth(index)).toHaveAttribute("aria-pressed", String(index === beat));
  }
  await expect(stage.locator(".sbx-layer-review")).toHaveCSS("opacity", beat === 1 ? "1" : "0");
  await expect(stage.locator(".sbx-layer-accepted")).toHaveCSS("opacity", beat === 2 ? "1" : "0");
  const gate = stage.locator(".review-gate");
  if (beat === 1) {
    await expect(gate).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(gate).toHaveCSS("color", "rgb(24, 24, 27)");
  } else if (beat === 2) {
    await expect(gate).toHaveCSS("background-color", "rgb(22, 128, 76)");
    await expect(gate).toHaveCSS("color", "rgb(255, 255, 255)");
  }
  expect(await stage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("desktop scroll and step buttons sync the Sandbox editor and worktree diagram with aligned bottoms", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#your-agent");
  await page.evaluate(() => document.fonts.ready);

  const stage = page.locator("#your-agent");
  const visual = stage.locator(".sandbox-visual-frame");
  const figure = stage.locator(".review-figure");
  await expect(stage.locator(".sandbox-sticky")).toHaveCSS("position", "sticky");

  for (const [beat, progress] of [.04, .50, .94].entries()) {
    await stage.evaluate((el, progress) => {
      const sticky = el.querySelector(".sandbox-sticky");
      const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
      scrollTo({ top: start + (el.offsetHeight - sticky.offsetHeight) * progress, behavior: "instant" });
    }, progress);
    await expectSandboxBeat(stage, beat);
    const leftBox = await visual.boundingBox();
    const rightBox = await figure.boundingBox();
    // Both figures stay strictly bottom-aligned across every beat.
    expect(Math.abs((leftBox.y + leftBox.height) - (rightBox.y + rightBox.height))).toBeLessThan(1.5);
  }

  for (const file of ["sandbox-worktree.jpg", "sandbox-review.jpg", "sandbox-accepted.jpg"]) {
    const image = stage.locator(`img[src="./assets/${file}"]`);
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }

  for (const [beat, name] of sandboxSteps.entries()) {
    await stage.getByRole("button", { name, exact: true }).click();
    await expectSandboxBeat(stage, beat);
  }
});

for (const [width, reducedMotion] of [[1440, "reduce"], [390, "no-preference"]]) {
  test(`Sandbox buttons switch beats without scrolling at ${width}px with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("./#your-agent");
    await page.evaluate(() => document.fonts.ready);
    const stage = page.locator("#your-agent");
    await expect(stage.locator(".sandbox-sticky")).toHaveCSS("position", "static");
    await stage.locator(".sandbox-steps").scrollIntoViewIfNeeded();
    const initialScroll = await page.evaluate(() => scrollY);
    for (const [beat, name] of sandboxSteps.entries()) {
      await stage.getByRole("button", { name, exact: true }).click();
      await expectSandboxBeat(stage, beat);
      expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
    }
  });
}
