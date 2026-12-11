/**
 * Pure game simulation: no DOM, no rendering, fixed time step.
 * The same seed and the same taps give the same run on every device.
 *
 * World units: 9 wide, 16 tall, y up. The pan is a side cross-section:
 * oil from OIL_BOTTOM to OIL_TOP, fishballs drift across at different depths
 * and cook as they go (raw, then golden, then burnt). A tap stabs the stick
 * straight down through the centre column and spears every ball it crosses.
 */
import { mulberry32, range, type Rng } from "./rng";

export const WORLD_W = 9;
export const WORLD_H = 16;
export const OIL_BOTTOM = 1.5;
export const OIL_TOP = 8.0;
export const STICK_X = 4.5;
export const REST_TIP = 9.4;
export const STAB_TIP = 1.75;
export const STICK_CAPACITY = 5;
export const RUN_SECONDS = 60;
export const STEP = 1 / 60;
export const WHIFF_PENALTY = 1;
export const PIECE_GAP = 1.0;
export const LANES = 5;

const STAB_DOWN = 0.09;
const STAB_HOLD = 0.04;
const STAB_UP = 0.13;
const SERVE_OUT = 0.3;
const SERVE_IN = 0.2;
const SERVE_TRAVEL = 8;
const TAP_BUFFER = 0.12;
const HIT_FRACTION = 0.8;
const BOB = 0.12;
const MIN_GAP = 2.7;
const LANE_Y0 = OIL_BOTTOM + 1.0;
const LANE_DY = 1.15;

export type Doneness = "raw" | "golden" | "burnt";
/**
 * Besides fishballs: a kwek-kwek (battered quail egg) now and then, same cooking, a bonus on a clean stick;
 * and kikiam, long and easy to hit but quick to go from golden to burnt, a smaller bonus on a clean stick.
 */
export type Kind = "fishball" | "kwek" | "kikiam";
export const KWEK_BONUS = 40;
export const KIKIAM_BONUS = 25;
const KWEK_CHANCE = 0.11;
const KWEK_FROM = 4;
const KIKIAM_CHANCE = 0.13;
const KIKIAM_FROM = 2;
/** Kikiam is this many times wider than tall. */
export const KIKIAM_ASPECT = 2.4;
/** Kikiam cooks this much faster, so its golden window is shorter. */
const KIKIAM_COOK = 1.35;
export type StickResult = "clean" | "raw" | "burnt";

export function doneness(k: number): Doneness {
  if (k < 1) return "raw";
  if (k < 2) return "golden";
  return "burnt";
}

export function laneY(lane: number): number {
  return LANE_Y0 + lane * LANE_DY;
}

export interface Spawn {
  t: number;
  kind: Kind;
  lane: number;
  dir: 1 | -1;
  speed: number;
  r: number;
  /** Half width. Equal to r except for kikiam. */
  w: number;
  k0: number;
  rate: number;
  phase: number;
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Every fishball of the day, decided up front from the seed. Starts before 0 so the pan is not empty at the start. */
export function makeSchedule(seed: number): Spawn[] {
  const rng: Rng = mulberry32(seed);
  const laneDir: (1 | -1)[] = [];
  const laneSpeed: number[] = [];
  const laneLast: number[] = [];
  const firstDir: 1 | -1 = rng() < 0.5 ? 1 : -1;
  for (let i = 0; i < LANES; i++) {
    laneDir.push(i % 2 === 0 ? firstDir : (-firstDir as 1 | -1));
    laneSpeed.push(range(rng, 1.15, 1.9));
    laneLast.push(-Infinity);
  }

  const out: Spawn[] = [];
  let t = -3.2;
  while (t < RUN_SECONDS) {
    const heat = clamp01(t / RUN_SECONDS);
    const lane = Math.floor(rng() * LANES);
    const speed = (laneSpeed[lane] ?? 1.5) * lerp(1, 1.75, heat);
    const last = laneLast[lane] ?? -Infinity;
    if ((t - last) * speed < MIN_GAP) {
      t += 0.05;
      continue;
    }
    const dir = laneDir[lane] ?? 1;
    const pick = rng();
    const kind: Kind =
      t >= KWEK_FROM && pick < KWEK_CHANCE
        ? "kwek"
        : t >= KIKIAM_FROM && pick >= 1 - KIKIAM_CHANCE
          ? "kikiam"
          : "fishball";
    // Kwek-kwek are drawn about a third bigger than a fishball so they stand out in the oil.
    // Kikiam is short and long: wider than anything else, so it is the easy one to hit.
    const r = kind === "kwek" ? range(rng, 0.8, 0.86) : kind === "kikiam" ? range(rng, 0.36, 0.4) : range(rng, 0.5, 0.6);
    const w = kind === "kikiam" ? r * KIKIAM_ASPECT : r;
    // Seconds a ball stays golden: generous early, tight once the oil boils.
    const goldenSeconds = lerp(1.7, 0.8, heat) / (kind === "kikiam" ? KIKIAM_COOK : 1);
    const rate = 1 / goldenSeconds;
    const roll = rng();
    const kAtCentre =
      roll < 0.56 ? range(rng, 1.12, 1.88) : roll < 0.79 ? range(rng, 0.15, 0.75) : range(rng, 2.15, 2.85);
    const startX = dir === 1 ? -w : WORLD_W + w;
    const toCentre = ((STICK_X - startX) * dir) / speed;
    out.push({ t, kind, lane, dir, speed, r, w, k0: kAtCentre - rate * toCentre, rate, phase: rng() * Math.PI * 2 });
    laneLast[lane] = t;
    t += lerp(0.95, 0.48, heat) * range(rng, 0.75, 1.25);
  }
  return out;
}

export interface Ball {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  r: number;
  w: number;
  k: number;
  dir: 1 | -1;
  speed: number;
  rate: number;
  phase: number;
  laneY: number;
}

export interface Piece {
  kind: Kind;
  k: number;
  r: number;
}

export type StickPhase = "idle" | "down" | "hold" | "up" | "serveOut" | "serveIn";

export type GameEvent =
  | { type: "skewer"; time: number; doneness: Doneness; kind: Kind; x: number; y: number }
  | { type: "whiff"; time: number }
  | {
      type: "serve";
      time: number;
      result: StickResult;
      points: number;
      bonus: number;
      kweks: number;
      kikiams: number;
      streak: number;
    }
  | { type: "end"; time: number; score: number };

export interface RunSummary {
  score: number;
  sticks: StickResult[];
  bestStreak: number;
  golden: number;
  pieces: number;
  whiffs: number;
  kweks: number;
  kikiams: number;
}

export class Game {
  readonly schedule: Spawn[];
  time = 0;
  penalty = 0;
  score = 0;
  streak = 0;
  bestStreak = 0;
  ended = false;
  balls: Ball[] = [];
  stack: Piece[] = [];
  sticks: StickResult[] = [];
  phase: StickPhase = "idle";
  phaseTime = 0;
  tip = REST_TIP;
  goldenCount = 0;
  pieceCount = 0;
  whiffCount = 0;
  kwekCount = 0;
  kikiamCount = 0;
  events: GameEvent[] = [];

  private next = 0;
  private nextId = 1;
  private pendingTap = -1;
  private hitThisStab = 0;

  constructor(seed: number) {
    this.schedule = makeSchedule(seed);
    this.spawnDue();
  }

  get remaining(): number {
    return Math.max(0, RUN_SECONDS - this.time - this.penalty);
  }

  /** 0 at the start, 1 at the end: how hard the oil is boiling. */
  get heat(): number {
    return clamp01(this.time / RUN_SECONDS);
  }

  tap(): void {
    if (this.ended) return;
    this.pendingTap = this.time;
  }

  /** Advance one fixed step. Returns the events of that step. */
  step(): GameEvent[] {
    this.events = [];
    if (this.ended) return this.events;
    this.time += STEP;
    this.spawnDue();
    this.moveBalls();
    this.moveStick();
    if (this.remaining <= 0) this.finish();
    return this.events;
  }

  summary(): RunSummary {
    return {
      score: this.score,
      sticks: [...this.sticks],
      bestStreak: this.bestStreak,
      golden: this.goldenCount,
      pieces: this.pieceCount,
      whiffs: this.whiffCount,
      kweks: this.kwekCount,
      kikiams: this.kikiamCount,
    };
  }

  private spawnDue(): void {
    while (this.next < this.schedule.length) {
      const s = this.schedule[this.next];
      if (!s || s.t > this.time) break;
      this.next++;
      const age = this.time - s.t;
      const startX = s.dir === 1 ? -s.w : WORLD_W + s.w;
      const x = startX + s.dir * s.speed * age;
      if (x < -s.w - 0.5 || x > WORLD_W + s.w + 0.5) continue;
      this.balls.push({
        id: this.nextId++,
        kind: s.kind,
        x,
        y: laneY(s.lane),
        r: s.r,
        w: s.w,
        k: s.k0 + s.rate * age,
        dir: s.dir,
        speed: s.speed,
        rate: s.rate,
        phase: s.phase,
        laneY: laneY(s.lane),
      });
    }
  }

  private moveBalls(): void {
    for (const b of this.balls) {
      b.x += b.dir * b.speed * STEP;
      b.k += b.rate * STEP;
      b.y = b.laneY + BOB * Math.sin(b.phase + this.time * 2.3);
    }
    this.balls = this.balls.filter((b) => b.x > -b.w - 0.3 && b.x < WORLD_W + b.w + 0.3);
  }

  private moveStick(): void {
    this.phaseTime += STEP;
    switch (this.phase) {
      case "idle": {
        if (this.pendingTap >= 0 && this.time - this.pendingTap <= TAP_BUFFER) {
          this.pendingTap = -1;
          this.hitThisStab = 0;
          this.setPhase("down");
        } else if (this.pendingTap >= 0) {
          this.pendingTap = -1;
        }
        break;
      }
      case "down": {
        const prev = this.tip;
        const p = Math.min(1, this.phaseTime / STAB_DOWN);
        this.tip = lerp(REST_TIP, STAB_TIP, p * p);
        this.spear(prev, this.tip);
        if (p >= 1) this.setPhase("hold");
        break;
      }
      case "hold": {
        if (this.phaseTime >= STAB_HOLD) this.setPhase("up");
        break;
      }
      case "up": {
        const p = Math.min(1, this.phaseTime / STAB_UP);
        this.tip = lerp(STAB_TIP, REST_TIP, 1 - (1 - p) * (1 - p));
        if (p >= 1) {
          this.tip = REST_TIP;
          if (this.hitThisStab === 0) {
            this.penalty += WHIFF_PENALTY;
            this.whiffCount++;
            this.events.push({ type: "whiff", time: this.time });
          }
          if (this.stack.length >= STICK_CAPACITY) {
            this.serve();
            this.setPhase("serveOut");
          } else {
            this.setPhase("idle");
          }
        }
        break;
      }
      case "serveOut": {
        const p = Math.min(1, this.phaseTime / SERVE_OUT);
        this.tip = REST_TIP + SERVE_TRAVEL * p * p;
        if (p >= 1) {
          this.stack = [];
          this.setPhase("serveIn");
        }
        break;
      }
      case "serveIn": {
        const p = Math.min(1, this.phaseTime / SERVE_IN);
        this.tip = REST_TIP + SERVE_TRAVEL * (1 - p) * (1 - p);
        if (p >= 1) {
          this.tip = REST_TIP;
          this.setPhase("idle");
        }
        break;
      }
    }
  }

  private setPhase(phase: StickPhase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  /** Spear every ball whose centre the tip passed this step, shallowest first, while the stick has room. */
  private spear(fromY: number, toY: number): void {
    const hits = this.balls
      .filter((b) => Math.abs(b.x - STICK_X) < b.w * HIT_FRACTION && b.y <= fromY && b.y > toY)
      .sort((a, b) => b.y - a.y);
    for (const b of hits) {
      if (this.stack.length >= STICK_CAPACITY) break;
      this.stack.push({ kind: b.kind, k: b.k, r: b.r });
      this.balls = this.balls.filter((o) => o.id !== b.id);
      this.hitThisStab++;
      this.pieceCount++;
      const d = doneness(b.k);
      if (d === "golden") this.goldenCount++;
      this.events.push({ type: "skewer", time: this.time, doneness: d, kind: b.kind, x: b.x, y: b.y });
    }
  }

  private serve(): void {
    const kinds = this.stack.map((p) => doneness(p.k));
    let result: StickResult;
    let points: number;
    if (kinds.every((d) => d === "golden")) {
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      result = "clean";
      points = 50 * this.streak;
    } else {
      this.streak = 0;
      result = kinds.includes("burnt") ? "burnt" : "raw";
      points = 10 * kinds.filter((d) => d === "golden").length;
    }
    // Kwek-kwek and kikiam pay a bonus, but only on a clean stick, so mashing doesn't farm them.
    const count = (kind: Kind) => (result === "clean" ? this.stack.filter((p) => p.kind === kind).length : 0);
    const kweks = count("kwek");
    const kikiams = count("kikiam");
    const bonus = KWEK_BONUS * kweks + KIKIAM_BONUS * kikiams;
    this.kwekCount += kweks;
    this.kikiamCount += kikiams;
    points += bonus;
    this.score += points;
    this.sticks.push(result);
    this.events.push({ type: "serve", time: this.time, result, points, bonus, kweks, kikiams, streak: this.streak });
  }

  private finish(): void {
    // A half-full stick still pays for its golden pieces, without the streak bonus.
    // (A stick already on its way out was paid when it was served.)
    if (this.phase !== "serveOut") {
      this.score += 10 * this.stack.filter((p) => doneness(p.k) === "golden").length;
    }
    this.ended = true;
    this.events.push({ type: "end", time: this.time, score: this.score });
  }
}
