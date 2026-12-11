import { describe, expect, it } from "vitest";
import { MIN_SCALE, countsTowardSpeed, nextScale, startScale } from "../src/quality";

describe("render scale", () => {
  it("starts at the device ratio, capped at 2", () => {
    expect(startScale(3)).toBe(2);
    expect(startScale(1.5)).toBe(1.5);
    expect(startScale(0)).toBe(1);
  });
  it("keeps the scale while frames are fast", () => {
    expect(nextScale(2, 16.7)).toBe(2);
  });
  it("only counts frames from a visible run, and not stalls", () => {
    expect(countsTowardSpeed(true, false, 40)).toBe(true);
    // Result screen with the share sheet open: the browser throttles frames on purpose.
    expect(countsTowardSpeed(false, false, 40)).toBe(false);
    expect(countsTowardSpeed(true, true, 40)).toBe(false);
    expect(countsTowardSpeed(true, false, 1500)).toBe(false);
    // Software rendering can take several hundred ms a frame; that must still count so the scale drops.
    expect(countsTowardSpeed(true, false, 400)).toBe(true);
  });
  it("steps down while frames are slow, never below the floor", () => {
    let s = 2;
    for (let i = 0; i < 20; i++) s = nextScale(s, 400);
    expect(s).toBe(MIN_SCALE);
    expect(nextScale(2, 60)).toBeLessThan(2);
  });
});
