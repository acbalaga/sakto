import { describe, expect, it } from "vitest";
import { MIN_SCALE, nextScale, startScale } from "../src/quality";

describe("render scale", () => {
  it("starts at the device ratio, capped at 2", () => {
    expect(startScale(3)).toBe(2);
    expect(startScale(1.5)).toBe(1.5);
    expect(startScale(0)).toBe(1);
  });
  it("keeps the scale while frames are fast", () => {
    expect(nextScale(2, 16.7)).toBe(2);
  });
  it("steps down while frames are slow, never below the floor", () => {
    let s = 2;
    for (let i = 0; i < 20; i++) s = nextScale(s, 400);
    expect(s).toBe(MIN_SCALE);
    expect(nextScale(2, 60)).toBeLessThan(2);
  });
});
