import { test, expect } from "@playwright/test";

const workspaceHeadings = [
  "One focus at a time.",
  "Deeper focus, temporarily.",
  "Extra windows, when you want them.",
];
const workspaceSteps = ["Two columns", "Expand", "Pop out"];

test("neutral page, real captures, and local links work under a Pages subpath", async ({
	page,
}) => {
	const errors = [],
		failed = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("response", (r) => {
		if (r.status() >= 400) failed.push(r.url());
	});
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("./#main");
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(
		"Catalex, at a glance.",
	);
	await expect(page.locator(".hero, .hero-demo-video")).toHaveCount(0);
	await expect(page.locator(".eyebrow, .flip-kicker, .story-caption")).toHaveCount(0);
	// Only the closing call to action repeats the Welcome buttons inside Main.
	await expect(page.locator("#main .hero-actions:not(.closing-actions)")).toHaveCount(0);
	const github=page.locator(".header-github");
	await expect(github).toHaveAccessibleName("GitHub");
	await expect(github).toHaveAttribute("href","https://github.com/Catalex-app/Catalex");
	await expect(github).toHaveText("");
	const downloadBox=await page.locator(".header-download").boundingBox();
	const githubBox=await github.boundingBox();
	expect(githubBox.x).toBeGreaterThan(downloadBox.x+downloadBox.width);
	expect(githubBox.height).toBeCloseTo(downloadBox.height,0);
	await expect(page.locator("#highlights-title")).toHaveText("Catalex, at a glance.");
	const cards = page.locator("#highlights .glance-card");
	await expect(cards.locator("h3")).toHaveText(["From first draft to camera-ready", "With agents", "Git & sync", "Reviewer mode"]);
	expect(await cards.evaluateAll(items => items.map(card => card.getAttribute("href"))))
		.toEqual(["#chapter-workspace", "#chapter-context", "#chapter-git", "#reviewer-workspace"]);
	await expect(page.locator("iframe")).toHaveCount(0);
	const chapters = page.locator("#author-story article.story-chapter");
	expect(await chapters.evaluateAll(items => items.map(chapter => chapter.id))).toEqual([
		"chapter-workspace", "chapter-context", "chapter-comments", "your-agent", "chapter-git",
	]);
	await expect(chapters.first().locator(".win-split")).toHaveAttribute("src", "./assets/workspace-editor.jpg");
	await expect(page.locator("#chapter-git img")).toHaveCount(4);
	expect(
		await page.locator("body").evaluate((e) => getComputedStyle(e).color),
	).toBe("rgb(24, 24, 27)");
	for (const link of await page.locator('a[href^="#"]').all())
		await expect(page.locator(await link.getAttribute("href"))).toHaveCount(1);
	for (const image of await page.locator("img").all()) {
		await image.scrollIntoViewIfNeeded();
		await expect
			.poll(() => image.evaluate((e) => e.complete && e.naturalWidth > 0))
			.toBe(true);
	}
	const merge = page.locator('#chapter-git img[src="./assets/git-merge.jpg"]');
	await expect(merge).toHaveAttribute("width", "2880");
	await expect(merge).toHaveAttribute("height", "1828");
	expect(await merge.evaluate(img => [img.naturalWidth, img.naturalHeight])).toEqual([2880, 1828]);
	expect(failed).toEqual([]);
	expect(errors).toEqual([]);
});

for (const width of [360, 390, 768, 949, 1440]) {
	test(`layout fits at ${width}px and chapter links support keyboard navigation`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 1000 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("./#main");
		await expect(page.locator('html')).toHaveAttribute('data-intro', 'complete');
		await page.evaluate(() => document.fonts.ready);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBe(true);
		for (const nav of [
			page.getByRole("navigation", { name: "Author sections" }),
			page.getByRole("navigation", { name: "Reviewer sections" }),
		]) {
			if (width <= 960) await expect(nav).toBeHidden();
			else await expect(nav).toBeVisible();
		}
		const columns = selector => page.locator(selector).evaluate(el =>
			getComputedStyle(el).gridTemplateColumns.split(" ").length
		);
		expect(await columns(".glance-grid")).toBe(width <= 760 ? 1 : 3);
		const write = page.locator('.glance-card[href="#chapter-workspace"]');
		await write.focus();
		await expect(write).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(page).toHaveURL(/#chapter-workspace$/);
		await expect(page.locator("#chapter-workspace")).toBeFocused();
		await expect(page.locator("#chapter-workspace").getByRole("heading", { name: workspaceHeadings[0] })).toBeInViewport();
		await page.screenshot({
			path: `output/revised-${width}.png`,
			fullPage: true,
		});
	});
}

test("root preview serves the site and blocks private project files", async ({
	request,
}) => {
	expect((await request.get("http://127.0.0.1:4323/")).ok()).toBe(true);
	// Capture bundles may be generated locally, but must never enter the deployed build.
	for (const resource of ["assets/workspace/index.html", "assets/workspace/paper.json"])
		expect((await request.get(`./${resource}`)).status()).toBe(404);
	for (const resource of [
		".git/config",
		".githubissues.json",
		".env",
		".release-env.sh",
		"docs/website/01-story-and-structure.md",
		"workspace-demo/main.tsx",
	])
		expect(
			(await request.get(`http://127.0.0.1:4323/${resource}`)).status(),
		).toBe(404);
});

for (const width of [390, 1010]) {
  test(`Main header stays sticky and top links work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("./#top");
    await page.getByRole("button",{name:"Scroll down to learn more"}).click();
    const expectTop = async () => {
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      expect(await page.locator(".site-header").evaluate(el => el.getBoundingClientRect().top)).toBe(width<600 ? 12 : 16);
    };
    await expectTop();
    const header=page.locator(".site-header");
    await expect(header).toHaveCSS("position","sticky");
    await expect(header).toHaveCSS("background-color","rgba(255, 255, 255, 0.96)");
    await expect(header).toHaveCSS("border-radius",width<600 ? "12px" : "14px");
    for(const top of [450,1200]) {
      await page.evaluate(top=>scrollTo({top,behavior:"instant"}),top);
      expect(await page.evaluate(()=>scrollY)).toBe(top);
      const box=await header.boundingBox();
      expect(box.y).toBe(width<600 ? 12 : 16);
      expect(box.height).toBe(width<600 ? 60 : 64);
      if(width>760) await expect(page.locator(".header-download")).toBeInViewport();
      else await expect(page.locator(".header-download")).toBeHidden();
      await expect(page.locator(".header-github")).toBeInViewport();
      expect(await header.evaluate(el=>el.contains(document.elementFromPoint(innerWidth/2,el.getBoundingClientRect().top+12)))).toBe(true);
    }
    await page.screenshot({path:`output/main-sticky-header-${width}.png`});
    await page.locator(".site-header .brand").click();
    await expect(page.locator("html")).toHaveAttribute("data-intro","ready");
    await expectTop();
    await page.getByRole("button",{name:"Scroll down to learn more"}).click();
    await expect(page.locator("html")).toHaveAttribute("data-intro","complete");
    await expect(page.locator(".site-footer")).toHaveCount(0);
    await page.evaluate(() => scrollTo({top: document.documentElement.scrollHeight, behavior: 'instant'}));
    await expect(page.locator(".site-header .brand")).toBeInViewport();
    await page.screenshot({path:`output/main-ending-${width}.png`});
    await page.locator(".site-header .brand").click();
    await expect(page.locator("html")).toHaveAttribute("data-intro","ready");
    await expectTop();
  });
}

async function expectWorkspaceBeat(stage, beat) {
  await expect(stage).toHaveAttribute("data-workspace-beat", String(beat));
  await expect(stage.getByRole("heading")).toHaveText(workspaceHeadings[beat]);
  await expect(stage.locator(".workspace-steps button[aria-pressed='true']")).toHaveText(workspaceSteps[beat]);
  await expect(stage.locator(".workspace-beat-copy[data-active='true']")).toHaveCSS("opacity", "1");
  await expect(stage.locator(".win-expanded")).toHaveCSS("opacity", beat === 1 ? "1" : "0");
  await expect(stage.locator(".workspace-popout-win")).toHaveCSS("opacity", beat === 2 ? "1" : "0");
  expect(await stage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("desktop scroll and step buttons drive the sticky Workspace stage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#chapter-workspace");
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator("#chapter-workspace");
  const viewport = stage.locator(".workspace-viewport");
  const nav = page.getByRole("navigation", { name: "Author sections" });
  const current = nav.locator('[aria-current="location"]');
  await expect(stage.locator(".workspace-beat-copy h3")).toHaveText(workspaceHeadings);
  await expect(stage.locator(".workspace-sticky")).toHaveCSS("position", "sticky");

  let windowTop;
  for (const [beat, progress] of [.06, .5, .94].entries()) {
    await stage.evaluate((el, progress) => {
      const sticky = el.querySelector(".workspace-sticky");
      const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
      scrollTo({ top: start + (el.offsetHeight - sticky.offsetHeight) * progress, behavior: "instant" });
    }, progress);
    await expectWorkspaceBeat(stage, beat);
    await expect(current).toHaveText("Workspace", { useInnerText: true });
    expect(await nav.evaluate(el => el.getBoundingClientRect().top)).toBe(0);
    const {y} = await viewport.boundingBox();
    windowTop ??= y;
    expect(Math.abs(y - windowTop)).toBeLessThan(1);
  }

  for (const file of ["workspace-expanded.jpg", "workspace-popout-editor.jpg"]) {
    const image = stage.locator(`img[src="./assets/${file}"]`);
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }
  const navBox = await nav.boundingBox();
  for (const selector of [".workspace-main-win", ".workspace-popout-win"]) {
    const window = await stage.locator(selector).boundingBox();
    expect(window.x).toBeGreaterThanOrEqual(navBox.x + navBox.width - 1);
    expect(window.x + window.width).toBeLessThanOrEqual(1440);
  }

  await stage.getByRole("button", { name: "Two columns" }).click();
  await expectWorkspaceBeat(stage, 0);
  await stage.getByRole("button", { name: "Expand" }).click();
  await expectWorkspaceBeat(stage, 1);
  await stage.getByRole("button", { name: "Pop out" }).click();
  await expectWorkspaceBeat(stage, 2);
  await page.locator("#chapter-context").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
  await expect(current).toHaveText("Context", { useInnerText: true });
});

const contextSteps = ["Providers", "Select", "PDF tools"];
const contextHeadings = [
  "Bring the agent you already use.",
  "Source and PDF, right in context.",
  "An agent that actually sees the page.",
];

async function expectContextBeat(stage, beat) {
  await expect(stage).toHaveAttribute("data-context-beat", String(beat));
  const buttons = stage.locator(".context-steps button");
  const copies = stage.locator(".context-beat-copy");
  for (let index = 0; index < contextSteps.length; index++) {
    await expect(buttons.nth(index)).toHaveAttribute("aria-pressed", String(index === beat));
    await expect(copies.nth(index)).toHaveAttribute("data-active", String(index === beat));
    await expect(copies.nth(index)).toHaveAttribute("aria-hidden", String(index !== beat));
  }
  await expect(stage.locator(".ctx-layer-tools")).toHaveCSS("opacity", beat === 2 ? "1" : "0");
  expect(await stage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("desktop scroll and step buttons drive the sticky Context stage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#chapter-context");
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator("#chapter-context");
  const viewport = stage.locator(".context-viewport");
  const nav = page.getByRole("navigation", { name: "Author sections" });
  const current = nav.locator('[aria-current="location"]');
  await expect(stage.locator(".context-beat-copy h3")).toHaveText(contextHeadings);
  await expect(stage.locator(".context-sticky")).toHaveCSS("position", "sticky");

  let windowTop;
  for (const [beat, progress] of [.04, .5, .94].entries()) {
    await stage.evaluate((el, progress) => {
      const sticky = el.querySelector(".context-sticky");
      const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
      scrollTo({ top: start + (el.offsetHeight - sticky.offsetHeight) * progress, behavior: "instant" });
    }, progress);
    await expectContextBeat(stage, beat);
    await expect(current).toHaveText("Context", { useInnerText: true });
    const {y} = await viewport.boundingBox();
    windowTop ??= y;
    expect(Math.abs(y - windowTop)).toBeLessThan(1);
  }

  for (const file of ["context-duet.jpg", "context-select.jpg", "context-pdf-tools.jpg"]) {
    const image = stage.locator(`img[src="./assets/${file}"]`);
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }

  await stage.getByRole("button", { name: "Providers" }).click();
  await expectContextBeat(stage, 0);
  await stage.getByRole("button", { name: "Select" }).click();
  await expectContextBeat(stage, 1);
  await stage.getByRole("button", { name: "PDF tools" }).click();
  await expectContextBeat(stage, 2);
});

for (const [width, reducedMotion] of [[1440, "reduce"], [390, "no-preference"]]) {
  test(`Context buttons switch beats without scrolling at ${width}px with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("./#chapter-context");
    await page.evaluate(() => document.fonts.ready);
    const stage = page.locator("#chapter-context");
    await expect(stage.locator(".context-sticky")).toHaveCSS("position", "static");
    await stage.locator(".context-steps").scrollIntoViewIfNeeded();
    const initialScroll = await page.evaluate(() => scrollY);
    for (const [beat, name] of contextSteps.entries()) {
      await stage.getByRole("button", { name, exact: true }).click();
      await expectContextBeat(stage, beat);
      expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
    }
  });
}

const commentsSteps = ["Highlight", "Your comments", "Agent comments"];
const commentsHeadings = [
  "Highlight anywhere, synced to the PDF.",
  "Comment in place, or send to chat.",
  "Agent review, right in the margin.",
];

async function expectCommentsBeat(stage, beat) {
  await expect(stage).toHaveAttribute("data-comments-beat", String(beat));
  const buttons = stage.locator(".comments-steps button");
  const copies = stage.locator(".comments-beat-copy");
  for (let index = 0; index < commentsSteps.length; index++) {
    await expect(buttons.nth(index)).toHaveAttribute("aria-pressed", String(index === beat));
    await expect(copies.nth(index)).toHaveAttribute("data-active", String(index === beat));
    await expect(copies.nth(index)).toHaveAttribute("aria-hidden", String(index !== beat));
  }
  await expect(stage.locator(".cmt-layer-user")).toHaveCSS("opacity", beat === 1 ? "1" : "0");
  await expect(stage.locator(".cmt-layer-agent")).toHaveCSS("opacity", beat === 2 ? "1" : "0");
  expect(await stage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("desktop scroll and step buttons drive the sticky Comments stage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#chapter-comments");
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator("#chapter-comments");
  const viewport = stage.locator(".comments-viewport");
  const nav = page.getByRole("navigation", { name: "Author sections" });
  const current = nav.locator('[aria-current="location"]');
  await expect(stage.locator(".comments-beat-copy h3")).toHaveText(commentsHeadings);
  await expect(stage.locator(".comments-sticky")).toHaveCSS("position", "sticky");

  let windowTop;
  for (const [beat, progress] of [.04, .5, .94].entries()) {
    await stage.evaluate((el, progress) => {
      const sticky = el.querySelector(".comments-sticky");
      const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
      scrollTo({ top: start + (el.offsetHeight - sticky.offsetHeight) * progress, behavior: "instant" });
    }, progress);
    await expectCommentsBeat(stage, beat);
    await expect(current).toHaveText("Comments", { useInnerText: true });
    const {y} = await viewport.boundingBox();
    windowTop ??= y;
    expect(Math.abs(y - windowTop)).toBeLessThan(1);
  }

  for (const file of ["comments-highlight.jpg", "comments-user.jpg", "comments-agent.jpg"]) {
    const image = stage.locator(`img[src="./assets/${file}"]`);
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }

  for (const [beat, name] of commentsSteps.entries()) {
    await stage.getByRole("button", { name, exact: true }).click();
    await expectCommentsBeat(stage, beat);
  }
});

for (const [width, reducedMotion] of [[1440, "reduce"], [390, "no-preference"]]) {
  test(`Comments buttons switch beats without scrolling at ${width}px with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("./#chapter-comments");
    await page.evaluate(() => document.fonts.ready);
    const stage = page.locator("#chapter-comments");
    await expect(stage.locator(".comments-sticky")).toHaveCSS("position", "static");
    await stage.locator(".comments-steps").scrollIntoViewIfNeeded();
    const initialScroll = await page.evaluate(() => scrollY);
    for (const [beat, name] of commentsSteps.entries()) {
      await stage.getByRole("button", { name, exact: true }).click();
      await expectCommentsBeat(stage, beat);
      expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
    }
  });
}

const gitSteps = ["Git GUI", "3-way merge", "Rewind"];
const gitHeadings = [
  "Work offline. Sync without breaking anyone’s flow.",
  "Merge conflicts? No worries.",
  "Oops? We’ve got you covered.",
];

async function expectGitBeat(stage, beat) {
  await expect(stage).toHaveAttribute("data-git-beat", String(beat));
  const buttons = stage.locator(".git-steps button");
  const copies = stage.locator(".git-beat-copy");
  for (let index = 0; index < gitSteps.length; index++) {
    await expect(buttons.nth(index)).toHaveAttribute("aria-pressed", String(index === beat));
    await expect(copies.nth(index)).toHaveAttribute("data-active", String(index === beat));
    await expect(copies.nth(index)).toHaveAttribute("aria-hidden", String(index !== beat));
  }
  await expect(stage.locator(".git-collage-layer")).toHaveCSS("opacity", beat === 0 ? "1" : "0");
  await expect(stage.locator(".git-layer-merge")).toHaveCSS("opacity", beat === 1 ? "1" : "0");
  await expect(stage.locator(".git-layer-rewind")).toHaveCSS("opacity", beat === 2 ? "1" : "0");
  expect(await stage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("desktop scroll and step buttons drive the sticky Git & Sync stage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#chapter-git");
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator("#chapter-git");
  const viewport = stage.locator(".git-viewport");
  const nav = page.getByRole("navigation", { name: "Author sections" });
  const current = nav.locator('[aria-current="location"]');
  await expect(stage.locator(".git-beat-copy h3")).toHaveText(gitHeadings);
  await expect(stage.locator(".git-sticky")).toHaveCSS("position", "sticky");

  let windowTop;
  for (const [beat, progress] of [.04, .34, .60].entries()) {
    await stage.evaluate((el, progress) => {
      const sticky = el.querySelector(".git-sticky");
      const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
      scrollTo({ top: start + (el.offsetHeight - sticky.offsetHeight) * progress, behavior: "instant" });
    }, progress);
    await expectGitBeat(stage, beat);
    await expect(current).toHaveText("Git & Sync", { useInnerText: true });
    const {y} = await viewport.boundingBox();
    windowTop ??= y;
    expect(Math.abs(y - windowTop)).toBeLessThan(1);
  }

  for (const file of ["git-actions-card.jpg", "git-commit-card.jpg", "git-merge.jpg", "rewind.jpg"]) {
    const image = stage.locator(`img[src="./assets/${file}"]`);
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }

  for (const [beat, name] of gitSteps.entries()) {
    await stage.getByRole("button", { name, exact: true }).click();
    await expectGitBeat(stage, beat);
  }
});

for (const [width, reducedMotion] of [[1440, "reduce"], [390, "no-preference"]]) {
  test(`Git & Sync buttons switch beats without scrolling at ${width}px with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("./#chapter-git");
    await page.evaluate(() => document.fonts.ready);
    const stage = page.locator("#chapter-git");
    await expect(stage.locator(".git-sticky")).toHaveCSS("position", "static");
    await stage.locator(".git-steps").scrollIntoViewIfNeeded();
    const initialScroll = await page.evaluate(() => scrollY);
    for (const [beat, name] of gitSteps.entries()) {
      await stage.getByRole("button", { name, exact: true }).click();
      await expectGitBeat(stage, beat);
      expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
    }
  });
}

test("mirrored Reviewer right rail and discrete dark stages work on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#reviewer-workspace");
  await page.evaluate(() => document.fonts.ready);

  const nav = page.getByRole("navigation", { name: "Reviewer sections" });
  const links = nav.getByRole("link");
  const current = nav.locator('[aria-current="location"]');
  await expect(links).toHaveText(["Workspace", "Agent", "Trace"], { useInnerText: true });
  await expect(nav).toHaveCSS("position", "sticky");

  // Verify right-aligned mirrored rail sits to the right of the Reviewer chapter column,
  // with the Author button placed on top above Workspace / Agent / Trace.
  await page.evaluate(() => {
    const ws = document.getElementById("reviewer-workspace");
    scrollTo({ top: scrollY + ws.getBoundingClientRect().top + innerHeight * .78, behavior: "instant" });
  });
  await expect(page.locator("html")).toHaveAttribute("data-bridge", "reviewer");
  await expect(page.locator("#reviewer-workspace .rev-sticky")).toHaveCSS("opacity", "1");
  const navBox = await nav.boundingBox();
  const stageBox = await page.locator("#reviewer-workspace .rev-viewport").boundingBox();
  expect(navBox.x).toBeGreaterThanOrEqual(stageBox.x + stageBox.width - 1);
  const authorBtnBox = await nav.locator(".story-nav-author").boundingBox();
  const firstLinkBox = await links.first().boundingBox();
  expect(authorBtnBox.y + authorBtnBox.height).toBeLessThan(firstLinkBox.y);

  // Verify all 3 Reviewer stages switch cleanly via scroll and step buttons
  const specs = [
    ["#reviewer-workspace", "Workspace", ["Artisan", "Duet"], [.42, .92]],
    ["#reviewer-agent", "Agent", ["Draft first", "Debate & refine", "Grounded refs"], [.05, .5, .94]],
    ["#reviewer-trace", "Trace", ["Overview", "Export"], [.08, .92]],
  ];
  for (const [id, railLabel, stepNames, progresses] of specs) {
    const stage = page.locator(id);
    for (const [beat, progress] of progresses.entries()) {
      await stage.evaluate((el, progress) => {
        const sticky = el.querySelector(".rev-sticky");
        const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
        scrollTo({ top: start + (el.offsetHeight - sticky.offsetHeight) * progress, behavior: "instant" });
      }, progress);
      await expect(stage).toHaveAttribute("data-rev-beat", String(beat));
      await expect(stage.locator(".rev-steps button[aria-pressed='true']")).toHaveText(stepNames[beat]);
      await expect(current).toHaveText(railLabel, { useInnerText: true });
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    }
    for (const [beat, name] of stepNames.entries()) {
      await stage.getByRole("button", { name, exact: true }).click();
      await expect(stage).toHaveAttribute("data-rev-beat", String(beat));
    }
  }

  // Clicking Author ↑ jumps back above the flip into light mode!
  await page.locator(".story-nav-author").click();
  await expect(page).toHaveURL(/#chapter-workspace$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

for (const [width, reducedMotion] of [[1440, "reduce"], [390, "no-preference"]]) {
  test(`Workspace buttons switch beats without scrolling at ${width}px with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("./#chapter-workspace");
    await page.evaluate(() => document.fonts.ready);
    const stage = page.locator("#chapter-workspace");
    await expect(stage.locator(".workspace-sticky")).toHaveCSS("position", "static");
    await stage.locator(".workspace-steps").scrollIntoViewIfNeeded();
    const initialScroll = await page.evaluate(() => scrollY);
    for (const [beat, name] of workspaceSteps.entries()) {
      await stage.getByRole("button", { name, exact: true }).click();
      await expectWorkspaceBeat(stage, beat);
      expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
    }
  });
}

test("the story rail stays sticky and tracks the chapter at the reading line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#main");
  await page.evaluate(() => document.fonts.ready);
  const nav = page.getByRole("navigation", { name: "Author sections" });
  const links = nav.getByRole("link");
  const current = nav.locator('[aria-current="location"]');
  await expect(links).toHaveText(["Workspace", "Context", "Comments", "Sandbox", "Git & Sync"], { useInnerText: true });
  await expect(current).toHaveText("Workspace", { useInnerText: true });
  await expect(nav).toHaveCSS("position", "sticky");
  const linkWidths = () => links.evaluateAll(items => items.map(link => link.getBoundingClientRect().width));
  const initialWidths = await linkWidths();

  const placeChapter = (id, fraction) => page.locator(id).evaluate((chapter, fraction) => {
    scrollTo({
      top: scrollY + chapter.getBoundingClientRect().top - innerHeight * fraction,
      behavior: "instant",
    });
  }, fraction);
  await placeChapter("#chapter-context", .36);
  await expect(current).toHaveText("Workspace", { useInnerText: true });
  await placeChapter("#chapter-context", .34);
  await expect(current).toHaveText("Context", { useInnerText: true });
  await expect.poll(() => nav.evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  const navListCenter = await nav.locator("ol").evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.top + r.height / 2;
  });
  expect(Math.abs(navListCenter - 450)).toBeLessThan(60);
  expect(await linkWidths()).toEqual(initialWidths);

  for (const [name, id] of [["Comments", "chapter-comments"], ["Git & Sync", "chapter-git"]]) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(current).toHaveText(name, { useInnerText: true });
    await expect(page.locator(`#${id} [data-active="true"] h3, #${id} > .story-copy h3`)).toBeInViewport();
    expect(await linkWidths()).toEqual(initialWidths);
  }

  await page.locator('.glance-card[href="#chapter-context"]').click();
  await expect(page).toHaveURL(/#chapter-context$/);
  await expect(current).toHaveText("Context", { useInnerText: true });
  await expect(page.locator('#chapter-context [data-active="true"] h3')).toBeInViewport();
  expect(await linkWidths()).toEqual(initialWidths);
});

for (const [name, selector] of [["glance card", ".glance-card-reviewer"], ["story rail", ".story-nav-reviewer"]]) {
  test(`the Reviewer ${name} scrolls through the flip directly into Reviewer Workspace`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("./#main");
    await page.evaluate(() => document.fonts.ready);

    const stage = page.locator("#reviewer .flip-stage");
    await stage.evaluate(el => {
      window.crossedFlipDuringJump = false;
      addEventListener("scroll", () => {
        const fraction = -el.getBoundingClientRect().top / (el.offsetHeight - innerHeight);
        if (fraction > .25 && fraction < .80) window.crossedFlipDuringJump = true;
      }, { passive: true });
    });

    await page.locator(selector).click();
    await expect(page).toHaveURL(/#reviewer-workspace$/);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-bridge", "reviewer");
    await expect(page.locator("#reviewer-workspace .rev-sticky")).toHaveCSS("opacity", "1");
    expect(await page.evaluate(() => window.crossedFlipDuringJump)).toBe(true);
    await expect(page.locator("#reviewer-workspace [data-beat='0'] h3")).toBeInViewport();
  });
}

for (const width of [390, 1010]) {
  test(`scroll reveals replay and respect motion preferences at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height:1000});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('./#main');
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'complete');
    const story = page.locator('#your-agent .agent-story');
    await expect(story).toHaveAttribute('data-reveal', 'pending');
    await page.evaluate(() => document.querySelector('#your-agent').scrollIntoView({behavior:'instant'}));
    await expect(story).toHaveAttribute('data-reveal', 'visible');
    await expect.poll(() => story.evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    await expect.poll(() => story.evaluate(el => el.getAnimations().length)).toBe(0);
    await page.evaluate(() => scrollTo({top:0,behavior:'instant'}));
    await expect(story).toHaveAttribute('data-reveal', 'pending');
    await page.evaluate(() => document.querySelector('#your-agent').scrollIntoView({behavior:'instant'}));
    await expect(story).toHaveAttribute('data-reveal', 'visible');
    await expect.poll(() => story.evaluate(el => el.getAnimations().length)).toBe(1);
    await expect.poll(() => story.evaluate(el => el.getAnimations().length)).toBe(0);
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(page.locator('[data-reveal="pending"]')).toHaveCount(0);
    expect(await page.locator(".glance-card").first().evaluate(el => getComputedStyle(el).opacity)).toBe("1");
    await page.reload();
    await expect(page.locator('[data-reveal="pending"]')).toHaveCount(0);
    expect(await story.evaluate(el=>getComputedStyle(el).opacity)).toBe('1');
  });
}

test('landing page stays usable when JavaScript is unavailable', async ({browser}) => {
  const context = await browser.newContext({javaScriptEnabled: false});
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4322/catalex.github.io/');
  await expect(page.locator('.intro-scene')).not.toBeVisible();
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await page.locator('.glance-card[href="#chapter-workspace"]').click();
  await expect(page).toHaveURL(/#chapter-workspace$/);
  await expect(page.locator('#chapter-workspace').getByRole("heading", { name: workspaceHeadings[0] })).toBeInViewport();
  await page.locator('.header-download').click();
  await expect(page.getByRole('heading', {name: 'Welcome to Catalex.'})).toBeVisible();
  await context.close();
});

test('a missing main script cannot leave the landing page hidden', async ({page}) => {
  await page.route('**/app.js', route => route.abort());
  await page.goto('./');
  await expect(page.locator('html')).toHaveClass(/intro-pending/);
  await page.waitForFunction(() => !document.documentElement.classList.contains('intro-pending'), null, {timeout: 10000});
  await expect(page.locator('.intro-scene')).not.toBeVisible();
  expect(await page.locator('#main').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
});

for (const width of [390, 1040]) {
  test(`download page directly downloads the GitHub DMG at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 1000});
    await page.emulateMedia({reducedMotion: 'reduce'});
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
    await page.goto('./#main');
    if(width>760) await page.locator('.header-download').click();
    else {
      await expect(page.locator('.header-download')).toBeHidden();
      await page.goto('./download/');
    }
    await expect(page).toHaveURL(/\/catalex\.github\.io\/download\/$/);
    await expect(page.getByRole('heading', {name: 'Welcome to Catalex.'})).toBeVisible();
    expect(await page.locator('.download-icon').evaluate(img => img.complete && img.naturalWidth === 512)).toBe(true);
    const url = page.url();
    const download = page.getByRole('link', {name: 'Download v0.1.0', exact: true});
    await expect(download.locator('svg use')).toHaveAttribute('href', '../assets/apple.svg#apple');
    const assetUrl = 'https://github.com/Catalex-app/Catalex/releases/download/v0.1.0/Catalex-0.1.0-arm64.dmg';
    await expect(download).toHaveAttribute('href', assetUrl);
    await page.route(assetUrl, route => route.fulfill({
      contentType:'application/x-apple-diskimage',
      headers:{'Content-Disposition':'attachment; filename="Catalex-0.1.0-arm64.dmg"'},
      body:'test download',
    }));
    const started = page.waitForEvent('download');
    await download.click();
    expect((await started).suggestedFilename()).toBe('Catalex-0.1.0-arm64.dmg');
    await expect(page).toHaveURL(url);
    await page.locator('.site-header .brand').click();
    await page.getByRole('button',{name:'Scroll down to learn more'}).click();
    if(width>760) await page.locator('.header-download').click();
    else {
      await expect(page.locator('.header-download')).toBeHidden();
      await page.goto('./download/');
    }
    await expect(page).toHaveURL(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: `output/download-${width}.png`, fullPage: true});
    expect(failures).toEqual([]);
  });
}

test("At a Glance fits the window as a bento and scrolls straight on", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#main");
  await expect(page.locator("html")).toHaveAttribute("data-intro", "complete");
  // At the very top of Main, where Keep scrolling to return lives, the bento fits the window.
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const gridBottom = await page.locator(".glance-grid").evaluate(el => el.getBoundingClientRect().bottom);
  expect(gridBottom).toBeLessThanOrEqual(900);
  expect(gridBottom).toBeGreaterThan(820);
  // No pinned hold: Workspace begins right where At a Glance ends.
  await expect(page.locator(".glance-stage")).not.toHaveCSS("position", "sticky");
  const ends = await page.evaluate(() => [
    document.getElementById("highlights").getBoundingClientRect().bottom,
    innerHeight,
  ]);
  expect(ends[0]).toBeCloseTo(ends[1], 0);
  const box = selector => page.locator(selector).boundingBox();
  const [write, collaborate, recover, review] = await Promise.all(
    [".glance-card-write", ".glance-card-collaborate", ".glance-card-recover", ".glance-card-reviewer"].map(box));
  // Write is the tall tile; Collaborate spans the two small tiles beneath it.
  expect(write.height).toBeGreaterThan(collaborate.height * 1.8);
  expect(collaborate.width).toBeGreaterThan(recover.width + review.width);
  expect(recover.y).toBeCloseTo(review.y, 0);
  expect(review.x).toBeGreaterThan(recover.x);
  await expect(page.locator(".glance-card-reviewer")).toHaveCSS("background-color", "rgb(20, 19, 22)");
});
