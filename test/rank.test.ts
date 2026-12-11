import { describe, expect, it } from "vitest";
import { rankFor, vendorLine } from "../src/rank";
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
    expect(vendorLine(run({ pieces: 0, sticks: [] }))).toBe("The fishballs didn't even notice you.");
    expect(vendorLine(run({ sticks: ["clean", "clean", "clean"] }))).toBe("No notes.");
    expect(vendorLine(run({ whiffs: 12 }))).toBe("You stabbed more oil than fishball.");
    expect(vendorLine(run({ sticks: ["burnt", "clean", "burnt", "raw"] }))).toBe("The oil was not the problem.");
    expect(vendorLine(run({ sticks: ["raw", "raw", "clean"] }))).toBe("Some of those were still frozen.");
    expect(vendorLine(run({ sticks: ["clean", "raw", "clean", "clean", "clean", "clean", "clean"], bestStreak: 5 }))).toBe(
      "There's a line now. Bring change.",
    );
    expect(vendorLine(run({}))).toBe("Not bad. The oil's fresh again tomorrow.");
  });
});
