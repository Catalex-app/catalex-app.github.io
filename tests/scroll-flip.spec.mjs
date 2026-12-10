import { test, expect } from "@playwright/test";

const roleNav = page => page.getByRole("navigation", {name:"Workspace roles"});
const flipStage = page => page.locator(".flip-stage");

async function expectRole(page, role) {
  const dark = role === "Reviewer";
  await expect(page.locator("html")).toHaveAttribute("data-theme", dark ? "dark" : "light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", dark ? "#09090b" : "#ffffff");
  await expect(page.locator("body")).toHaveCSS("background-color", dark ? "rgb(9, 9, 11)" : "rgb(255, 255, 255)");
  await expect(roleNav(page).locator('[aria-current="true"]')).toHaveText(role);
}

async function expectWelcome(page) {
  await expect(page.locator("html")).toHaveAttribute("data-intro", "ready");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#ffffff");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator(".role-nav")).toBeHidden();
  const reaction = page.getByRole("img", {
    name:"Human research plus agent collaboration, catalyzed by Catalex, produces a research paper.",
  });
  await expect(reaction).toBeVisible();
  await expect(reaction.locator(".reactant")).toHaveText(["Researchhuman", "Collaborationagent", "Paper"]);
  await expect(reaction.locator(".operator")).toHaveText("+");
  await expect(reaction.locator(".catalyst-brand")).toHaveText("Catalex");
  await expect(reaction.locator(".reaction-shaft")).toHaveAttribute("d", "M2 12H176");
}

const angle = page => page.locator(".flip-card").evaluate(card => {
  const matrix = new DOMMatrix(getComputedStyle(card).transform);
  return Math.atan2(matrix.m31, matrix.m11) * 180 / Math.PI;
});
const progress = page => flipStage(page).evaluate(stage =>
  -stage.getBoundingClientRect().top / (stage.offsetHeight - innerHeight)
);
const scrollStage = (page, fraction) => flipStage(page).evaluate((stage, fraction) => {
  scrollTo({
    top:scrollY + stage.getBoundingClientRect().top + (stage.offsetHeight - innerHeight) * fraction,
    behavior:"instant",
  });
}, fraction);

for (const width of [1440, 768, 760, 390, 320]) {
  test(`Author navigation appears after Welcome and fits at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await page.goto("./?playIntro=0#top");
    await expectWelcome(page);
    const header = page.locator(".site-header");
    const mark = header.locator(".brand img");
    const welcomeMark = await mark.boundingBox();
    const welcomeHeader = await header.boundingBox();
    await page.getByRole("button", {name:"Scroll down to learn more"}).click();
    await expect(page.locator("html")).toHaveAttribute("data-intro", "complete");
    await expect(roleNav(page)).toBeVisible();
    await expect(roleNav(page)).toHaveCSS("opacity", "1");
    await expectRole(page, "Author");

    const pill = await roleNav(page).boundingBox();
    const bar = await header.boundingBox();
    expect(Math.abs(pill.y + pill.height / 2 - bar.y - bar.height / 2)).toBeLessThan(1);
    const left = await header.locator(width > 760 ? ".header-changelog" : ".header-identity").boundingBox();
    const actions = await header.locator(".header-actions").boundingBox();
    expect(pill.x).toBeGreaterThan(left.x + left.width);
    expect(pill.x + pill.width).toBeLessThan(actions.x);
    if (width === 1440) {
      expect(Math.abs(pill.x + pill.width / 2 - bar.x - bar.width / 2)).toBeLessThan(1);
    } else if (width <= 760) {
      expect(bar.height).toBe(60);
      expect(bar).toEqual(welcomeHeader);
      expect(await mark.boundingBox()).toEqual(welcomeMark);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("the sticky window holds, rotates through 90 degrees, and reverses on scroll", async ({page}) => {
  await page.setViewportSize({width:1440, height:900});
  await page.goto("./#main");
  await expectRole(page, "Author");
  await expect(flipStage(page)).toHaveCSS("height", "2070px");
  const sticky = page.locator(".flip-sticky");
  await expect(sticky).toHaveCSS("position", "sticky");
  const copy = page.locator(".flip-header");
  const front = copy.locator(".flip-copy-front");
  const back = copy.locator(".flip-copy-back");

  await scrollStage(page, .10);
  await expect.poll(() => angle(page)).toBeCloseTo(0, 1);
  await expect(front).toHaveCSS("opacity", "1");
  const authorCopy = await copy.boundingBox();
  await scrollStage(page, .30);
  await expect.poll(() => angle(page)).toBeCloseTo(11.25, 0);
  await scrollStage(page, .48);
  await expect.poll(async () => Math.abs(await angle(page) - 90)).toBeLessThan(1);
  await expect.poll(() => sticky.evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  expect(await copy.boundingBox()).toEqual(authorCopy);

  await scrollStage(page, .50);
  await expectRole(page, "Reviewer");
  await expect(front).toHaveAttribute("aria-hidden", "true");
  await expect(back).toHaveAttribute("aria-hidden", "false");
  await scrollStage(page, .66);
  await expect.poll(() => angle(page)).toBeCloseTo(168.75, 0);
  await scrollStage(page, .90);
  await expect.poll(() => angle(page)).toBeCloseTo(180, 1);
  await expect(back).toHaveCSS("opacity", "1");
  expect(await copy.boundingBox()).toEqual(authorCopy);

  await scrollStage(page, .46);
  await expectRole(page, "Author");
  await scrollStage(page, 0);
  await expect.poll(() => angle(page)).toBeCloseTo(0, 1);
  await expect(front).toHaveAttribute("aria-hidden", "false");
  await expect(back).toHaveAttribute("aria-hidden", "true");
});

test("the sticky window keeps its aspect ratio and fits a short viewport", async ({page}) => {
  await page.setViewportSize({width:1440, height:450});
  await page.goto("./#reviewer");
  await expectRole(page, "Reviewer");
  const scene = await page.locator(".flip-scene").boundingBox();
  expect(scene.width / scene.height).toBeCloseTo(1440 / 914, 2);
  expect(scene.y + scene.height).toBeLessThan(450);
  const title = await page.locator(".flip-header").boundingBox();
  const header = await page.locator(".site-header").boundingBox();
  expect(title.y).toBeGreaterThan(header.y + header.height);
});

test("role links settle the flip and the two final sections stay dark", async ({page}) => {
  await page.goto("./#main");
  const historyLength = await page.evaluate(() => history.length);
  await roleNav(page).getByRole("link", {name:"Reviewer"}).click();
  await expect(page).toHaveURL(/#reviewer$/);
  await expect.poll(() => progress(page)).toBeCloseTo(.90, 2);
  await expect.poll(() => angle(page)).toBeCloseTo(180, 1);
  await expectRole(page, "Reviewer");

  const overview = page.locator("#reviewer + #reviewer-overview");
  const research = page.locator("#reviewer-overview + #for-researchers");
  await expect(overview.locator(".reviewer-card")).toHaveCount(4);
  await expect(overview.getByRole("heading", {name:"Built for the other side of peer review."})).toBeAttached();
  await overview.scrollIntoViewIfNeeded();
  await expect(overview).toHaveCSS("background-color", "rgb(9, 9, 11)");
  await expect(page.locator("#main > section").last()).toHaveAttribute("id", "for-researchers");
  const title = research.getByRole("heading", {name:"Built for researchers, by researchers."});
  await title.scrollIntoViewIfNeeded();
  await expect(title).toBeInViewport();
  await expect(research).toHaveCSS("background-color", "rgb(9, 9, 11)");

  await roleNav(page).getByRole("link", {name:"Author"}).click();
  await expect(page).toHaveURL(/#main$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expectRole(page, "Author");
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test("the Reviewer deep link settles and both Welcome routes reset the theme", async ({page}) => {
  for (const returnViaLogo of [true, false]) {
    await page.goto("./#reviewer");
    await expect(page.locator(".intro-scene")).toHaveCount(0);
    await expect.poll(() => progress(page)).toBeCloseTo(.90, 2);
    await expectRole(page, "Reviewer");
    if (returnViaLogo) await page.locator(".site-header .brand").click();
    else await page.evaluate(() => { location.hash = "#top"; });
    await expect(page).toHaveURL(/#top$/);
    await expectWelcome(page);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  }
});

test("only the homepage has role navigation and a dark theme", async ({page}) => {
  await page.goto("./#reviewer");
  await expectRole(page, "Reviewer");
  for (const path of ["download/", "docs/", "changelog/"]) {
    expect((await page.goto(`./${path}`)).ok()).toBe(true);
    await expect(page.locator(".role-nav")).toHaveCount(0);
    await expect(page.locator('html[data-theme="dark"]')).toHaveCount(0);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  }
});

test("reduced motion leaves a flat Reviewer window and switches at 55 percent", async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./#main");
  await expectRole(page, "Author");
  const section = page.locator("#reviewer");
  await expect(section.locator(".flip-sticky")).toHaveCSS("position", "static");
  await expect(flipStage(page)).toHaveCSS("padding-top", "72px");
  expect(await flipStage(page).evaluate(el => el.offsetHeight)).toBeLessThan(844);
  await expect(section.locator(".flip-copy-front")).toBeHidden();
  await expect(section.locator(".flip-copy-back")).toHaveAttribute("aria-hidden", "false");
  await expect(section.locator(".flip-face-back")).toHaveCSS("transform", "none");
  await expect(section.locator(".flip-card")).toHaveCSS("transform", "none");
  await expect(section.locator(".flip-face-front")).toHaveCSS("opacity", "0");

  const placeSection = fraction => section.evaluate((el, fraction) => {
    scrollTo({top:scrollY + el.getBoundingClientRect().top - innerHeight * fraction, behavior:"instant"});
  }, fraction);
  await placeSection(.56);
  await expectRole(page, "Author");
  await placeSection(.54);
  await expectRole(page, "Reviewer");
  await placeSection(.56);
  await expectRole(page, "Author");

  await roleNav(page).getByRole("link", {name:"Reviewer"}).click();
  await expect(page).toHaveURL(/#reviewer$/);
  await expectRole(page, "Reviewer");
  expect(await section.evaluate(el => Math.abs(
    el.getBoundingClientRect().top - document.querySelector(".site-header").getBoundingClientRect().bottom - 12
  ))).toBeLessThan(1);
  await roleNav(page).getByRole("link", {name:"Author"}).click();
  await expectRole(page, "Author");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});
