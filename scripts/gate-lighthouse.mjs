// Reads a Lighthouse JSON report and checks Fred's base gate lines:
// mobile Performance >= 90, Accessibility >= 90, LCP < 2.5 s on simulated slow 4G.
import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2] ?? "test-results/gate/lighthouse.report.json";
const lhr = JSON.parse(readFileSync(file, "utf8"));
const score = (id) => Math.round((lhr.categories[id]?.score ?? 0) * 100);
const result = {
  lighthouse: lhr.lighthouseVersion,
  url: lhr.finalDisplayedUrl,
  formFactor: lhr.configSettings.formFactor,
  throttling: lhr.configSettings.throttlingMethod,
  rttMs: lhr.configSettings.throttling.rttMs,
  throughputKbps: lhr.configSettings.throttling.throughputKbps,
  cpuSlowdown: lhr.configSettings.throttling.cpuSlowdownMultiplier,
  performance: score("performance"),
  accessibility: score("accessibility"),
  lcpMs: Math.round(lhr.audits["largest-contentful-paint"].numericValue),
  failingAccessibilityAudits: Object.values(lhr.audits)
    .filter((a) => lhr.categories.accessibility.auditRefs.some((r) => r.id === a.id && r.weight > 0) && a.score !== null && a.score < 1)
    .map((a) => a.id),
  fcpMs: Math.round(lhr.audits["first-contentful-paint"].numericValue),
  tbtMs: Math.round(lhr.audits["total-blocking-time"].numericValue),
  speedIndexMs: Math.round(lhr.audits["speed-index"].numericValue),
  cls: lhr.audits["cumulative-layout-shift"].numericValue,
  metricScores: Object.fromEntries(
    lhr.categories.performance.auditRefs.filter((r) => r.weight > 0).map((r) => [r.id, lhr.audits[r.id].score]),
  ),
  mainThread: (lhr.audits["mainthread-work-breakdown"]?.details?.items ?? []).map((i) => [i.groupLabel ?? i.group, Math.round(i.duration)]),
  bootup: (lhr.audits["bootup-time"]?.details?.items ?? []).slice(0, 5).map((i) => [i.url, Math.round(i.total), Math.round(i.scripting)]),
  longTasks: (lhr.audits["long-tasks"]?.details?.items ?? []).slice(0, 8).map((i) => [i.url, Math.round(i.startTime), Math.round(i.duration)]),
  consoleErrors: lhr.audits["errors-in-console"]?.details?.items?.map((i) => i.description) ?? [],
};
writeFileSync(file.replace(/report\.json$/, "summary.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
const fails = [];
if (result.formFactor !== "mobile") fails.push("not a mobile run");
if (result.performance < 90) fails.push(`performance ${result.performance} < 90`);
if (result.accessibility < 90) fails.push(`accessibility ${result.accessibility} < 90`);
if (result.lcpMs >= 2500) fails.push(`LCP ${result.lcpMs} ms >= 2500`);
if (fails.length) {
  console.error(`Lighthouse gate failed: ${fails.join("; ")}`);
  process.exit(1);
}
