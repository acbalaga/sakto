import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

// Fred's base and Sakto gates, run in Chromium and WebKit. Each test writes its numbers to
// test-results/gate/ so GATE.md can cite them; the assertions are the pass lines.

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
const OUT = "test-results/gate";
mkdirSync(OUT, { recursive: true });
const save = (name: string, data: unknown) => {
  const text = JSON.stringify(data, null, 2);
  writeFileSync(`${OUT}/${name}.json`, text);
  // Artifacts can be hard to reach, so every result also lands in the job log.
  console.log(`GATE ${name}\n${text}`);
};

type Peek = { mode: string; remaining: number; score: number; stack: number; frameMs: number; scale: number; drawsIn: string };
const peek = (page: Page) => page.evaluate(() => (window as unknown as { __sakto: () => Peek }).__sakto());
const endRun = (page: Page) => page.evaluate(() => (window as unknown as { __saktoEndRun: () => void }).__saktoEndRun());

/** Console errors and warnings, and uncaught exceptions, from the moment the page starts. */
function listen(page: Page): string[] {
  const logs: string[] = [];
  page.on("pageerror", (e) => logs.push(`uncaught: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") logs.push(`${m.type()}: ${m.text()}`);
  });
  return logs;
}

/** Every visible control on screen, with its box. */
async function controls(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [role=button], [tabindex]")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          name: el.id || el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName,
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      }),
  );
}

async function screenCheck(page: Page, label: string, height: number) {
  const box = await controls(page);
  const scroll = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  return {
    screen: label,
    horizontalScroll: scroll.scrollWidth > scroll.clientWidth,
    controls: box.map((c) => ({
      ...c,
      bigEnough: c.width >= 44 && c.height >= 44,
      inThumbZone: c.top >= Math.floor(0.4 * height),
    })),
  };
}

for (const size of SIZES) {
  test(`${size.width}x${size.height}: renders, no sideways scroll, 44 px targets, every control in the bottom 60%`, async ({ page, browserName }) => {
    test.setTimeout(150_000);
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sakto" })).toBeVisible();
    await expect(page.locator("#nogl")).toBeHidden();
    await page.waitForTimeout(500);
    const tag = `${browserName}-${size.width}x${size.height}`;
    const shot = (name: string) => page.screenshot({ path: `${OUT}/${tag}-${name}.png`, timeout: 40_000 });
    await shot("menu");
    const menu = await screenCheck(page, "menu", size.height);

    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator("#hud")).toBeVisible();
    await page.waitForTimeout(800);
    await shot("play");
    const play = await screenCheck(page, "play", size.height);

    await endRun(page);
    await expect(page.locator("#result")).toBeVisible();
    await shot("result");
    const result = await screenCheck(page, "result", size.height);
    const r = { size, screens: [menu, play, result] };
    save(`${tag}-layout`, r);
    for (const s of r.screens) {
      expect(s.horizontalScroll, `${tag} ${s.screen}`).toBe(false);
      for (const c of s.controls) {
        expect(c.bigEnough, `${tag} ${s.screen} ${c.name} ${c.width}x${c.height}`).toBe(true);
        expect(c.inThumbZone, `${tag} ${s.screen} ${c.name} top ${c.top}`).toBe(true);
      }
    }
  });
}

test("first play in one tap, then a full 60 s run with no console errors or warnings", async ({ page, browserName }) => {
  test.setTimeout(240_000);
  const logs = listen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sakto" })).toBeVisible();
  const loaded = Date.now();
  await page.getByRole("button", { name: "Start" }).click(); // the one tap
  await expect.poll(async () => (await peek(page)).mode).toBe("playing");
  const firstTapToPlayMs = Date.now() - loaded;

  const started = Date.now();
  let taps = 0;
  while (!(await page.locator("#result").isVisible()) && Date.now() - started < 150_000) {
    await page.mouse.click(200, 520);
    taps++;
    await page.waitForTimeout(400);
  }
  await expect(page.locator("#result")).toBeVisible({ timeout: 1_000 });
  await expect(page.locator("#share-preview")).toContainText("Sakto #");
  await page.screenshot({ path: `${OUT}/${browserName}-full-run-result.png` });
  save(`${browserName}-console`, { tapsToStart: 1, firstTapToPlayMs, drawsIn: (await peek(page)).drawsIn, taps, wallSeconds: Math.round((Date.now() - started) / 1000), logs });
  expect(logs).toEqual([]);
});

test("game over and restart 10 times with no leftover state", async ({ page, browserName }) => {
  test.setTimeout(180_000);
  const logs = listen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const loops = [];
  for (let i = 0; i < 10; i++) {
    await page.getByRole("button", { name: i === 0 ? "Start" : "Play again" }).click();
    await expect.poll(async () => (await peek(page)).mode).toBe("playing");
    const fresh = await page.evaluate(() => ({
      score: document.getElementById("score")!.textContent,
      streak: document.getElementById("streak")!.textContent,
      pips: [...document.getElementById("pips")!.children].map((p) => p.className).join(","),
      resultHidden: document.getElementById("result")!.hidden,
      popups: document.getElementById("popups")!.children.length,
    }));
    const p = await peek(page);
    for (let t = 0; t < 3; t++) {
      await page.mouse.click(200, 520);
      await page.waitForTimeout(450);
    }
    await endRun(page);
    await expect(page.locator("#result")).toBeVisible();
    const shown = Number(await page.locator("#result-score").textContent());
    const after = await peek(page);
    loops.push({ loop: i + 1, startScore: p.score, startStack: p.stack, startRemaining: Number(p.remaining.toFixed(2)), ...fresh, endScore: after.score, shown, shareLabel: await page.locator("#share").textContent() });
  }
  save(`${browserName}-restarts`, { loops, logs });
  for (const l of loops) {
    expect(l.startScore).toBe(0);
    expect(l.startStack).toBe(0);
    expect(l.startRemaining).toBeGreaterThan(59);
    expect(l.score).toBe("0");
    expect(l.streak).toBe("");
    expect(l.pips).toBe(",,,,");
    expect(l.resultHidden).toBe(true);
    expect(l.popups).toBeLessThanOrEqual(1); // only the "Go" cue
    expect(l.shown).toBe(l.endScore);
    expect(l.shareLabel).toBe("Share");
  }
  expect(logs).toEqual([]);
});

test("share text and link preview carry the Sakto name and image", async ({ page, context, browserName, request }) => {
  await page.goto("/");
  const meta = await page.evaluate(() => {
    const get = (sel: string) => document.querySelector(sel)?.getAttribute("content") ?? null;
    return {
      title: document.title,
      ogTitle: get('meta[property="og:title"]'),
      ogImage: get('meta[property="og:image"]'),
      ogUrl: get('meta[property="og:url"]'),
      twitterCard: get('meta[name="twitter:card"]'),
    };
  });
  const og = await request.get("/og.png");
  const png = await og.body();
  const ogSize = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
  let shared: string | null = null;
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Start" }).click();
    await endRun(page);
    await expect(page.locator("#result")).toBeVisible();
    await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.locator("#share")).toHaveText("Copied");
    shared = await page.evaluate(() => navigator.clipboard.readText());
  }
  // Home-screen icons: the apple-touch-icon and every manifest icon load at the size they claim.
  const pngSize = (b: Buffer) => `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
  const touchHref = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  const manifest = (await (await request.get("/manifest.webmanifest")).json()) as { icons: { src: string; sizes: string; purpose?: string }[] };
  const icons = [{ src: touchHref ?? "", sizes: "180x180", purpose: "apple-touch-icon" }, ...manifest.icons.filter((i) => i.src.endsWith(".png"))];
  const iconCheck = [];
  for (const i of icons) {
    const r = await request.get(i.src);
    iconCheck.push({ ...i, status: r.status(), actual: r.status() === 200 ? pngSize(await r.body()) : null });
  }
  save(`${browserName}-share`, { meta, ogStatus: og.status(), ogType: og.headers()["content-type"], ogSize, shared, icons: iconCheck });
  expect(iconCheck.some((i) => i.purpose === "maskable")).toBe(true);
  for (const i of iconCheck) expect(i.actual, i.src).toBe(i.sizes);
  expect(meta.title).toBe("Sakto");
  expect(meta.ogTitle).toBe("Sakto");
  expect(meta.ogImage).toBe("https://sakto.acbalaga.dev/og.png");
  expect(meta.ogUrl).toBe("https://sakto.acbalaga.dev/");
  expect(meta.twitterCard).toBe("summary_large_image");
  expect(og.status()).toBe(200);
  expect(ogSize).toEqual({ width: 1200, height: 630 });
  if (shared !== null) {
    expect(shared).toMatch(/^Sakto #\d+ · \d+ · /);
    expect(shared).toContain("http://localhost:4173/");
  }
});

test("frame time during play with a 4x CPU throttle", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "CPU throttling is a Chrome DevTools feature");
  test.setTimeout(120_000);
  // Time each animation frame's own work (simulation, HUD, WebGL commands) and the gap between frames.
  // Time spent inside WebGL calls is counted apart: on the CI runner there is no GPU, so those calls wait on
  // software rendering (SwiftShader), which a phone does on its GPU.
  await page.addInitScript(() => {
    const work: number[] = [];
    const game: number[] = [];
    const gaps: number[] = [];
    let prev = 0;
    let glMs = 0;
    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(proto)) {
      const d = Object.getOwnPropertyDescriptor(proto, name);
      if (!d || typeof d.value !== "function" || name === "constructor") continue;
      const fn = d.value as (...a: unknown[]) => unknown;
      proto[name] = function (this: unknown, ...a: unknown[]) {
        const t = performance.now();
        try {
          return fn.apply(this, a);
        } finally {
          glMs += performance.now() - t;
        }
      };
    }
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) =>
      raf((t) => {
        if (prev) gaps.push(t - prev);
        prev = t;
        const s = performance.now();
        const g0 = glMs;
        cb(t);
        const w = performance.now() - s;
        work.push(w);
        game.push(w - (glMs - g0));
      });
    (window as unknown as { __frames: () => unknown }).__frames = () => ({ work: work.splice(0), game: game.splice(0), gaps: gaps.splice(0) });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForTimeout(2_000);
  await page.evaluate(() => (window as unknown as { __frames: () => unknown }).__frames()); // drop warm-up frames
  const t0 = Date.now();
  while (Date.now() - t0 < 15_000) {
    await page.mouse.click(200, 520);
    await page.waitForTimeout(400);
  }
  const f = (await page.evaluate(() => (window as unknown as { __frames: () => unknown }).__frames())) as { work: number[]; game: number[]; gaps: number[] };
  const p = (xs: number[], q: number) => {
    const s = [...xs].sort((a, b) => a - b);
    return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]! * 10) / 10;
  };
  const report = {
    throttle: "4x CPU",
    frames: f.work.length,
    gameCodeMs: { p50: p(f.game, 0.5), p95: p(f.game, 0.95), max: p(f.game, 1) },
    wholeFrameWorkMs: { p50: p(f.work, 0.5), p95: p(f.work, 0.95), max: p(f.work, 1) },
    frameGapMs: { p50: p(f.gaps, 0.5), p95: p(f.gaps, 0.95) },
    renderScale: (await peek(page)).scale,
    drawsIn: (await peek(page)).drawsIn,
    drawnFrameAvgMs: (await peek(page)).frameMs,
    note:
      "gameCodeMs is each page frame's work minus time inside WebGL calls on the page (none when the scene draws in the worker). drawnFrameAvgMs is the average gap between frames the scene finished, which on the CI runner is software WebGL (SwiftShader, no GPU) and says nothing about a phone's GPU.",
  };
  save("chromium-frames", report);
  expect(report.frames).toBeGreaterThan(20);
  expect(report.gameCodeMs.p95).toBeLessThan(20);
});

// Not a pass line: a trace of the first seconds of the menu, to see what holds up the page's main thread.
// Lighthouse names most of that time "unattributable"; this lists what each long task was doing.
test("load trace: main-thread long tasks on the menu", async ({ page, browser, browserName }) => {
  test.skip(browserName !== "chromium", "Chrome tracing");
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 412, height: 823 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await browser.startTracing(page, {
    categories: ["toplevel", "devtools.timeline", "disabled-by-default-devtools.timeline", "blink", "cc", "gpu", "viz", "v8", "loading"],
  });
  await page.goto("/");
  await page.waitForTimeout(6_000);
  const buf = await browser.stopTracing();
  type Ev = { name: string; ph: string; ts: number; dur?: number; tid: number; pid: number; args?: { name?: string } };
  const events = (JSON.parse(buf.toString()) as { traceEvents: Ev[] }).traceEvents;
  const main = events.find((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain" && events.some((x) => x.pid === e.pid && x.name === "ParseHTML"));
  const onMain = events.filter((e) => main && e.pid === main.pid && e.tid === main.tid && e.ph === "X" && e.dur);
  const t0 = Math.min(...onMain.map((e) => e.ts));
  const tops = onMain.filter((e) => /^(ThreadControllerImpl::RunTask|RunTask)$/.test(e.name) && e.dur! > 30_000);
  const report = tops.map((t) => {
    const inner = onMain.filter((e) => e !== t && e.ts >= t.ts && e.ts + e.dur! <= t.ts + t.dur!);
    const by = new Map<string, number>();
    for (const e of inner) by.set(e.name, (by.get(e.name) ?? 0) + e.dur!);
    return {
      atMs: Math.round((t.ts - t0) / 1000),
      ms: Math.round(t.dur! / 1000),
      inside: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, d]) => `${n} ${Math.round(d / 1000)}`),
    };
  });
  save("chromium-load-trace", { throttle: "4x CPU", viewport: "412x823", longTasks: report });
});
