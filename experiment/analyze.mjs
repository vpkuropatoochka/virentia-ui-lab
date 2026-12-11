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
  return {
    medianMs: Object.fromEntries(
      Object.keys(raw.config.sizes).map((key) => [key, median(series(key))]),
    ),
    AA: compare("A2"),
    BA: compare("B"),
  };
}
if (process.argv[1]?.endsWith("/analyze.mjs")) {
  const summary = analyze(JSON.parse(readFileSync("results/raw.json")));
  writeFileSync("results/summary.json", JSON.stringify(summary, null, 2));
  console.log(summary);
}
