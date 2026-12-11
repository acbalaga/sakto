import "./style.css";
import { Sfx } from "./audio";
import { dayNumber, isChristmasSeason, manilaDate } from "./daily";
import { View } from "./view";
import { hashSeed } from "./rng";
import { shareText } from "./share";
import { MIN_SCALE, SpeedMeter, nextScale, startScale } from "./quality";
import { rankFor, vendorLine } from "./rank";
import { Game, KIKIAM_BONUS, KWEK_BONUS, OIL_TOP, RUN_SECONDS, STEP, STICK_CAPACITY, STICK_X, type GameEvent, type RunSummary } from "./sim";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

type Mode = "menu" | "playing" | "result";

const today = manilaDate(new Date());
const day = dayNumber(today);
const dailySeed = hashSeed(`sakto:${today}`);
const storeKey = `sakto:${today}`;

function loadDaily(): RunSummary | null {
  try {
    const raw = localStorage.getItem(storeKey);
    return raw ? (JSON.parse(raw) as RunSummary) : null;
  } catch {
    return null;
  }
}
function saveDaily(run: RunSummary): void {
  try {
    localStorage.setItem(storeKey, JSON.stringify(run));
  } catch {
    /* private mode: the run still shows, it just is not remembered */
  }
}

const renderer = new View($<HTMLCanvasElement>("scene"));
let dead = false;
renderer.onFail = () => {
  dead = true;
  $("menu").hidden = true;
  $("hud").hidden = true;
  $("result").hidden = true;
  $("nogl").hidden = false;
};
renderer.festive = isChristmasSeason(today);

const sfx = new Sfx();
let mode: Mode = "menu";
let game = new Game(hashSeed(`demo:${today}`));
let official = false;
let glow = 0;
let ripple: [number, number, number] = [0, 0, -10];
let lastRun: RunSummary | null = null;
let splash = -10;
let freezeUntil = 0;
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

let scale = startScale(window.devicePixelRatio);
let looping = false; // the frame loop, see "loop" below
let stillMark = 0;
function resize(): void {
  renderer.resize(window.innerWidth, window.innerHeight, scale);
  wake();
}
window.addEventListener("resize", resize);
resize();

// ---- menu ----
$("menu-day").textContent = `Today's oil #${day}`;
function showMenu(): void {
  const done = loadDaily();
  const played = $("menu-played");
  if (done) {
    played.hidden = false;
    played.textContent = `Today's score: ${done.score}, locked in. Play again for fun; it won't change.`;
  }
}
showMenu();

function start(): void {
  sfx.unlock();
  resetSpeed();
  official = loadDaily() === null;
  game = new Game(dailySeed);
  mode = "playing";
  $("menu").hidden = true;
  $("result").hidden = true;
  $("hud").hidden = false;
  updateHud();
  wake();
  sfx.sizzle(true);
  $("popups").replaceChildren(); // a "−1s" from the last run must not float into this one
  popup("Go", STICK_X, 11, "go");
}

$("start").addEventListener("click", start);
$("again").addEventListener("click", start);

// ---- input: the whole screen is the button ----
function onTap(e: Event): void {
  if (mode !== "playing") return;
  if ((e.target as HTMLElement).closest("button, a")) return;
  e.preventDefault();
  sfx.unlock();
  game.tap();
}
window.addEventListener("pointerdown", onTap, { passive: false });
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (mode === "playing" && (e.code === "Space" || e.code === "Enter")) {
    e.preventDefault();
    game.tap();
  } else if (mode === "menu" && e.code === "Enter") {
    start();
  }
});

// The fryer keeps sizzling only while a run is on screen.
document.addEventListener("visibilitychange", () => {
  sfx.sizzle(mode === "playing" && !document.hidden);
  resetSpeed();
});

$("mute").addEventListener("click", () => {
  sfx.muted = !sfx.muted;
  sfx.sizzle(mode === "playing" && !document.hidden);
  $("mute").classList.toggle("muted", sfx.muted);
  $("mute").setAttribute("aria-pressed", String(sfx.muted));
  $("mute").setAttribute("aria-label", sfx.muted ? "Turn sound on" : "Mute sound");
});

// ---- HUD and popups ----
function updateHud(): void {
  $("clock").textContent = String(Math.ceil(game.remaining));
  $("score").textContent = String(game.score);
  $("streak").textContent = game.streak >= 1 ? ` ×${game.streak + 1} next` : "";
  const pips = $("pips").children;
  for (let i = 0; i < STICK_CAPACITY; i++) {
    const pip = pips[i] as HTMLElement;
    const piece = game.stack[i];
    pip.className = piece
      ? `${piece.k < 1 ? "raw" : piece.k < 2 ? "golden" : "burnt"}${piece.kind === "fishball" ? "" : ` ${piece.kind}`}`
      : "";
  }
  $("clock").classList.toggle("low", game.remaining <= 10);
}

function popup(text: string, x: number, y: number, kind: string): void {
  const pos = renderer.toCss(x, y, scale);
  const el = document.createElement("div");
  el.className = `pop ${kind}`;
  el.textContent = text;
  el.style.left = `${pos.left}px`;
  el.style.top = `${pos.top}px`;
  $("popups").appendChild(el);
  window.setTimeout(() => el.remove(), 900);
}

// A few words per mistake, so the tenth burnt one doesn't read like the first.
const RAW_WORDS = ["Hilaw", "Frozen pa", "Not yet"];
const BURNT_WORDS = ["Sunog", "Uling", "Too crispy"];
let wordTurn = 0;
const word = (list: string[]): string => list[wordTurn++ % list.length]!;

function shake(): void {
  const hud = $("hud");
  hud.classList.remove("shake");
  void hud.offsetWidth; // restart the animation
  hud.classList.add("shake");
}

// A beat of stillness on contact, so a stab lands instead of sliding past.
function hitstop(now: number, seconds: number): void {
  freezeUntil = Math.max(freezeUntil, now + seconds);
}

function kick(): void {
  if (calm.matches) return;
  const canvas = $("scene"); // looked up each time: the page may have swapped in a fresh canvas
  canvas.classList.remove("kick");
  void canvas.offsetWidth;
  canvas.classList.add("kick");
}

function handle(ev: GameEvent, now: number): void {
  switch (ev.type) {
    case "skewer":
      ripple = [ev.x, ev.y, now];
      sfx.pop(ev.doneness === "golden");
      hitstop(now, 0.04);
      kick();
      if ("vibrate" in navigator) navigator.vibrate(5);
      if (ev.doneness === "raw") popup(word(RAW_WORDS), ev.x + 0.9, ev.y, "bad");
      if (ev.doneness === "burnt") popup(word(BURNT_WORDS), ev.x + 0.9, ev.y, "bad");
      break;
    case "whiff":
      sfx.whiff();
      if ("vibrate" in navigator) navigator.vibrate(6);
      popup("−1s", STICK_X + 1.1, 9.6, "bad");
      break;
    case "serve":
      if (ev.result === "clean") {
        glow = 1;
        sfx.clean(ev.streak);
        if ("vibrate" in navigator) navigator.vibrate(12);
        popup(ev.streak >= 2 ? `Sakto ×${ev.streak}  +${ev.points}` : `Sakto  +${ev.points}`, STICK_X, 12.2, "good");
        if (ev.kweks > 0) popup(`kwek-kwek +${ev.kweks * KWEK_BONUS}`, STICK_X, 11.3, "kwek");
        if (ev.kikiams > 0) popup(`kikiam +${ev.kikiams * KIKIAM_BONUS}`, STICK_X, ev.kweks > 0 ? 10.5 : 11.3, "kikiam");
        hitstop(now, 0.06);
      } else {
        sfx.messy();
        shake();
        popup(`+${ev.points}`, STICK_X, 12.2, "meh");
      }
      break;
    case "end":
      sfx.sizzle(false);
      sfx.end();
      finish();
      break;
  }
}

// ---- result ----
const STICK_EMOJI = { clean: "🍢", burnt: "🔥", raw: "⚪" } as const;

function finish(): void {
  mode = "result";
  wake();
  const run = game.summary();
  lastRun = run;
  if (official) saveDaily(run);
  const daily = loadDaily() ?? run;
  $("hud").hidden = true;
  $("result").hidden = false;
  $("result-title").textContent = official ? `Oil #${day} · this one counts` : `Oil #${day} · just for fun`;
  $("result-score").textContent = String(run.score);
  $("result-rank").textContent = rankFor(run.score);
  const who = document.createElement("span");
  who.className = "who";
  who.textContent = "Manong: ";
  $("result-vendor").replaceChildren(who, vendorLine(run));
  $("result-sticks").textContent = run.sticks.map((s) => STICK_EMOJI[s]).join("") || "Walang natuhog.";
  const pct = run.pieces ? Math.round((100 * run.golden) / run.pieces) : 0;
  const kweks = run.kweks ? ` · ${run.kweks} kwek-kwek` : "";
  const kikiams = run.kikiams ? ` · ${run.kikiams} kikiam` : "";
  $("result-stats").textContent = `${run.sticks.length} sticks sold · ${pct}% golden · best streak ${run.bestStreak}${kweks}${kikiams}`;
  $("result-note").textContent = official
    ? "Same oil for everyone today. Fresh oil at midnight, Manila time."
    : `Off the record. Today's score stays ${daily.score}, and that's what Share sends.`;
  $("share-preview").textContent = shareText(day, daily);
  $("share").textContent = "Share";
}

$("share").addEventListener("click", async () => {
  const run = loadDaily() ?? lastRun;
  if (!run) return;
  const url = `${location.origin}${location.pathname}`;
  const text = shareText(day, run, url);
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    $("share").textContent = "Copied";
  } catch {
    $("share").textContent = "Copy the text below";
  }
});

// ---- loop ----
// Without a GPU (WebGL drawn on the CPU) every frame is expensive and slows the whole page,
// so the menu and result screens show one still frame and only a run animates. With a GPU
// the loop never stops.
/** Something changed that needs drawing: start the loop if it stopped. */
function wake(): void {
  stillMark = renderer.sent;
  if (looping || dead || renderer.where === "none") return;
  looping = true;
  last = performance.now();
  requestAnimationFrame(frame);
}
renderer.onReady = () => {
  if (renderer.software) {
    scale = MIN_SCALE;
    renderer.resize(window.innerWidth, window.innerHeight, scale);
  }
  wake();
};
let acc = 0;
let last = performance.now();
const speed = new SpeedMeter();
/** Forget the frame-time average, so a pause or a share sheet doesn't count against the next run. */
function resetSpeed(): void {
  speed.reset();
}
// The frame-time average follows frames that actually reach the screen, which is what a slow GPU slows down.
renderer.onFrame = (gap) => {
  if (mode !== "playing" || document.hidden) return;
  if (speed.sample(gap)) {
    const next = nextScale(scale, speed.avg);
    if (next !== scale) {
      scale = next;
      resize();
    }
  }
};
function frame(nowMs: number): void {
  if (dead) {
    looping = false;
    return;
  }
  const now = nowMs / 1000;
  const raw = nowMs - last;
  // Catch up at most 0.25 s per frame: enough to keep real time on a slow
  // device, small enough that a stall (tab switch, alert) doesn't jump the run.
  const dt = Math.min(0.25, raw / 1000);
  last = nowMs;
  if (!document.hidden && now >= freezeUntil) {
    acc += dt;
    while (acc >= STEP && now >= freezeUntil) {
      acc -= STEP;
      if (mode === "result") break;
      const above = game.tip > OIL_TOP;
      const events = game.step();
      if (mode === "playing" && above && game.tip <= OIL_TOP) {
        splash = now;
        sfx.splash();
      }
      if (mode === "playing") for (const ev of events) handle(ev, now);
      else if (game.ended) game = new Game(hashSeed(`demo:${today}:${Math.floor(now)}`));
    }
    if (mode === "playing") {
      updateHud();
      sfx.heat(game.heat);
    }
  }
  glow = Math.max(0, glow - dt * 2.5);
  renderer.draw(game, now, glow, ripple, splash);
  if (renderer.software && mode !== "playing" && renderer.done > stillMark) {
    looping = false;
    return;
  }
  requestAnimationFrame(frame);
}

// Test hook for the browser smoke test: read-only view of the run.
(window as unknown as { __sakto: () => unknown }).__sakto = () => ({
  mode,
  remaining: game.remaining,
  score: game.score,
  stack: game.stack.length,
  frameMs: Math.round(speed.avg),
  scale,
  drawsIn: renderer.where,
});
// Test hook for the gate's restart test: ends the run through the normal end path, as if time ran out.
(window as unknown as { __saktoEndRun: () => void }).__saktoEndRun = () => {
  if (mode === "playing") game.penalty = RUN_SECONDS;
};
