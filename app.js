const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Git & Sync -> flip -> Reviewer Workspace is one pinned "bridge" on large screens.
// The three sticky stages overlap (see styles.css). Entering and leaving the flip are
// beats that play as timed morphs; in between, the flip itself follows the scroll.
// Offsets are in svh from the moment the flip window pins; keep in sync with styles.css.
const BRIDGE = {flip: 40, turnStart: 65, turnEnd: 155, reviewer: 180};
// Reviewer Workspace pins 140svh into the flip runway, so its first beat starts 40svh in.
const REVIEWER_BRIDGE_OFFSET = BRIDGE.reviewer - 140;

const bridgeMedia = matchMedia("(width > 760px) and (min-height: 541px) and (prefers-reduced-motion: no-preference)");
const root = document.documentElement;
const themeColor = document.querySelector('meta[name="theme-color"]');

// WebKit can prefer the #main anchor over native scroll restoration on reload.
// Keep the current offset on this history entry, never as a site-wide preference.
addEventListener("pagehide", () => {
  if (location.hash && location.hash !== "#top" && document.documentElement.dataset.intro === "complete") {
    history.replaceState({...history.state, catalexMainScroll: scrollY}, "");
  }
});
const savedMainScroll = history.state?.catalexMainScroll;
const restoringMainScroll = performance.getEntriesByType("navigation")[0]?.type === "reload" &&
  location.hash && location.hash !== "#top" && Number.isFinite(savedMainScroll);
if (restoringMainScroll) {
  addEventListener("pageshow", async () => {
    // Restore after entry setup removes Welcome-only copy and fonts settle.
    await entranceReady;
    await document.fonts.ready;
    requestAnimationFrame(() => scrollTo({top:savedMainScroll, left:0, behavior:"instant"}));
  }, {once:true});
}

// #top (or the bare homepage) is Welcome; #main and section anchors are Main.
// Return in place so the visible content can slide away without a document reload.
document.querySelector(".site-header")?.addEventListener("click", event => {
  if (!event.target.closest(".brand, .header-home")) return;
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || document.documentElement.dataset.intro !== "complete") return;
  event.preventDefault();
  showWelcome({focus:event.detail === 0});
});
addEventListener("hashchange", () => {
  if ((!location.hash || location.hash === "#top") && document.documentElement.dataset.intro === "complete") {
    showWelcome({pushHistory:false});
  }
});
addEventListener("pageshow", event => {
  if (event.persisted && (!location.hash || location.hash === "#top") && document.documentElement.dataset.intro === "complete") {
    location.reload();
  }
});

const entranceModule = import("./typewriter.js");
const entranceReady = entranceModule
  .then(({setupTypewriterEntrance}) => setupTypewriterEntrance(reducedMotion))
  .catch(() => {
    // A missing Intro must leave the ordinary homepage usable.
    clearTimeout(window.catalexIntroFallback);
    document.documentElement.classList.remove("intro-pending","typewriter-pending","welcome-preview","welcome-returning");
    document.documentElement.dataset.intro = "complete";
    document.querySelector(".intro-scene")?.remove();
    if (window.catalexIntroScrollRestoration) history.scrollRestoration = window.catalexIntroScrollRestoration;
  });
setupDemoVideo(document.querySelector(".hero-demo-video"));
setupStoryNav();
setupWorkspaceStage();
setupSandboxStage();
setupFlipSection();
setupWelcomeReturnGesture();

function setPageTheme(isDark) {
  const theme = isDark ? "dark" : "light";
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  themeColor.content = isDark ? "#141316" : "#ffffff";
}

function showWelcome(options) {
  entranceModule.then(({returnToWelcome}) => {
    setPageTheme(false);
    returnToWelcome(reducedMotion, options);
  });
}

function reviewerWorkspaceScrollTop() {
  const workspace = document.getElementById("reviewer-workspace");
  if (!workspace) return 0;
  if (bridgeMedia.matches) {
    // Settle inside the first Reviewer beat, after the morph out of the flip.
    return scrollY + workspace.getBoundingClientRect().top + innerHeight * (REVIEWER_BRIDGE_OFFSET + 30) / 100;
  }
  const offset = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)").matches
    ? 0
    : parseFloat(getComputedStyle(workspace).scrollMarginTop);
  return scrollY + workspace.getBoundingClientRect().top - offset;
}

function setupFlipSection() {
  const section = document.querySelector("#reviewer");
  if (!section) return;

  const stage = section.querySelector(".flip-stage");
  const header = document.querySelector(".site-header");
  const front = section.querySelectorAll(".flip-copy-front, .flip-face-front");
  const back = section.querySelectorAll(".flip-copy-back, .flip-face-back");
  const flipSticky = section.querySelector(".flip-sticky");
  const flipScene = section.querySelector(".flip-scene");
  const gitSticky = document.querySelector(".git-stage .git-sticky");
  const gitViewport = gitSticky?.querySelector(".git-viewport");
  const revSticky = document.querySelector("#reviewer-workspace .rev-sticky");
  const revViewport = revSticky?.querySelector(".rev-viewport");
  const morphTargets = [gitViewport, flipScene, revViewport];
  const clamp = value => Math.min(1, Math.max(0, value));
  const easeInOut = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  const runway = () => Math.max(1, stage.offsetHeight - innerHeight);
  let previousProgress;
  let showingBack;
  let frame = 0;
  let phase;

  function renderFlip(eased) {
    if (eased !== previousProgress) {
      const angle = eased * 180;
      const sinMid = Math.sin(angle * Math.PI / 180);
      section.style.setProperty("--flip-angle", `${angle}deg`);
      section.style.setProperty("--flip-scale", 1 - .065 * sinMid);
      section.style.setProperty("--flip-tilt", `${2.5 * sinMid}deg`);
      section.style.setProperty("--flip-front-opacity", clamp(1 - (eased - .32) / .18));
      section.style.setProperty("--flip-back-opacity", clamp((eased - .50) / .18));
      section.style.setProperty("--flip-glaze-front", .16 * sinMid);
      section.style.setProperty("--flip-glaze-back", .18 * sinMid);
      // Swap faces while the card is edge-on: Safari can paint a turned-away face's
      // window controls through backface-visibility, mirrored on the wrong side.
      section.style.setProperty("--flip-front-face", eased > .5 ? 0 : 1);
      section.style.setProperty("--flip-back-face", eased < .5 ? 0 : 1);
      previousProgress = eased;
    }
    const pastMidpoint = reducedMotion.matches || eased >= .5;
    if (pastMidpoint !== showingBack) {
      for (const item of front) item.setAttribute("aria-hidden", String(pastMidpoint));
      for (const item of back) item.setAttribute("aria-hidden", String(!pastMidpoint));
      showingBack = pastMidpoint;
    }
    setPageTheme(root.dataset.intro === "complete" && eased >= .5);
  }

  // Where a window sits once its sticky stage pins, ignoring any morph transform on it.
  function pinnedRect(element, sticky) {
    const rect = element.getBoundingClientRect();
    const computed = getComputedStyle(element).transform;
    const matrix = new DOMMatrixReadOnly(computed === "none" ? undefined : computed);
    const scale = matrix.a || 1;
    return {
      x: rect.left + rect.width / 2 - matrix.e,
      y: rect.top + rect.height / 2 - matrix.f - sticky.getBoundingClientRect().top,
      width: rect.width / scale,
    };
  }

  function morphTo(from, to) {
    return `translate(${(to.x - from.x).toFixed(1)}px, ${(to.y - from.y).toFixed(1)}px) scale(${(to.width / from.width).toFixed(4)})`;
  }

  // Each window rests where the neighbouring beat's window is, so a beat change
  // reads as one window gliding and dissolving into the next.
  function placeMorphTargets() {
    if (!gitViewport || !revViewport || !gitSticky || !revSticky) return;
    const git = pinnedRect(gitViewport, gitSticky);
    const flip = pinnedRect(flipScene, flipSticky);
    const rev = pinnedRect(revViewport, revSticky);
    gitViewport.style.transform = phase === "author" ? "" : morphTo(git, flip);
    flipScene.style.transform = phase === "author" ? morphTo(flip, git)
      : phase === "reviewer" ? morphTo(flip, rev) : "";
    revViewport.style.transform = phase === "reviewer" ? "" : morphTo(rev, flip);
  }

  function clearBridge() {
    if (phase === undefined) return;
    phase = undefined;
    delete root.dataset.bridge;
    for (const target of morphTargets) target?.style.removeProperty("transform");
  }

  function update() {
    if (reducedMotion.matches) {
      clearBridge();
      renderFlip(section.getBoundingClientRect().top <= innerHeight * .55 ? 1 : 0);
    } else if (bridgeMedia.matches) {
      const offset = -stage.getBoundingClientRect().top / innerHeight * 100;
      const next = offset < BRIDGE.flip ? "author" : offset < BRIDGE.reviewer ? "flip" : "reviewer";
      if (next !== phase) {
        phase = next;
        root.dataset.bridge = next;
        placeMorphTargets();
      }
      // Hold each face for a moment around the turn so the entry and exit morphs can settle.
      renderFlip(easeInOut(clamp((offset - BRIDGE.turnStart) / (BRIDGE.turnEnd - BRIDGE.turnStart))));
    } else {
      clearBridge();
      const raw = clamp(-stage.getBoundingClientRect().top / runway());
      // Hold each face in place before and after the active rotation.
      renderFlip(easeInOut(clamp((raw - .12) / .72)));
    }
  }

  function scheduleUpdate() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  }

  function scrollToReviewer(behavior) {
    // In the bridge, settle on the held flip side; otherwise past the scrubbed rotation.
    const top = reducedMotion.matches
      ? scrollY + section.getBoundingClientRect().top - (header?.getBoundingClientRect().bottom ?? 80) - 12
      : bridgeMedia.matches
        ? scrollY + stage.getBoundingClientRect().top + innerHeight * (BRIDGE.turnEnd + BRIDGE.reviewer) / 200
        : scrollY + stage.getBoundingClientRect().top + runway() * .90;
    scrollTo({top, behavior});
    scheduleUpdate();
  }

  function scrollToReviewerWorkspace(behavior) {
    scrollTo({top: reviewerWorkspaceScrollTop(), behavior});
    scheduleUpdate();
  }

  function settleReviewerAnchor() {
    if (root.dataset.intro !== "complete") return;
    if (location.hash === "#reviewer") scrollToReviewer("instant");
    else if (location.hash === "#reviewer-workspace") scrollToReviewerWorkspace("instant");
  }

  document.addEventListener("click", event => {
    const trigger = event.target.closest('[data-role-jump="reviewer"]');
    if (!trigger || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(history.state, "", "#reviewer-workspace");
    scrollToReviewerWorkspace(reducedMotion.matches ? "instant" : "smooth");
  });

  document.addEventListener("click", event => {
    const trigger = event.target.closest('[data-role-jump="author"]');
    if (!trigger || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById("chapter-workspace");
    if (!target) return;
    event.preventDefault();
    history.replaceState(history.state, "", "#chapter-workspace");
    const offset = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)").matches
      ? 0
      : parseFloat(getComputedStyle(target).scrollMarginTop);
    const top = scrollY + target.getBoundingClientRect().top - offset;
    scrollTo({top, behavior: reducedMotion.matches ? "instant" : "smooth"});
  });

  addEventListener("scroll", scheduleUpdate, {passive:true});
  addEventListener("resize", () => {
    if (phase !== undefined) placeMorphTargets();
    scheduleUpdate();
  });
  addEventListener("pageshow", scheduleUpdate);
  reducedMotion.addEventListener("change", scheduleUpdate);
  bridgeMedia.addEventListener("change", scheduleUpdate);
  new MutationObserver(scheduleUpdate).observe(root, {attributes:true, attributeFilter:["data-intro"]});
  addEventListener("hashchange", () => {
    if ((location.hash === "#reviewer" || location.hash === "#reviewer-workspace") && !Number.isFinite(history.state?.catalexMainScroll)) {
      requestAnimationFrame(settleReviewerAnchor);
    }
  });
  if ((location.hash === "#reviewer" || location.hash === "#reviewer-workspace") && !restoringMainScroll) {
    const loaded = document.readyState === "complete" ? Promise.resolve()
      : new Promise(resolve => addEventListener("load", resolve, {once:true}));
    // Let native fragment navigation and font layout finish before placing the sticky window.
    Promise.all([loaded, entranceReady, document.fonts.ready]).then(() => requestAnimationFrame(settleReviewerAnchor));
  }
  update();
}

function setupWelcomeReturnGesture() {
  const root = document.documentElement;
  const header = document.querySelector(".site-header");
  const hint = document.createElement("button");
  hint.type = "button";
  hint.className = "terminal-scroll main-return-scroll";
  hint.innerHTML = 'Keep scrolling to return<span aria-hidden="true"></span>';
  hint.hidden = true;
  document.body.append(hint);
  let amount = 0;
  let resetTimer;
  let shown = false;
  let readyAt = 0;
  let fade;
  const compact = matchMedia("(max-width: 760px)");

  function reset(immediate = false) {
    amount = 0;
    clearTimeout(resetTimer);
    if (immediate || reducedMotion.matches) {
      shown = false;
      fade?.cancel();
      hint.hidden = true;
      hint.style.setProperty("--scroll-progress", "0");
      return;
    }
    if (!shown) return;
    shown = false;
    const opacity = getComputedStyle(hint).opacity;
    fade?.cancel();
    fade = hint.animate([{opacity}, {opacity:0}], {duration:180, easing:"ease-out", fill:"both"});
    fade.finished.then(() => {
      if (!shown) hint.hidden = true;
    }).catch(() => {});
  }

  function returnHome(focus = false) {
    reset(true);
    showWelcome({focus});
  }

  function isNestedScroll(target) {
    for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
      if (el.matches('dialog, input, textarea, select, [contenteditable="true"]')) return true;
      if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
    }
    return false;
  }

  addEventListener("wheel", event => {
    const now = performance.now();
    if (root.dataset.intro !== "complete" || scrollY > 2 || event.ctrlKey || event.metaKey ||
        document.querySelector("dialog[open]") || isNestedScroll(event.target)) {
      reset();
      return;
    }
    // Trackpads can begin with sideways/zero samples and interleave them with
    // vertical input. Ignore those samples without cancelling the prompt.
    if (event.deltaY === 0 || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    if (event.deltaY > 0) {
      // Subpixel direction jitter should not erase an upward gesture.
      if (event.deltaY * unit <= 2) return;
      reset();
      return;
    }
    if (compact.matches) {
      event.preventDefault();
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => reset(true), 300);
      amount += -event.deltaY * unit;
      if (amount >= 56) returnHome();
      return;
    }
    // Browser wheel events do not distinguish fingers from momentum. Do not
    // require an idle gap: a trackpad can keep streaming through the next swipe.
    // The reveal stage and subsequent distance threshold provide the boundary.
    event.preventDefault();
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => reset(), 3000);
    if (!shown) {
      const opacity = hint.hidden ? 0 : getComputedStyle(hint).opacity;
      fade?.cancel();
      shown = true;
      hint.style.setProperty("--return-top", `${header.getBoundingClientRect().bottom + 8}px`);
      hint.style.setProperty("--scroll-progress", "0");
      hint.hidden = false;
      const duration = reducedMotion.matches ? 0 : 180;
      readyAt = now + 180;
      fade = hint.animate([{opacity}, {opacity:1}], {duration, easing:"ease-out", fill:"both"});
      // Stage one only reveals the prompt. Count subsequent input once visible.
      return;
    }
    if (now < readyAt) return;
    amount += Math.min(80, -event.deltaY * unit);
    hint.style.setProperty("--scroll-progress", Math.min(1, amount / 260));
    if (amount >= 260) returnHome();
  }, {passive:false});
  // A deliberate downward swipe at Main's top returns directly on phones.
  let touchStart = null;
  let touchEnd = null;
  addEventListener("touchstart", event => {
    touchStart = touchEnd = null;
    if (!compact.matches || root.dataset.intro !== "complete" || scrollY > 2 || event.touches.length !== 1 ||
        document.querySelector("dialog[open], .mobile-navigation[open]") || isNestedScroll(event.target) ||
        event.target.closest("a,button,input,textarea,summary,details,.site-header")) return;
    const touch = event.touches[0];
    touchStart = touchEnd = {x:touch.clientX,y:touch.clientY};
  }, {passive:true});
  addEventListener("touchmove", event => {
    if (!touchStart) return;
    if (event.touches.length !== 1 || scrollY > 2) { touchStart = touchEnd = null; return; }
    const touch = event.touches[0];
    touchEnd = {x:touch.clientX,y:touch.clientY};
    if (touchEnd.y-touchStart.y > 12 && touchEnd.y-touchStart.y > Math.abs(touchEnd.x-touchStart.x)*1.3 && event.cancelable) event.preventDefault();
  }, {passive:false});
  addEventListener("touchend", () => {
    if (touchStart && touchEnd && compact.matches) {
      const distance = touchEnd.y-touchStart.y;
      if (distance >= 56 && distance > Math.abs(touchEnd.x-touchStart.x)*1.3) returnHome();
    }
    touchStart = touchEnd = null;
  }, {passive:true});
  addEventListener("touchcancel", () => { touchStart = touchEnd = null; }, {passive:true});
  hint.addEventListener("click", event => returnHome(event.detail === 0));
  addEventListener("scroll", () => { if (scrollY > 2) reset(); }, {passive:true});
  addEventListener("resize", () => reset(true));
  addEventListener("pagehide", () => reset(true));
  new MutationObserver(() => reset(true)).observe(root, {attributes:true, attributeFilter:["data-intro"]});
}

function setupSandboxStage() {
  const stage = document.querySelector(".sandbox-stage");
  const sticky = stage?.querySelector(".sandbox-sticky");
  const steps = stage?.querySelector(".sandbox-steps");
  if (!stage || !sticky || !steps) return;
  const buttons = [...steps.querySelectorAll("button")];
  const worktreeImg = stage.querySelector(".sbx-layer-worktree");
  const reviewImg = stage.querySelector(".sbx-layer-review");
  const acceptedImg = stage.querySelector(".sbx-layer-accepted");
  const scrollStage = matchMedia("(width > 960px) and (prefers-reduced-motion: no-preference)");
  const stops = [0, .50, 1];
  let frame = 0;

  const clamp01 = value => Math.max(0, Math.min(1, value));

  function setBeat(beat) {
    const state = String(beat);
    if (stage.dataset.sandboxBeat === state) return;
    stage.dataset.sandboxBeat = state;
    steps.style.setProperty("--sbx-thumb", state);
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === beat)));
    worktreeImg?.setAttribute("aria-hidden", String(beat !== 0));
    reviewImg?.setAttribute("aria-hidden", String(beat !== 1));
    acceptedImg?.setAttribute("aria-hidden", String(beat !== 2));
  }

  function scrollRange() {
    const start = scrollY + stage.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
    const distance = Math.max(1, stage.offsetHeight - sticky.offsetHeight);
    return {start, distance};
  }

  function update() {
    frame = 0;
    if (!scrollStage.matches) return;
    const {start, distance} = scrollRange();
    const progress = clamp01((scrollY - start) / distance);
    setBeat(progress < .34 ? 0 : progress < .67 ? 1 : 2);
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  buttons.forEach((button, beat) => button.addEventListener("click", () => {
    if (!scrollStage.matches) {
      setBeat(beat);
      return;
    }
    const {start, distance} = scrollRange();
    scrollTo({top: start + distance * stops[beat], behavior: "smooth"});
  }));

  setBeat(reducedMotion.matches ? 2 : 0);
  steps.hidden = false;
  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  scrollStage.addEventListener("change", () => {
    if (reducedMotion.matches) setBeat(2);
    scheduleUpdate();
  });
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}

function setupStoryNav() {
  const chapters = [...document.querySelectorAll("#author-story .story-chapter")];
  let activeLink;
  let frame = 0;

  function update() {
    frame = 0;
    const marker = innerHeight * .35;
    const chapter = chapters.findLast(item => item.getBoundingClientRect().top <= marker) ?? chapters[0];
    const link = document.querySelector(`#author-story .story-nav a[href="#${chapter.id}"]`);
    if (!link || link === activeLink) return;
    activeLink?.removeAttribute("aria-current");
    link.setAttribute("aria-current", "location");
    activeLink = link;
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  document.addEventListener("click", event => {
    const link = event.target.closest('.story-nav a, .glance-card[href^="#chapter-"], .glance-card[href="#your-agent"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const chapter = document.getElementById(link.hash.slice(1));
    if (!chapter) return;
    event.preventDefault();
    history.replaceState(history.state, "", link.hash);
    if (event.detail === 0) chapter.focus({preventScroll: true});
    // Use the chapter margin without adding the root scroll padding.
    const top = chapter.id === "reviewer-workspace"
      ? reviewerWorkspaceScrollTop()
      : (() => {
          const offset = chapter.matches(".workspace-stage, .context-stage, .comments-stage, .sandbox-stage, .git-stage, .rev-stage") && matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)").matches
            ? 0
            : parseFloat(getComputedStyle(chapter).scrollMarginTop);
          return scrollY + chapter.getBoundingClientRect().top - offset;
        })();
    scrollTo({top, behavior: reducedMotion.matches ? "instant" : "smooth"});
  });

  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}

function setupReviewerNav() {
  const chapters = [...document.querySelectorAll("#reviewer-story .reviewer-chapter")];
  if (!chapters.length) return;
  let activeLink;
  let frame = 0;

  function update() {
    frame = 0;
    const marker = innerHeight * .35;
    const chapter = chapters.findLast(item => item.getBoundingClientRect().top <= marker) ?? chapters[0];
    const link = document.querySelector(`#reviewer-story .reviewer-nav a[href="#${chapter.id}"]`);
    if (!link || link === activeLink) return;
    activeLink?.removeAttribute("aria-current");
    link.setAttribute("aria-current", "location");
    activeLink = link;
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}
setupReviewerNav();

function setupWorkspaceStage() {
  const stage = document.querySelector(".workspace-stage");
  if (!stage) return;

  const sticky = stage.querySelector(".workspace-sticky");
  const copies = stage.querySelectorAll(".workspace-beat-copy");
  const split = stage.querySelector(".win-split");
  const expanded = stage.querySelector(".win-expanded");
  const popout = stage.querySelector(".workspace-popout-win");
  const cueExpand = stage.querySelector(".ws-tap-expand");
  const cuePopout = stage.querySelector(".ws-tap-popout");
  const steps = stage.querySelector(".workspace-steps");
  const buttons = steps.querySelectorAll("button");
  const scrollStage = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)");
  const stops = [0, .50, 1];
  let frame = 0;
  let cueAnim = null;

  const clamp01 = value => Math.max(0, Math.min(1, value));

  function pulseCue(el) {
    if (!el || reducedMotion.matches) return;
    cueAnim?.cancel();
    cueAnim = el.animate(
      [
        {opacity: 0, transform: "translate(-50%, -50%) scale(.82)"},
        {opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: .22},
        {opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: .68},
        {opacity: 0, transform: "translate(-50%, -50%) scale(.96)"},
      ],
      {duration: 820, easing: "ease-out", fill: "none"},
    );
  }

  function setBeat(beat) {
    const state = String(beat);
    const prev = stage.dataset.workspaceBeat;
    if (prev === state) return;
    stage.dataset.workspaceBeat = state;
    steps.style.setProperty("--ws-thumb", state);
    copies.forEach(copy => {
      const active = copy.dataset.beat === state;
      copy.dataset.active = active;
      copy.setAttribute("aria-hidden", String(!active));
    });
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === beat)));
    split.setAttribute("aria-hidden", String(beat === 1));
    expanded.setAttribute("aria-hidden", String(beat !== 1));
    popout.setAttribute("aria-hidden", String(beat !== 2));
    if (prev === "0" && state === "1") pulseCue(cueExpand);
    else if (prev === "1" && state === "2") pulseCue(cuePopout);
    else cueAnim?.cancel();
  }

  function scrollRange() {
    const start = scrollY + stage.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
    const distance = Math.max(1, stage.offsetHeight - sticky.offsetHeight);
    return {start, distance};
  }

  function update() {
    frame = 0;
    if (!scrollStage.matches) return;
    const {start, distance} = scrollRange();
    const progress = clamp01((scrollY - start) / distance);
    setBeat(progress < .34 ? 0 : progress < .67 ? 1 : 2);
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  buttons.forEach((button, beat) => button.addEventListener("click", () => {
    if (!scrollStage.matches) {
      setBeat(beat);
      return;
    }
    const {start, distance} = scrollRange();
    scrollTo({top: start + distance * stops[beat], behavior: "smooth"});
  }));

  setBeat(0);
  steps.hidden = false;
  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  scrollStage.addEventListener("change", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}

function setupContextStage() {
  const stage = document.querySelector(".context-stage");
  const sticky = stage?.querySelector(".context-sticky");
  const steps = stage?.querySelector(".context-steps");
  if (!stage || !sticky || !steps) return;
  const copies = [...stage.querySelectorAll(".context-beat-copy")];
  const buttons = [...steps.querySelectorAll("button")];
  const duetImg = stage.querySelector(".ctx-layer-duet");
  const selectImg = stage.querySelector(".ctx-layer-select");
  const toolsImg = stage.querySelector(".ctx-layer-tools");
  const scrollStage = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)");
  const stops = [0, .50, 1];
  let frame = 0;

  const clamp01 = value => Math.max(0, Math.min(1, value));

  function setBeat(beat) {
    const state = String(beat);
    if (stage.dataset.contextBeat === state) return;
    stage.dataset.contextBeat = state;
    steps.style.setProperty("--ctx-thumb", state);
    copies.forEach(copy => {
      const active = copy.dataset.beat === state;
      copy.dataset.active = active;
      copy.setAttribute("aria-hidden", String(!active));
    });
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === beat)));
    duetImg?.setAttribute("aria-hidden", String(beat !== 0));
    selectImg?.setAttribute("aria-hidden", String(beat !== 1));
    toolsImg?.setAttribute("aria-hidden", String(beat !== 2));
  }

  function scrollRange() {
    const start = scrollY + stage.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
    const distance = Math.max(1, stage.offsetHeight - sticky.offsetHeight);
    return {start, distance};
  }

  function update() {
    frame = 0;
    if (!scrollStage.matches) return;
    const {start, distance} = scrollRange();
    const progress = clamp01((scrollY - start) / distance);
    setBeat(progress < .34 ? 0 : progress < .67 ? 1 : 2);
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  buttons.forEach((button, beat) => button.addEventListener("click", () => {
    if (!scrollStage.matches) {
      setBeat(beat);
      return;
    }
    const {start, distance} = scrollRange();
    scrollTo({top: start + distance * stops[beat], behavior: "smooth"});
  }));

  setBeat(0);
  steps.hidden = false;
  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  scrollStage.addEventListener("change", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}
setupContextStage();

function setupCommentsStage() {
  const stage = document.querySelector(".comments-stage");
  const sticky = stage?.querySelector(".comments-sticky");
  const steps = stage?.querySelector(".comments-steps");
  if (!stage || !sticky || !steps) return;
  const copies = [...stage.querySelectorAll(".comments-beat-copy")];
  const buttons = [...steps.querySelectorAll("button")];
  const highlightImg = stage.querySelector(".cmt-layer-highlight");
  const userImg = stage.querySelector(".cmt-layer-user");
  const agentImg = stage.querySelector(".cmt-layer-agent");
  const scrollStage = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)");
  const stops = [0, .50, 1];
  let frame = 0;

  const clamp01 = value => Math.max(0, Math.min(1, value));

  function setBeat(beat) {
    const state = String(beat);
    if (stage.dataset.commentsBeat === state) return;
    stage.dataset.commentsBeat = state;
    steps.style.setProperty("--cmt-thumb", state);
    copies.forEach(copy => {
      const active = copy.dataset.beat === state;
      copy.dataset.active = active;
      copy.setAttribute("aria-hidden", String(!active));
    });
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === beat)));
    highlightImg?.setAttribute("aria-hidden", String(beat !== 0));
    userImg?.setAttribute("aria-hidden", String(beat !== 1));
    agentImg?.setAttribute("aria-hidden", String(beat !== 2));
  }

  function scrollRange() {
    const start = scrollY + stage.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
    const distance = Math.max(1, stage.offsetHeight - sticky.offsetHeight);
    return {start, distance};
  }

  function update() {
    frame = 0;
    if (!scrollStage.matches) return;
    const {start, distance} = scrollRange();
    const progress = clamp01((scrollY - start) / distance);
    setBeat(progress < .34 ? 0 : progress < .67 ? 1 : 2);
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  buttons.forEach((button, beat) => button.addEventListener("click", () => {
    if (!scrollStage.matches) {
      setBeat(beat);
      return;
    }
    const {start, distance} = scrollRange();
    scrollTo({top: start + distance * stops[beat], behavior: "smooth"});
  }));

  setBeat(0);
  steps.hidden = false;
  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  scrollStage.addEventListener("change", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}
setupCommentsStage();

function setupGitStage() {
  const stage = document.querySelector(".git-stage");
  const sticky = stage?.querySelector(".git-sticky");
  const steps = stage?.querySelector(".git-steps");
  if (!stage || !sticky || !steps) return;
  const copies = [...stage.querySelectorAll(".git-beat-copy")];
  const buttons = [...steps.querySelectorAll("button")];
  const collageLayer = stage.querySelector(".git-collage-layer");
  const mergeLayer = stage.querySelector(".git-layer-merge");
  const rewindLayer = stage.querySelector(".git-layer-rewind");
  const scrollStage = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)");
  const stops = [0, .50, 1];
  let frame = 0;

  const clamp01 = value => Math.max(0, Math.min(1, value));

  function setBeat(beat) {
    const state = String(beat);
    if (stage.dataset.gitBeat === state) return;
    stage.dataset.gitBeat = state;
    steps.style.setProperty("--git-thumb", state);
    copies.forEach(copy => {
      const active = copy.dataset.beat === state;
      copy.dataset.active = active;
      copy.setAttribute("aria-hidden", String(!active));
    });
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === beat)));
    collageLayer?.setAttribute("aria-hidden", String(beat !== 0));
    mergeLayer?.setAttribute("aria-hidden", String(beat !== 1));
    rewindLayer?.setAttribute("aria-hidden", String(beat !== 2));
  }

  function scrollRange() {
    const start = scrollY + stage.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
    const distance = Math.max(1, stage.offsetHeight - sticky.offsetHeight);
    return {start, distance};
  }

  function update() {
    frame = 0;
    if (!scrollStage.matches) return;
    const {start, distance} = scrollRange();
    const progress = clamp01((scrollY - start) / distance);
    if (bridgeMedia.matches) {
      // 320svh stage: Git GUI and 3-way merge take 57svh each; Rewind holds until the bridge to the flip.
      setBeat(progress < .26 ? 0 : progress < .52 ? 1 : 2);
    } else {
      setBeat(progress < .34 ? 0 : progress < .67 ? 1 : 2);
    }
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  buttons.forEach((button, beat) => button.addEventListener("click", () => {
    if (!scrollStage.matches) {
      setBeat(beat);
      return;
    }
    const {start, distance} = scrollRange();
    const activeStops = bridgeMedia.matches ? [0, .39, .68] : stops;
    scrollTo({top: start + distance * activeStops[beat], behavior: "smooth"});
  }));

  setBeat(0);
  steps.hidden = false;
  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  scrollStage.addEventListener("change", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}
setupGitStage();

function setupReviewerStages() {
  const stages = [...document.querySelectorAll(".rev-stage")];
  if (!stages.length) return;
  const scrollStage = matchMedia("(width > 760px) and (prefers-reduced-motion: no-preference)");
  const clamp01 = value => Math.max(0, Math.min(1, value));

  for (const stage of stages) {
    const sticky = stage.querySelector(".rev-sticky");
    const steps = stage.querySelector(".rev-steps");
    if (!sticky || !steps) continue;
    const copies = [...stage.querySelectorAll(".rev-beat-copy")];
    const buttons = [...steps.querySelectorAll("button")];
    const layers = [...stage.querySelectorAll(".rev-layer")];
    const count = buttons.length;
    const stops = count === 2 ? [0, 1] : [0, .50, 1];
    let frame = 0;

    steps.style.setProperty("--rev-count", String(count));

    function setBeat(beat) {
      const state = String(beat);
      if (stage.dataset.revBeat === state) return;
      stage.dataset.revBeat = state;
      steps.style.setProperty("--rev-thumb", state);
      copies.forEach(copy => {
        const active = copy.dataset.beat === state;
        copy.dataset.active = active;
        copy.setAttribute("aria-hidden", String(!active));
      });
      buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === beat)));
      layers.forEach((layer, index) => layer.setAttribute("aria-hidden", String(index !== beat)));
    }

    function scrollRange() {
      const start = scrollY + stage.getBoundingClientRect().top - parseFloat(getComputedStyle(sticky).top);
      const distance = Math.max(1, stage.offsetHeight - sticky.offsetHeight);
      return {start, distance};
    }

    const isFirstReviewer = stage.id === "reviewer-workspace";

    function update() {
      frame = 0;
      if (!scrollStage.matches) return;
      const {start, distance} = scrollRange();
      const progress = clamp01((scrollY - start) / distance);
      const beat = count === 2
        // Bridged Workspace pins under the flip, so Artisan starts .21 in and Duet takes over at .58.
        ? (progress < (isFirstReviewer && bridgeMedia.matches ? .58 : .5) ? 0 : 1)
        : (progress < .34 ? 0 : progress < .67 ? 1 : 2);
      setBeat(beat);
    }

    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    buttons.forEach((button, beat) => button.addEventListener("click", () => {
      if (!scrollStage.matches) {
        setBeat(beat);
        return;
      }
      const {start, distance} = scrollRange();
      const activeStops = isFirstReviewer && bridgeMedia.matches ? [.37, .79] : stops;
      scrollTo({top: start + distance * activeStops[beat], behavior: "smooth"});
    }));

    setBeat(0);
    steps.hidden = false;
    addEventListener("scroll", scheduleUpdate, {passive: true});
    addEventListener("resize", scheduleUpdate);
    addEventListener("pageshow", scheduleUpdate);
    scrollStage.addEventListener("change", scheduleUpdate);
    Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
    update();
  }
}
setupReviewerStages();

function setupStoryScrollChoreography() {
  const stages = [...document.querySelectorAll("[data-scroll-glide]")];
  if (!stages.length) return;
  let frame = 0;

  function update() {
    frame = 0;
    if (reducedMotion.matches) {
      for (const stage of stages) stage.style.setProperty("--glide", "1");
      return;
    }
    const viewport = innerHeight;
    const enterY = viewport * 1.02;
    const settleY = viewport * .46;
    const span = Math.max(1, enterY - settleY);
    for (const stage of stages) {
      const rect = stage.getBoundingClientRect();
      const center = rect.top + Math.min(rect.height * .4, viewport * .28);
      const raw = Math.max(0, Math.min(1, (enterY - center) / span));
      const eased = 1 - Math.pow(1 - raw, 3);
      stage.style.setProperty("--glide", eased.toFixed(4));
    }
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  addEventListener("scroll", scheduleUpdate, {passive: true});
  addEventListener("resize", scheduleUpdate);
  addEventListener("pageshow", scheduleUpdate);
  reducedMotion.addEventListener("change", scheduleUpdate);
  Promise.all([entranceReady, document.fonts.ready]).then(scheduleUpdate);
  update();
}
setupStoryScrollChoreography();

// Reveal the landing page in small groups, without changing its layout.
function setupScrollReveals() {
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;
  const groups = [
    ["#highlights .glance-card", 0],
    [".story-chapter .story-copy:not(.workspace-copy-stack):not(.context-copy-stack):not(.comments-copy-stack):not(.git-copy-stack):not(.rev-copy-stack)", 0],
    ["#research-title", 0],
    [".research-intro", 50],
    [".research-principles li", 0],
  ];
  const targets = new Map();
  const animations = new Map();
  function reveal(element, animate = true) {
    if (element.dataset.reveal !== "pending") return;
    element.dataset.reveal = "visible";
    if (!animate) return;
    const animation = element.animate([
      {opacity: 0, transform: "translateY(16px)"},
      {opacity: 1, transform: "translateY(0)"},
    ], {duration: 560, delay: targets.get(element), easing: "cubic-bezier(.22, 1, .36, 1)", fill: "backwards"});
    animations.set(element, animation);
    const cleanup = () => {
      if (animations.get(element) === animation) animations.delete(element);
    };
    animation.finished.then(cleanup, cleanup);
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const element = entry.target;
      if (entry.isIntersecting) {
        reveal(element);
      } else if (!element.contains(document.activeElement)) {
        // Reset only outside the viewport so visible content never disappears.
        animations.get(element)?.cancel();
        animations.delete(element);
        element.dataset.reveal = "pending";
      }
    }
  }, {threshold: 0});
  for (const [selector, delay] of groups) {
    document.querySelectorAll(selector).forEach((element, index) => {
      const rect = element.getBoundingClientRect();
      const visible = rect.top < innerHeight && rect.bottom > 0;
      element.dataset.reveal = visible ? "visible" : "pending";
      targets.set(element, selector === ".research-principles li" && innerWidth > 820 ? index % 2 * 60 : delay);
      observer.observe(element);
    });
  }
  document.addEventListener("focusin", event => {
    for (const element of targets.keys()) if (element.contains(event.target)) reveal(element, false);
  });
  reducedMotion.addEventListener("change", event => {
    if (!event.matches) return;
    observer.disconnect();
    for (const element of targets.keys()) reveal(element, false);
    for (const animation of animations.values()) animation.cancel();
  });
}
setupScrollReveals();

// Keep the poster visible until playback starts.
function setupDemoVideo(video) {
  if (!video) return;
  const frame = video.closest(".hero-window");
  const connection = navigator.connection;
  let inView = false;
  let loaded = false;
  let failed = false;
  let loadTimer;
  const blockedReason = () => reducedMotion.matches ? "reduced-motion" : connection?.saveData ? "save-data" : !inView ? "offscreen" : document.hidden ? "hidden-tab" : document.documentElement.dataset.intro !== "complete" ? "welcome" : null;
  const eligible = () => !failed && !blockedReason();
  function fallback(reason = "load-error", detail = "") {
    frame.dataset.demoState = reason;
    if (detail) frame.dataset.demoError = detail;
    failed = true;
    clearTimeout(loadTimer);
    video.pause();
    frame.classList.remove("is-playing");
    video.removeAttribute("src");
    video.load();
  }
  function update() {
    if (!eligible()) {
      if (!failed) frame.dataset.demoState = blockedReason();
      video.pause();
      if (reducedMotion.matches || connection?.saveData) frame.classList.remove("is-playing");
      return;
    }
    if (!loaded) {
      loaded = true;
      video.muted = true;
      frame.dataset.demoState = "loading";
      video.preload = "auto";
      video.src = video.dataset.src;
      // Slow or unavailable video leaves a still, without a loading interface.
      loadTimer = setTimeout(() => fallback("load-timeout"), 5000);
    }
    video.play().catch(error => { if (error.name !== "AbortError") fallback(video.error || error.name === "NotSupportedError" ? "load-error" : "play-blocked", `${error.name}: ${error.message}`); });
  }
  video.addEventListener("playing", () => {
    if (!eligible()) { video.pause(); return; }
    clearTimeout(loadTimer);
    frame.dataset.demoState = "playing";
    frame.classList.add("is-playing");
  });
  video.addEventListener("loadeddata", () => { clearTimeout(loadTimer); update(); });
  video.addEventListener("error", () => { if (!failed) fallback("load-error", `${video.error?.code}: ${video.error?.message}`); });
  const threshold = .15;
  new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting && entries[0].intersectionRatio >= threshold;
    update();
  }, {threshold}).observe(video);
  new MutationObserver(update).observe(document.documentElement, {attributes: true, attributeFilter: ["data-intro"]});
  document.addEventListener("visibilitychange", update);
  reducedMotion.addEventListener("change", update);
  connection?.addEventListener?.("change", update);
  update();
}
