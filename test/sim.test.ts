import { describe, expect, it } from "vitest";
import { dayNumber, manilaDate } from "../src/daily";
import { hashSeed } from "../src/rng";
import { shareText } from "../src/share";
import {
  Game,
  OIL_BOTTOM,
  OIL_TOP,
  RUN_SECONDS,
  KWEK_BONUS,
  KIKIAM_BONUS,
  KIKIAM_ASPECT,
  STICK_CAPACITY,
  STICK_X,
  WHIFF_PENALTY,
  doneness,
  laneY,
  makeSchedule,
  type Ball,
} from "../src/sim";

const ball = (over: Partial<Ball>): Ball => ({
  id: Math.floor(Math.random() * 1e9),
  kind: "fishball",
  x: STICK_X,
  y: laneY(2),
  laneY: laneY(2),
  r: 0.55,
  w: 0.55,
  k: 1.5,
  dir: 1,
  speed: 0,
  rate: 0,
  phase: 0,
  ...over,
});

/** A game with an empty pan, so tests control every ball. */
function emptyGame(): Game {
  const g = new Game(1);
  g.schedule.length = 0;
  g.balls = [];
  return g;
}

function stabAndSettle(g: Game): void {
  g.tap();
  for (let i = 0; i < 120 && !(g.phase === "idle" && i > 2); i++) g.step();
}

describe("schedule", () => {
  it("is the same for the same seed and different for another day", () => {
    const a = makeSchedule(hashSeed("2026-12-11"));
    const b = makeSchedule(hashSeed("2026-12-11"));
    const c = makeSchedule(hashSeed("2026-12-12"));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it("keeps every lane inside the oil and fills the whole run", () => {
    const s = makeSchedule(42);
    for (const sp of s) {
      expect(laneY(sp.lane) - sp.r).toBeGreaterThan(OIL_BOTTOM);
      expect(laneY(sp.lane) + sp.r).toBeLessThan(OIL_TOP);
    }
    expect(s.at(-1)!.t).toBeGreaterThan(RUN_SECONDS - 2);
    expect(s.length).toBeGreaterThan(70);
  });

  it("gives a fair mix of golden, raw and burnt balls at the stick", () => {
    let golden = 0;
    let total = 0;
    for (let seed = 1; seed <= 30; seed++) {
      for (const sp of makeSchedule(seed)) {
        const startX = sp.dir === 1 ? -sp.r : 9 + sp.r;
        const k = sp.k0 + sp.rate * (((STICK_X - startX) * sp.dir) / sp.speed);
        total++;
        if (doneness(k) === "golden") golden++;
      }
    }
    expect(golden / total).toBeGreaterThan(0.45);
    expect(golden / total).toBeLessThan(0.68);
  });
});

describe("stabbing", () => {
  it("spears a ball in the column and does not cost time", () => {
    const g = emptyGame();
    g.balls = [ball({})];
    stabAndSettle(g);
    expect(g.stack).toHaveLength(1);
    expect(g.balls).toHaveLength(0);
    expect(g.penalty).toBe(0);
  });

  it("spears every ball in the column in one stab, shallowest first", () => {
    const g = emptyGame();
    g.balls = [ball({ y: laneY(0), laneY: laneY(0), k: 2.5 }), ball({ y: laneY(4), laneY: laneY(4), k: 0.2 })];
    stabAndSettle(g);
    expect(g.stack.map((p) => doneness(p.k))).toEqual(["raw", "burnt"]);
  });

  it("misses a ball outside the column, and an empty stab costs a second", () => {
    const g = emptyGame();
    g.balls = [ball({ x: STICK_X + 1.2 })];
    stabAndSettle(g);
    expect(g.stack).toHaveLength(0);
    expect(g.penalty).toBe(WHIFF_PENALTY);
  });

  // Hit window: the stick spears a piece whose centre is within 0.8 of its half width of the stick.
  // Fixed seed (emptyGame uses seed 1); the pan is cleared so each case controls its one piece.
  const edge = 0.55 * 0.8;
  it("hit: a piece just inside the hit window is speared", () => {
    const g = emptyGame();
    g.balls = [ball({ x: STICK_X + edge - 0.01 })];
    stabAndSettle(g);
    expect(g.stack).toHaveLength(1);
    expect(g.penalty).toBe(0);
  });

  it("near-miss: a piece just outside the hit window stays in the oil and the stab costs a second", () => {
    const g = emptyGame();
    g.balls = [ball({ x: STICK_X - edge - 0.01 })];
    stabAndSettle(g);
    expect(g.stack).toHaveLength(0);
    expect(g.balls).toHaveLength(1);
    expect(g.penalty).toBe(WHIFF_PENALTY);
  });

  it("miss: a piece far from the stick is untouched, and the result is the same every time", () => {
    const run = () => {
      const g = emptyGame();
      g.balls = [ball({ x: STICK_X + 2.5 })];
      stabAndSettle(g);
      return { stack: g.stack.length, balls: g.balls.length, penalty: g.penalty, whiffs: g.summary().whiffs };
    };
    expect(run()).toEqual({ stack: 0, balls: 1, penalty: WHIFF_PENALTY, whiffs: 1 });
    expect(run()).toEqual(run());
  });

  it("ignores taps while the stick is still moving, apart from a short buffer", () => {
    const g = emptyGame();
    g.tap();
    g.step();
    g.tap(); // stick is going down: buffered, then dropped once stale
    for (let i = 0; i < 60; i++) g.step();
    expect(g.penalty).toBe(WHIFF_PENALTY);
  });
});

describe("serving", () => {
  function fillStick(g: Game, k: number): void {
    for (let i = 0; i < STICK_CAPACITY; i++) {
      g.balls = [ball({ k })];
      stabAndSettle(g);
    }
    for (let i = 0; i < 60; i++) g.step();
  }

  it("pays 50 × streak for an all-golden stick and builds the streak", () => {
    const g = emptyGame();
    fillStick(g, 1.5);
    fillStick(g, 1.5);
    expect(g.sticks).toEqual(["clean", "clean"]);
    expect(g.score).toBe(50 + 100);
    expect(g.bestStreak).toBe(2);
  });

  it("breaks the streak on a burnt piece and pays only the golden ones", () => {
    const g = emptyGame();
    fillStick(g, 1.5);
    for (let i = 0; i < STICK_CAPACITY; i++) {
      g.balls = [ball({ k: i === 0 ? 2.4 : 1.5 })];
      stabAndSettle(g);
    }
    for (let i = 0; i < 60; i++) g.step();
    expect(g.sticks).toEqual(["clean", "burnt"]);
    expect(g.streak).toBe(0);
    expect(g.score).toBe(50 + 40);
  });

  it("pays a kwek-kwek bonus on a clean stick only", () => {
    const g = emptyGame();
    const stick = (burntFirst: boolean) => {
      for (let i = 0; i < STICK_CAPACITY; i++) {
        g.balls = [ball({ k: burntFirst && i === 1 ? 2.4 : 1.5, kind: i === 0 ? "kwek" : "fishball" })];
        stabAndSettle(g);
      }
      for (let i = 0; i < 60; i++) g.step();
    };
    stick(false);
    expect(g.score).toBe(50 + KWEK_BONUS);
    stick(true);
    expect(g.score).toBe(50 + KWEK_BONUS + 40); // messy stick: 10 per golden piece, no bonus
    expect(g.summary().kweks).toBe(1);
  });

  it("pays a kikiam bonus on a clean stick only", () => {
    const g = emptyGame();
    for (let i = 0; i < STICK_CAPACITY; i++) {
      const kikiam = i < 2;
      g.balls = [ball({ kind: kikiam ? "kikiam" : "fishball", r: kikiam ? 0.38 : 0.55, w: kikiam ? 0.38 * KIKIAM_ASPECT : 0.55 })];
      stabAndSettle(g);
    }
    for (let i = 0; i < 60; i++) g.step();
    expect(g.score).toBe(50 + 2 * KIKIAM_BONUS);
    expect(g.summary().kikiams).toBe(2);
  });

  it("spears a kikiam the stick would miss on a fishball at the same offset", () => {
    const off = 0.7;
    const g = emptyGame();
    g.balls = [ball({ x: STICK_X + off })];
    stabAndSettle(g);
    expect(g.stack.length).toBe(0);
    g.balls = [ball({ x: STICK_X + off, kind: "kikiam", r: 0.38, w: 0.38 * KIKIAM_ASPECT })];
    stabAndSettle(g);
    expect(g.stack.map((p) => p.kind)).toEqual(["kikiam"]);
  });

  it("serves kikiam with a shorter golden window than fishballs", () => {
    const s = makeSchedule(hashSeed("sakto:2026-12-11"));
    const kikiam = s.filter((sp) => sp.kind === "kikiam");
    const fish = s.filter((sp) => sp.kind === "fishball");
    expect(kikiam.length).toBeGreaterThan(3);
    const early = (list: typeof s) => list.filter((sp) => sp.t > 5 && sp.t < 25);
    const avg = (list: typeof s) => list.reduce((a, sp) => a + sp.rate, 0) / list.length;
    expect(avg(early(kikiam))).toBeGreaterThan(avg(early(fish)) * 1.2);
  });

  it("counts empty stabs", () => {
    const g = emptyGame();
    stabAndSettle(g);
    stabAndSettle(g);
    expect(g.summary().whiffs).toBe(2);
  });
});

describe("whole runs", () => {
  it("ends after 60 seconds and replays exactly with the same taps", () => {
    const play = () => {
      const g = new Game(hashSeed("2026-12-25"));
      let n = 0;
      while (!g.ended && n < 10000) {
        // a simple bot: stab when a golden ball sits in the column
        const ready = g.balls.some((b) => Math.abs(b.x - STICK_X) < b.r * 0.5 && doneness(b.k) === "golden");
        if (ready && g.phase === "idle") g.tap();
        g.step();
        n++;
      }
      return g.summary();
    };
    const a = play();
    expect(a).toEqual(play());
    expect(a.score).toBeGreaterThan(0);
    expect(a.sticks.length).toBeGreaterThan(3);
  });
});

describe("restarts", () => {
  it("plays 10 runs in a row from the same seed with identical results, so nothing carries over", () => {
    const play = () => {
      const g = new Game(hashSeed("sakto:2026-12-11"));
      let n = 0;
      while (!g.ended && n < 10000) {
        if (g.phase === "idle" && n % 40 === 0) g.tap();
        g.step();
        n++;
      }
      return { summary: g.summary(), time: g.time, penalty: g.penalty };
    };
    const first = play();
    expect(first.summary.pieces).toBeGreaterThan(0);
    for (let i = 0; i < 9; i++) expect(play()).toEqual(first);
  });
});

describe("daily and share", () => {
  it("uses the Manila calendar day", () => {
    expect(manilaDate(new Date("2026-12-11T15:59:00Z"))).toBe("2026-12-11");
    expect(manilaDate(new Date("2026-12-11T16:00:00Z"))).toBe("2026-12-12");
    expect(dayNumber("2026-12-11")).toBe(1);
    expect(dayNumber("2027-01-01")).toBe(22);
  });

  it("writes one emoji per stick and no personal data", () => {
    const text = shareText(12, { score: 340, sticks: ["clean", "clean", "burnt", "raw"], bestStreak: 2, golden: 14, pieces: 20, whiffs: 3, kweks: 1, kikiams: 0 });
    expect(text).toBe("Sakto #12 · 340 · Weekend vendor\n🍢🍢🔥⚪\nBest streak ×2");
  });
});
