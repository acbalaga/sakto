// Lists the page main thread's long tasks in a Chrome trace and what each was doing.
// Usage: node scripts/trace-tasks.mjs <trace.json>. Diagnostic only, never fails.
import { readFileSync } from "node:fs";

const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const events = Array.isArray(raw) ? raw : raw.traceEvents ?? raw.trace?.traceEvents ?? Object.values(raw).find(Array.isArray);
if (!Array.isArray(events)) {
  console.log(`TRACE ${process.argv[2]}: no events (keys: ${Object.keys(raw).join(", ")})`);
  process.exit(0);
}
const names = events.filter((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain");
const count = (t) => events.filter((e) => e.pid === t.pid && e.tid === t.tid && (e.name === "ParseHTML" || e.name === "EvaluateScript")).length;
const main = names.sort((a, b) => count(b) - count(a))[0];
if (!main) {
  console.log("no renderer main thread found");
  process.exit(0);
}
const onMain = events.filter((e) => e.pid === main.pid && e.tid === main.tid && e.ph === "X" && e.dur);
const t0 = Math.min(...onMain.filter((e) => e.name === "ParseHTML").map((e) => e.ts));
const tops = onMain.filter((e) => /RunTask$/.test(e.name) && e.dur > 25_000);
const out = tops.map((t) => {
  const by = new Map();
  for (const e of onMain) if (e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur) by.set(e.name, (by.get(e.name) ?? 0) + e.dur);
  return `${Math.round((t.ts - t0) / 1000)} ms, ${Math.round(t.dur / 1000)} ms long: ` +
    [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n, d]) => `${n} ${Math.round(d / 1000)}`).join(" | ");
});
console.log(`TRACE long tasks on the page main thread (unthrottled; Lighthouse multiplies by 4):\n${out.join("\n") || "none"}`);
