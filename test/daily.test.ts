import { describe, expect, it } from "vitest";
import { isChristmasSeason } from "../src/daily";

describe("isChristmasSeason", () => {
  it("runs from the first ber month to Three Kings", () => {
    expect(isChristmasSeason("2026-09-01")).toBe(true);
    expect(isChristmasSeason("2026-12-25")).toBe(true);
    expect(isChristmasSeason("2027-01-06")).toBe(true);
  });
  it("is off the rest of the year", () => {
    expect(isChristmasSeason("2027-01-07")).toBe(false);
    expect(isChristmasSeason("2027-05-15")).toBe(false);
    expect(isChristmasSeason("2027-08-31")).toBe(false);
  });
});
