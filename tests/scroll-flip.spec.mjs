import { test, expect } from "@playwright/test";

const flipStage = page => page.locator(".flip-stage");

async function expectRole(page, role) {
  const dark = role === "Reviewer";
  await expect(page.locator("html")).toHaveAttribute("data-theme", dark ? "dark" : "light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", dark ? "#141316" : "#ffffff");
  await expect(page.locator("body")).toHaveCSS("background-color", dark ? "rgb(20, 19, 22)" : "rgb(255, 255, 255)");
}

async function expectWelcome(page) {
  await expect(page.locator("html")).toHaveAttribute("data-intro", "ready");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#ffffff");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator(".role-nav")).toHaveCount(0);
  const reaction = page.getByRole("img", {
    name:"Human research plus agent collaboration, catalyzed by Catalex, produces a research paper.",
  });
  await expect(reaction).toBeVisible();
  await expect(reaction.locator(".reactant")).toHaveText(["Researchhuman", "Collaborationagent", "Paper"]);
  await expect(reaction.locator(".operator")).toHaveText("+");
  await expect(reaction.locator(".catalyst-brand > span")).toHaveText("Catalex");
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
  test(`Main header stays clean without role pill and fits at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await page.goto("./?playIntro=0#top");
    await expectWelcome(page);
    const header = page.locator(".site-header");
    const mark = header.locator(".brand img");
    const welcomeMark = await mark.boundingBox();
    const welcomeHeader = await header.boundingBox();
    await page.getByRole("button", {name:"Scroll down to learn more"}).click();
    await expect(page.locator("html")).toHaveAttribute("data-intro", "complete");
    await expect(page.locator(".role-nav")).toHaveCount(0);
    await expectRole(page, "Author");
    const bar = await header.boundingBox();
    if (width <= 760) {
      expect(bar.height).toBe(60);
      expect(bar).toEqual(welcomeHeader);
      expect(await mark.boundingBox()).toEqual(welcomeMark);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("Git & Sync scrolls into the flip, which turns with the scroll and scrolls on into Reviewer Workspace", async ({page}) => {
  await page.setViewportSize({width:1440, height:900});
  await page.goto("./#main");
  await expectRole(page, "Author");
  await expect(flipStage(page)).toHaveCSS("height", "2520px");
  await expect(page.locator("html")).not.toHaveAttribute("data-bridge", /.*/);
  const sticky = page.locator(".flip-sticky");
  await expect(sticky).toHaveCSS("position", "sticky");
  const front = page.locator(".flip-header .flip-copy-front");
  const back = page.locator(".flip-header .flip-copy-back");
  // Offsets in svh from the moment the flip window pins; the turn runs from 45 to 135 (FLIP_TURN in app.js).
  const scrollFlip = offset => flipStage(page).evaluate((stage, offset) => {
    scrollTo({top:scrollY + stage.getBoundingClientRect().top + innerHeight * offset / 100, behavior:"instant"});
  }, offset);

  // On the way in, Git & Sync and the flip window simply scroll; nothing morphs or fades.
  await scrollFlip(-50);
  const scene = page.locator(".flip-scene");
  await expect(scene).toHaveCSS("transform", "none");
  await expect(sticky).toHaveCSS("opacity", "1");
  await expect(page.locator(".git-stage .git-sticky")).toHaveCSS("opacity", "1");
  await expect.poll(() => angle(page)).toBeCloseTo(0, 1);

  // The card rests on the Author face for a few scrolls before it starts to turn.
  await scrollFlip(40);
  await expect.poll(() => angle(page)).toBeCloseTo(0, 1);
  await expect(front).toHaveCSS("opacity", "1");
  await expectRole(page, "Author");
  // The flip follows the scroll and reaches 90 degrees halfway through the turn.
  await scrollFlip(67.5);
  await expect.poll(() => angle(page)).toBeCloseTo(11.25, 0);
  await expectRole(page, "Author");
  await scrollFlip(90);
  await expect.poll(async () => Math.abs(await angle(page) - 90)).toBeLessThan(1);
  await scrollFlip(140);
  await expect.poll(() => angle(page)).toBeCloseTo(180, 1);
  await expectRole(page, "Reviewer");
  await expect(front).toHaveAttribute("aria-hidden", "true");
  await expect(back).toHaveAttribute("aria-hidden", "false");
  await expect(back).toHaveCSS("opacity", "1");
  // The turned-away Author face is hidden, so its window controls cannot bleed through mirrored.
  await expect(page.locator(".flip-face-front")).toHaveCSS("opacity", "0");
  await expect(page.locator(".flip-face-back")).toHaveCSS("opacity", "1");

  // Past the runway the flip scrolls away and Reviewer Workspace scrolls in below it, untransformed.
  await scrollFlip(230);
  await expect.poll(() => angle(page)).toBeCloseTo(180, 1);
  await expect(page.locator("#reviewer-workspace .rev-viewport")).toHaveCSS("transform", "none");
  await expect(page.locator("#reviewer-workspace .rev-sticky")).toHaveCSS("opacity", "1");
  const flipBottom = (await sticky.boundingBox()).y + (await sticky.boundingBox()).height;
  const revTop = (await page.locator("#reviewer-workspace").boundingBox()).y;
  expect(revTop).toBeGreaterThanOrEqual(flipBottom - 1);
  await expectRole(page, "Reviewer");

  // Reverse back through the turn.
  await scrollFlip(20);
  await expect.poll(() => angle(page)).toBeCloseTo(0, 1);
  await expectRole(page, "Author");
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

test("Reviewer jump goes straight to Reviewer Workspace and the two final sections stay dark", async ({page}) => {
  await page.goto("./#main");
  const historyLength = await page.evaluate(() => history.length);
  await page.locator(".glance-card-reviewer").click();
  await expect(page).toHaveURL(/#reviewer-workspace$/);
  await expectRole(page, "Reviewer");

  const reviewerStory = page.locator("#reviewer + #reviewer-story");
  await expect(reviewerStory.locator(".reviewer-chapter")).toHaveCount(3);
  await expect(reviewerStory.locator("#reviewer-workspace [data-beat='0'] h3")).toHaveText("Mirrored for reading first.");
  await expect(reviewerStory.locator("#reviewer-workspace [data-beat='0'] h3")).toBeInViewport();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(20, 19, 22)");
  // A short call to action closes the page, still in the Reviewer's dark theme.
  await expect(page.locator("#reviewer-story + #get-catalex")).toHaveCount(1);
  await expect(page.locator("#main > section").last()).toHaveAttribute("id", "get-catalex");
  await page.evaluate(() => scrollTo({top: document.documentElement.scrollHeight, behavior: "instant"}));
  await expect(page.getByRole("heading", {name: "A catalyst for your next paper."})).toBeInViewport();
  await expect(page.locator("#get-catalex .download-for-mac")).toHaveCSS("background-color", "rgb(244, 243, 246)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(20, 19, 22)");
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test("the Reviewer deep link settles and both Welcome routes reset the theme", async ({page}) => {
  for (const returnViaLogo of [true, false]) {
    await page.goto("./#reviewer");
    await expect(page.locator(".intro-scene")).toHaveCount(0);
    // Settles in the rest on the Reviewer face, halfway between the end of the turn and the runway.
    await expect.poll(() => progress(page)).toBeCloseTo(.875, 2);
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

  await page.locator(".glance-card-reviewer").click();
  await expect(page).toHaveURL(/#reviewer-workspace$/);
  await expectRole(page, "Reviewer");
  await expect(page.locator("#reviewer-workspace")).toBeInViewport();
  await page.evaluate(() => scrollTo({top: 0, behavior: "instant"}));
  await expectRole(page, "Author");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});
