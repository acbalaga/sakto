// Records the README pictures and clips in docs/media/ from the real game. Run by hand:
//   node scripts/readme-media.mjs [work folder for frames]
// Needs ffmpeg with libx264 and libwebp. No GPU needed: the page runs on a clock this script
// winds by hand, one video frame at a time, so slow drawing never shows as a slow game.
// The player is a small bot that looks a third of a second ahead and taps only on golden pieces.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const OUT = "docs/media";
const FPS = 30;
const DAY = "2026-12-11T04:00:00Z"; // oil #1, so no clip gives away a current day
const work = process.argv[2] ?? mkdtempSync(join(tmpdir(), "sakto-"));
mkdirSync(OUT, { recursive: true });
mkdirSync(work, { recursive: true });

const server = await createServer({ server: { port: 4199, host: "127.0.0.1", hmr: false } });
await server.listen();

// Hand-wound clock: Date, performance.now, timers, animation frames and CSS animations all follow it.
const handClock = (day) => {
  let now = 0;
  let id = 1;
  let rafs = [];
  let timers = [];
  const RealDate = Date;
  const t0 = RealDate.parse(day);
  window.Date = class extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [t0 + now]));
    }
    static now() {
      return t0 + now;
    }
  };
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => (rafs.push(cb), id++);
  window.setTimeout = (cb, ms = 0) => (timers.push({ id, at: now + ms, cb }), id++);
  window.clearTimeout = (x) => void (timers = timers.filter((t) => t.id !== x));
  const born = new WeakMap();
  window.__tick = (ms) => {
    now += ms;
    const due = timers.filter((t) => t.at <= now);
    timers = timers.filter((t) => t.at > now);
    due.forEach((t) => t.cb());
    const run = rafs;
    rafs = [];
    run.forEach((cb) => cb(now));
    for (const a of document.getAnimations()) {
      if (!born.has(a)) {
        born.set(a, now);
        a.pause();
      }
      a.currentTime = now - born.get(a);
    }
  };
  // Draw on the page at full resolution: the worker keeps its own clock, and the
  // game would otherwise spot the software renderer and drop to half size.
  delete HTMLCanvasElement.prototype.transferControlToOffscreen;
  const ext = WebGL2RenderingContext.prototype.getExtension;
  WebGL2RenderingContext.prototype.getExtension = function (n) {
    return n === "WEBGL_debug_renderer_info" ? null : ext.call(this, n);
  };
  const param = WebGL2RenderingContext.prototype.getParameter;
  WebGL2RenderingContext.prototype.getParameter = function (p) {
    return p === this.RENDERER ? "capture" : param.call(this, p);
  };
  const drawArrays = WebGL2RenderingContext.prototype.drawArrays;
  WebGL2RenderingContext.prototype.drawArrays = function (...a) {
    if (!window.__blind) drawArrays.apply(this, a);
  };
};

const hooks = async () => {
  const { Game, doneness, STICK_CAPACITY } = await import("/src/sim.ts");
  const { SpeedMeter } = await import("/src/quality.ts");
  SpeedMeter.prototype.sample = () => false;
  const step = Game.prototype.step;
  Game.prototype.step = function () {
    window.__game = this;
    return window.__still ? [] : step.call(this);
  };
  // Try the tap on a copy of the run; take it only if everything it spears is golden.
  window.__bot = () => {
    const g = window.__game;
    if (window.__sakto().mode !== "playing" || !g || g.phase !== "idle") return;
    const copy = Object.assign(Object.create(Game.prototype), structuredClone({ ...g }));
    copy.tap();
    const hits = [];
    for (let i = 0; i < 20; i++) hits.push(...step.call(copy).filter((e) => e.type === "skewer"));
    if (hits.length && g.stack.length < STICK_CAPACITY && hits.every((h) => h.doneness === "golden")) {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
    }
  };
};

/** A fresh browser sitting on the menu with the scene drawn. */
async function open() {
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1.5 });
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.addInitScript(handClock, DAY);
  await page.goto("http://127.0.0.1:4199/");
  await page.evaluate(hooks);
  await page.evaluate(() => document.fonts.ready);
  await tick(page, FPS * 3); // the scene starts 2.5 s after load
  await page.waitForFunction(() => window.__sakto().drawsIn === "page", null, { polling: 100 });
  await page.waitForTimeout(1500);
  await tick(page, 3);
  return { browser, page };
}
const tick = (page, n = 1) =>
  page.evaluate(([n, ms]) => {
    for (let i = 0; i < n; i++) window.__tick(ms);
  }, [n, 1000 / FPS]);

/** Plays the whole run and photographs frames from..to. The rest is played without drawing, which is quick. */
async function play(page, from, to) {
  await page.click("#start");
  const serves = [];
  let end = Infinity;
  let i = 0;
  for (; i < Math.min(to, end); i++) {
    const s = await page.evaluate(([ms, blind]) => {
      window.__blind = blind;
      window.__bot();
      window.__tick(ms);
      const g = window.__game;
      return { mode: window.__sakto().mode, n: g.sticks.length, extras: g.kwekCount + g.kikiamCount };
    }, [1000 / FPS, i < from]);
    if (s.n > serves.length) serves.push({ frame: i, extras: s.extras });
    if (s.mode === "result" && end === Infinity) end = i + FPS * 3;
    if (i >= from) await page.screenshot({ path: join(work, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
  }
  return { frames: i, serves };
}

const { browser, page } = await open();
await page.screenshot({ path: join(work, "menu.png") });
const { frames, serves } = await play(page, Infinity, FPS * 90);
await page.evaluate(() => void (window.__blind = false));
await tick(page, 2);
await page.screenshot({ path: join(work, "result.png") });
console.log(`${frames} frames, sticks at ${JSON.stringify(serves)}`);
console.log(await page.locator("#share-preview").textContent());

// The doneness chart: every kind at raw, golden and burnt, laid out in the oil by hand.
await page.click("#again");
await tick(page, 2);
await page.evaluate(() => {
  window.__still = true;
  const g = window.__game;
  g.stack = [];
  g.balls = ["fishball", "kwek", "kikiam"].flatMap((kind, row) =>
    [0.4, 1.5, 2.6].map((k, col) => {
      const r = kind === "kwek" ? 0.83 : kind === "kikiam" ? 0.38 : 0.58;
      return { id: 100 + row * 3 + col, kind, x: 1.9 + col * 2.6, y: 6.7 - row * 1.95, r, k };
    }),
  );
  g.tip = 17;
  document.getElementById("hud").style.visibility = "hidden";
  document.getElementById("popups").style.visibility = "hidden";
});
await tick(page, 60);
await page.screenshot({ path: join(work, "pan.png") });
await browser.close();

// Software drawing keeps one core busy, so split the run over several browsers.
// Same seed and same taps give the same run, so the slices join up.
const shards = Math.max(1, Math.min(4, cpus().length));
const cut = (n) => Math.round((frames * n) / shards);
await Promise.all(
  Array.from({ length: shards }, async (_, n) => {
    const { browser, page } = await open();
    await play(page, cut(n), cut(n + 1));
    await browser.close();
  }),
);
await server.close();

const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { cwd: work, stdio: "inherit" });
const out = (name) => resolve(OUT, name);
const still = (from, to, filter) => ffmpeg("-i", from, "-vf", filter, "-frames:v", "1", "-c:v", "libwebp", "-quality", "85", out(to));
// The README loop: about nine seconds around the third and fourth sticks.
const loop = Math.max(0, serves[2].frame - FPS * 4.5);
ffmpeg("-framerate", `${FPS}`, "-start_number", `${loop}`, "-i", "f%05d.jpg", "-frames:v", "280", "-vf", "scale=360:-1:flags=lanczos", "-c:v", "libwebp_anim", "-quality", "62", "-loop", "0", out("play.webp"));
ffmpeg("-framerate", `${FPS}`, "-i", "f%05d.jpg", "-vf", "scale=540:-2:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "25", "-preset", "slow", "-movflags", "+faststart", out("full-run.mp4"));
still("menu.png", "menu.webp", "null");
still(`f${String(serves[2].frame).padStart(5, "0")}.jpg`, "play-still.webp", "null");
still("result.png", "result.webp", "null");
still("pan.png", "doneness.webp", "crop=iw:430:0:640");
console.log("media in", OUT, "frames in", work);
