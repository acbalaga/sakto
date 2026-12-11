/** The daily run follows the Manila calendar day, so everyone in the Philippines shares one oil per day. */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Day #1 is the first day of the game. Change this once at launch if the numbering should start then. */
export const EPOCH_DAY = "2026-12-11";

export function manilaDate(now: Date): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * The Filipino Christmas season: the "ber" months through Three Kings (Sept 1 to Jan 6).
 * The cart's bulbs go red and green only in this window; the rest of the year they are plain warm white.
 */
export function isChristmasSeason(date: string): boolean {
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return month >= 9 || (month === 1 && day <= 6);
}

export function dayNumber(date: string): number {
  const a = Date.parse(`${EPOCH_DAY}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  return Math.floor((b - a) / DAY_MS) + 1;
}
