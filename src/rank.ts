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

/** What Manong says, by what stood out most in the run. A few lines each, so repeat players hear something new. */
export const VENDOR_LINES = {
  nothing: [
    "The fishballs didn't even notice you.",
    "You came, you saw, you speared nothing.",
    "Ordering is free, boss. Stabbing is the hard part.",
  ],
  perfect: ["No notes.", "Sakto. That's the whole review.", "Are you hiring? Asking for me."],
  whiffs: [
    "You stabbed more oil than fishball.",
    "The oil would like to file a complaint.",
    "Easy, boss. The oil didn't do anything to you.",
  ],
  burnt: [
    "The oil was not the problem.",
    "That's not golden, that's charcoal. Different business.",
    "Customers asked for fishball, not uling.",
  ],
  raw: [
    "Some of those were still frozen.",
    "Patience. It's fishball, not sashimi.",
    "Half of those are still in the freezer emotionally.",
  ],
  streak: [
    "There's a line now. Bring change.",
    "The cart across the street is taking notes.",
    "The tricycle drivers are slowing down to watch.",
  ],
  kwek: ["The kwek-kwek crowd has noticed you.", "Orange fingers. A true professional."],
  kikiam: [
    "You've got the kikiam timing down. Most people burn the first one.",
    "Kikiam respected. Kikiam rewarded.",
  ],
  empty: ["The job is five on a stick, boss.", "The stick is still empty. So is my tip jar."],
  fine: [
    "Not bad. The oil's fresh again tomorrow.",
    "Pwede na. Sauce is on the house.",
    "Solid. Don't quit your day job yet.",
  ],
} as const;

export type VendorMood = keyof typeof VENDOR_LINES;

/** What stood out most about the run, most telling thing first. */
export function vendorMood(run: RunSummary): VendorMood {
  const n = run.sticks.length;
  const burnt = run.sticks.filter((s) => s === "burnt").length;
  const raw = run.sticks.filter((s) => s === "raw").length;
  if (run.pieces === 0) return "nothing";
  if (n >= 3 && burnt === 0 && raw === 0) return "perfect";
  if (run.whiffs >= 10) return "whiffs";
  if (burnt >= 2 && burnt * 2 >= n) return "burnt";
  if (raw >= 2 && raw * 2 >= n) return "raw";
  if (run.bestStreak >= 5) return "streak";
  if (run.kweks >= 3) return "kwek";
  if (run.kikiams >= 3) return "kikiam";
  if (n === 0) return "empty";
  return "fine";
}

/** One dry line from the vendor. The same run always gets the same line. */
export function vendorLine(run: RunSummary): string {
  const lines = VENDOR_LINES[vendorMood(run)];
  return lines[(run.score + run.whiffs + run.sticks.length) % lines.length]!;
}
