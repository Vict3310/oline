import { mkdir, writeFile } from "node:fs/promises";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";

const url = process.env.PERF_URL ?? "http://localhost:3000";
const minimum = Number(process.env.PERF_MIN ?? 90);
const chrome = await launch({
  chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
});

async function runOnce() {
  const result = await lighthouse(url, {
    port: chrome.port,
    output: "json",
    logLevel: "error",
    onlyCategories: ["performance", "accessibility"],
    formFactor: "mobile",
    screenEmulation: {
      mobile: true,
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      disabled: false,
    },
  });

  if (!result) throw new Error("Lighthouse returned no result.");

  return {
    report: result.report,
    scores: {
      performance: Math.round((result.lhr.categories.performance?.score ?? 0) * 100),
      accessibility: Math.round((result.lhr.categories.accessibility?.score ?? 0) * 100),
    },
    metrics: {
      lcp: result.lhr.audits["largest-contentful-paint"]?.displayValue,
      cls: result.lhr.audits["cumulative-layout-shift"]?.displayValue,
      tbt: result.lhr.audits["total-blocking-time"]?.displayValue,
      fcp: result.lhr.audits["first-contentful-paint"]?.displayValue,
      speedIndex: result.lhr.audits["speed-index"]?.displayValue,
    },
  };
}

try {
  // A single lab run on a busy machine is noisy. Three runs with a median is
  // the number the performance gate should judge.
  const runs = [await runOnce(), await runOnce(), await runOnce()];
  const byPerformance = [...runs].sort((a, b) => a.scores.performance - b.scores.performance);
  const median = byPerformance[1] ?? byPerformance[0];

  await mkdir("test-results", { recursive: true });
  await writeFile("test-results/lighthouse-mobile.json", median.report);
  console.log(
    JSON.stringify(
      {
        url,
        runs: runs.map((run) => run.scores),
        median: median.scores,
        metrics: median.metrics,
      },
      null,
      2,
    ),
  );

  if (median.scores.performance < minimum) {
    console.error(`Median performance ${median.scores.performance} is below the required ${minimum}.`);
    process.exitCode = 1;
  }
} finally {
  await chrome.kill();
}
