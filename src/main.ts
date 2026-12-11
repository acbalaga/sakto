import "./style.css";
import { Sfx } from "./audio";
import { dayNumber, manilaDate } from "./daily";
import { Renderer } from "./render";
import { hashSeed } from "./rng";
import { shareText } from "./share";
import { nextScale, startScale } from "./quality";
import { rankFor, vendorLine } from "./rank";
import { Game, STEP, STICK_CAPACITY, STICK_X, type GameEvent, type RunSummary } from "./sim";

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

const canvas = $<HTMLCanvasElement>("scene");
let renderer: Renderer;
try {
  renderer = new Renderer(canvas);
} catch {
  $("menu").hidden = true;
  $("nogl").hidden = false;
  throw new Error("WebGL2 unavailable");
}

const sfx = new Sfx();
let mode: Mode = "menu";
let game = new Game(hashSeed(`demo:${today}`));
let official = false;
let glow = 0;
let ripple: [number, number, number] = [0, 0, -10];
let lastRun: RunSummary | null = null;

let scale = startScale(window.devicePixelRatio);
function resize(): void {
  renderer.resize(window.innerWidth, window.innerHeight, scale);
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
    played.textContent = `Today's score: ${done.score}. Another run is practice and keeps that score.`;
  }
}
showMenu();

function start(): void {
  sfx.unlock();
  official = loadDaily() === null;
  game = new Game(dailySeed);
  mode = "playing";
  $("menu").hidden = true;
  $("result").hidden = true;
  $("hud").hidden = false;
  updateHud();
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

$("mute").addEventListener("click", () => {
  sfx.muted = !sfx.muted;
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
      ? `${piece.k < 1 ? "raw" : piece.k < 2 ? "golden" : "burnt"}${piece.kind === "kwek" ? " kwek" : ""}`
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

function handle(ev: GameEvent, now: number): void {
  switch (ev.type) {
    case "skewer":
      ripple = [ev.x, ev.y, now];
      sfx.pop(ev.doneness === "golden");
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
        if (ev.bonus > 0) popup(`kwek-kwek +${ev.bonus}`, STICK_X, 11.3, "kwek");
      } else {
        sfx.messy();
        shake();
        popup(`+${ev.points}`, STICK_X, 12.2, "meh");
      }
      break;
    case "end":
      sfx.end();
      finish();
      break;
  }
}

// ---- result ----
const STICK_EMOJI = { clean: "🍢", burnt: "🔥", raw: "⚪" } as const;

function finish(): void {
  mode = "result";
  const run = game.summary();
  lastRun = run;
  if (official) saveDaily(run);
  const daily = loadDaily() ?? run;
  $("hud").hidden = true;
  $("result").hidden = false;
  $("result-title").textContent = official ? `Today's oil #${day}` : "Practice run";
  $("result-score").textContent = String(run.score);
  $("result-rank").textContent = rankFor(run.score);
  const who = document.createElement("span");
  who.className = "who";
  who.textContent = "Manong: ";
  $("result-vendor").replaceChildren(who, vendorLine(run));
  $("result-sticks").textContent = run.sticks.map((s) => STICK_EMOJI[s]).join("") || "Walang natuhog.";
  const pct = run.pieces ? Math.round((100 * run.golden) / run.pieces) : 0;
  const kweks = run.kweks ? ` · ${run.kweks} kwek-kwek` : "";
  $("result-stats").textContent = `${run.sticks.length} sticks · ${pct}% golden · best streak ${run.bestStreak}${kweks}`;
  $("result-note").textContent = official ? "Same oil for everyone today. New oil at midnight, Manila time." : `Your score for today stays ${daily.score}.`;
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
let acc = 0;
let last = performance.now();
let frameMs = 16.7;
let framesSinceCheck = 0;
function frame(nowMs: number): void {
  const now = nowMs / 1000;
  const raw = nowMs - last;
  // Catch up at most 0.25 s per frame: enough to keep real time on a slow
  // device, small enough that a stall (tab switch, alert) doesn't jump the run.
  const dt = Math.min(0.25, raw / 1000);
  last = nowMs;
  if (!document.hidden && raw < 1000) {
    frameMs += (raw - frameMs) * 0.1;
    if (++framesSinceCheck >= 20) {
      framesSinceCheck = 0;
      const next = nextScale(scale, frameMs);
      if (next !== scale) {
        scale = next;
        resize();
      }
    }
  }
  if (!document.hidden) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      if (mode === "result") break;
      const events = game.step();
      if (mode === "playing") for (const ev of events) handle(ev, now);
      else if (game.ended) game = new Game(hashSeed(`demo:${today}:${Math.floor(now)}`));
    }
    if (mode === "playing") updateHud();
  }
  glow = Math.max(0, glow - dt * 2.5);
  renderer.draw(game, now, glow, ripple);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook for the browser smoke test: read-only view of the run.
(window as unknown as { __sakto: () => unknown }).__sakto = () => ({
  mode,
  remaining: game.remaining,
  score: game.score,
  stack: game.stack.length,
  frameMs: Math.round(frameMs),
  scale,
});
