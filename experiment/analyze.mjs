import { readFileSync, writeFileSync } from "node:fs";
export const median = (xs) => {
  const values = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2;
};
export function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
export function analyze(raw) {
  const rng = generator(raw.config.seed);
  const series = (label) =>
    Array.from({ length: raw.config.blocks }, (_, i) => {
      const matches = raw.runs.filter(
        (run) => run.block === i + 1 && run.label === label,
      );
      if (
        matches.length !== 1 ||
        matches[0].ms.length !== raw.config.operations ||
        !matches[0].ms.every(Number.isFinite)
      )
        throw Error(
          `Incomplete or duplicate series: ${label} / block ${i + 1}`,
        );
      return median(matches[0].ms);
    });
  function compare(label) {
    const baseline = series("A");
    const differences = series(label).map((value, i) => value - baseline[i]);
    const bootstrap = Array.from({ length: raw.config.bootstrap }, () =>
      median(
        differences.map(
          () => differences[Math.floor(rng() * differences.length)],
        ),
      ),
    ).sort((a, b) => a - b);
    return {
      deltaMs: median(differences),
      ci95: [
        bootstrap[Math.floor(0.025 * bootstrap.length)],
        bootstrap[Math.floor(0.975 * bootstrap.length)],
      ],
    };
  }
  const summary = {
    medianMs: Object.fromEntries(
      Object.keys(raw.config.sizes).map((key) => [key, median(series(key))]),
    ),
    AA: compare("A2"),
    BA: compare("B"),
  };
  if (!raw.preflight) return summary;
  const sorted = (xs) => [...xs].sort((a, b) => a - b);
  const quantile = (xs, q) => {
    const a = sorted(xs);
    const t = (a.length - 1) * q;
    const i = Math.floor(t);
    return a[i] + (a[Math.ceil(t)] - a[i]) * (t - i);
  };
  summary.quartiles = Object.fromEntries(
    Object.keys(raw.config.sizes).map((label) => [
      label,
      [quantile(series(label), 0.25), quantile(series(label), 0.75)],
    ]),
  );
  const differences = series("B").map((b, i) => b - series("A")[i]);
  const successes = differences.filter(
    (d) => d > raw.config.thresholdMs,
  ).length;
  const n = differences.length;
  let combinations = 1,
    tail = 0;
  for (let k = 0; k <= n; k++) {
    if (k >= successes) tail += combinations;
    combinations *= (n - k) / (k + 1);
  }
  summary.thresholdSignP = tail / 2 ** n;
  const control = raw.preflight.map((r) => median(r.ms));
  const x = raw.preflight
    .filter((r) => r.label === "X")
    .map((r) => median(r.ms));
  const y = raw.preflight
    .filter((r) => r.label === "Y")
    .map((r) => median(r.ms));
  const observed = median(y) - median(x);
  let extreme = 0,
    total = 0;
  for (let mask = 0; mask < 2 ** control.length; mask++) {
    const left = [],
      right = [];
    for (const [i, v] of control.entries())
      (mask & (1 << i) ? left : right).push(v);
    if (left.length !== x.length) continue;
    total++;
    if (Math.abs(median(left) - median(right)) >= Math.abs(observed) - 1e-12)
      extreme++;
  }
  summary.preflight = {
    differenceMs: observed,
    permutationP: extreme / total,
    iqrMs: quantile(control, 0.75) - quantile(control, 0.25),
  };
  summary.driverMaxPct = Math.max(
    ...[...raw.runs, ...raw.preflight].map((r) => r.driverCpuPct),
  );
  return summary;
}
if (process.argv[1]?.endsWith("/analyze.mjs")) {
  const summary = analyze(
    JSON.parse(readFileSync(`${process.argv[2] ?? "results"}/raw.json`)),
  );
  writeFileSync(
    `${process.argv[2] ?? "results"}/summary.json`,
    JSON.stringify(summary, null, 2),
  );
  console.log(summary);
}
