import { rankFor } from "./rank";
import type { RunSummary, StickResult } from "./sim";

export const GAME_NAME = "Sakto";

const STICK_EMOJI: Record<StickResult, string> = {
  clean: "🍢",
  burnt: "🔥",
  raw: "⚪",
};

/**
 * The text people paste into a group chat. No names, no link tracking, nothing personal.
 * Example:
 *   Sakto #12 · 340 · Corner regular
 *   🍢🍢🔥🍢🍢⚪🍢
 *   Best streak ×3
 */
export function shareText(day: number, run: RunSummary, url?: string): string {
  const sticks = run.sticks.length > 0 ? run.sticks.map((s) => STICK_EMOJI[s]).join("") : "🥢 (walang natuhog)";
  const lines = [`${GAME_NAME} #${day} · ${run.score} · ${rankFor(run.score)}`, sticks];
  if (run.bestStreak >= 2) lines.push(`Best streak ×${run.bestStreak}`);
  if (url) lines.push(url);
  return lines.join("\n");
}
