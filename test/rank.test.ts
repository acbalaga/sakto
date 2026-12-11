import { describe, expect, it } from "vitest";
import { VENDOR_LINES, rankFor, vendorLine, vendorMood } from "../src/rank";
import type { RunSummary } from "../src/sim";

const run = (over: Partial<RunSummary>): RunSummary => ({
  score: 300,
  sticks: ["clean", "raw", "clean"],
  bestStreak: 1,
  golden: 12,
  pieces: 15,
  whiffs: 2,
  kweks: 0,
  kikiams: 0,
  ...over,
});

describe("rank", () => {
  it("climbs with the score", () => {
    expect(rankFor(0)).toBe("Stick holder");
    expect(rankFor(149)).toBe("Stick holder");
    expect(rankFor(150)).toBe("Weekend vendor");
    expect(rankFor(700)).toBe("Kariton owner");
    expect(rankFor(99999)).toBe("Barangay legend");
  });
});

describe("vendor line", () => {
  it("picks the most telling thing about the run", () => {
    const mood = (over: Partial<RunSummary>) => vendorMood(run(over));
    expect(mood({ pieces: 0, sticks: [] })).toBe("nothing");
    expect(mood({ sticks: ["clean", "clean", "clean"] })).toBe("perfect");
    expect(mood({ whiffs: 12 })).toBe("whiffs");
    expect(mood({ sticks: ["burnt", "clean", "burnt", "raw"] })).toBe("burnt");
    expect(mood({ sticks: ["raw", "raw", "clean"] })).toBe("raw");
    expect(mood({ sticks: ["clean", "raw", "clean", "clean", "clean", "clean", "clean"], bestStreak: 5 })).toBe("streak");
    expect(mood({ kweks: 3 })).toBe("kwek");
    expect(mood({ kikiams: 3 })).toBe("kikiam");
    expect(mood({ sticks: [] })).toBe("empty");
    expect(mood({})).toBe("fine");
  });

  it("says a line from that mood, the same one every time for the same run", () => {
    const r = run({ whiffs: 12 });
    expect(VENDOR_LINES.whiffs).toContain(vendorLine(r));
    expect(vendorLine(r)).toBe(vendorLine({ ...r }));
  });

  it("varies the line between runs", () => {
    const seen = new Set([0, 1, 2, 3, 4, 5].map((k) => vendorLine(run({ score: 300 + k }))));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("keeps every line short, with no em dashes", () => {
    for (const line of Object.values(VENDOR_LINES).flat()) {
      expect(line.length).toBeLessThanOrEqual(70);
      expect(line).not.toMatch(/\u2014/);
    }
  });
});
