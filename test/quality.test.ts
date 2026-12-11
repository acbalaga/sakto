import { describe, expect, it } from "vitest";
import { MIN_SCALE, SpeedMeter, nextScale, startScale } from "../src/quality";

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

describe("speed meter", () => {
  it("stays fast on a fast device", () => {
    const m = new SpeedMeter();
    let checks = 0;
    for (let i = 0; i < 61; i++) if (m.sample(16.7)) checks++;
    expect(checks).toBe(3);
    expect(nextScale(2, m.avg)).toBe(2);
  });
  it("calls for a lower scale within a few frames when every frame takes seconds", () => {
    const m = new SpeedMeter();
    m.sample(2000); // skipped: first frame after a reset
    expect(m.sample(2000)).toBe(false);
    expect(m.sample(2000)).toBe(true);
    expect(nextScale(2, m.avg)).toBeLessThan(2);
  });
  it("ignores the frame right after a pause", () => {
    const m = new SpeedMeter();
    for (let i = 0; i < 5; i++) m.sample(16.7);
    m.reset();
    m.sample(30_000); // the gap that includes the pause
    expect(m.avg).toBeCloseTo(16.7);
  });
});
