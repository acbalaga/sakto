import type { RunSummary } from "./sim";

/** Titles up the street-food ladder. The first one whose floor the score reaches, from the top. */
export const RANKS: readonly { floor: number; title: string }[] = [
  { floor: 1500, title: "Barangay legend" },
  { floor: 1000, title: "Fishball franchisor" },
  { floor: 650, title: "Kariton owner" },
  { floor: 350, title: "Corner regular" },
  { floor: 150, title: "Weekend vendor" },
  { floor: 0, title: "Stick holder" },
];

export function rankFor(score: number): string {
  return (RANKS.find((r) => score >= r.floor) ?? RANKS[RANKS.length - 1]!).title;
}

/** One dry line from the vendor about how the run went. Most telling thing first. */
export function vendorLine(run: RunSummary): string {
  const n = run.sticks.length;
  const burnt = run.sticks.filter((s) => s === "burnt").length;
  const raw = run.sticks.filter((s) => s === "raw").length;
  if (run.pieces === 0) return "The fishballs didn't even notice you.";
  if (n >= 3 && burnt === 0 && raw === 0) return "No notes.";
  if (run.whiffs >= 10) return "You stabbed more oil than fishball.";
  if (burnt >= 2 && burnt * 2 >= n) return "The oil was not the problem.";
  if (raw >= 2 && raw * 2 >= n) return "Some of those were still frozen.";
  if (run.bestStreak >= 5) return "There's a line now. Bring change.";
  if (run.kweks >= 3) return "The kwek-kwek crowd has noticed you.";
  if (run.kikiams >= 3) return "You've got the kikiam timing down. Most people burn the first one.";
  if (n === 0) return "The job is five on a stick, boss.";
  return "Not bad. The oil's fresh again tomorrow.";
}
