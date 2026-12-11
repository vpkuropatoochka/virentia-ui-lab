import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import { chromium } from "playwright";
import { preview } from "vite";
import { analyze, generator } from "./analyze.mjs";

const config = JSON.parse(readFileSync("experiment/config.json"));
const profile = process.env.PROFILE ?? "full";
assert.ok(["full", "short"].includes(profile));
if (profile === "short") config.blocks = config.shortBlocks;
const out = process.env.OUT ?? "results";
const rng = generator(config.seed);
const server = process.env.TARGET_URL
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = process.env.TARGET_URL ?? server.resolvedUrls.local[0];
const raw = {
  profile,
  config,
  started: new Date().toISOString(),
  node: process.version,
  os: `${os.type()} ${os.release()}`,
  cpu: os.cpus()[0].model,
  cores: os.cpus().length,
  ramGiB: os.totalmem() / 2 ** 30,
  commit:
    process.env.GIT_COMMIT ??
    execSync("git rev-parse HEAD 2>/dev/null || echo uncommitted")
      .toString()
      .trim(),
  lockSHA256: createHash("sha256")
    .update(readFileSync("package-lock.json"))
    .digest("hex"),
  runs: [],
};
try {
  const demo = await chromium.launch();
  try {
    const page = await demo.newPage();
    await page.goto(url);
    await page.locator("#title").fill("Контроль");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Добавить" }).click();
    await page.getByRole("button", { name: "Сохранение…" }).waitFor();
    await page.getByRole("alert").waitFor();
    await page.getByRole("button", { name: "Повторить" }).click();
    await page.locator('[data-task="4"]').click();
    await page.waitForFunction(
      () => document.querySelector("#completed").textContent === "1",
    );
    raw.chromium = demo.version();
    raw.calibrationMs = await page.evaluate(async () => {
      const t = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 50));
      return performance.now() - t;
    });
    assert.ok(raw.calibrationMs >= 49 && raw.calibrationMs < 100);
  } finally {
    await demo.close();
  }
  const groups = Array.from({ length: config.aaRepetitions }, (_, i) =>
    i < config.aaRepetitions / 2 ? "X" : "Y",
  );
  for (let i = groups.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [groups[i], groups[j]] = [groups[j], groups[i]];
  }
  raw.preflight = [];
  for (const [i, label] of groups.entries())
    raw.preflight.push(await measure(i + 1, label, config.sizes.A));
  for (let block = 1; block <= config.blocks; block++) {
    const order = Object.keys(config.sizes);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const label of order) {
      raw.runs.push(await measure(block, label, config.sizes[label]));
    }
  }
  mkdirSync(out, { recursive: true });
  const summary = analyze(raw);
  for (const [name, data] of Object.entries({ raw, summary }))
    writeFileSync(`${out}/${name}.json`, `${JSON.stringify(data, null, 2)}\n`);
  if (process.env.TARGET_URL) {
    const read = (file) => readFileSync(`${out}/${file}`, "utf8").trim();
    const manifest = {
      started: raw.started,
      finished: new Date().toISOString(),
      profile,
      commit: raw.commit,
      config,
      chromium: raw.chromium,
      node: raw.node,
      cpu: raw.cpu,
      host: JSON.parse(read("host.json")),
      limits: JSON.parse(read("limits.json")),
      images: { sut: read("sut.image"), runner: read("runner.image") },
      lockSHA256: raw.lockSHA256,
      series: [...raw.preflight, ...raw.runs].map(
        ({ started, block, label, size }) => ({ started, block, label, size }),
      ),
    };
    writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
  }
  console.log(summary);
  assert.ok(
    summary.driverMaxPct < config.driverCpuLimitPct,
    "Driver CPU exceeds protocol limit",
  );
} finally {
  await server?.close();
}

async function measure(block, label, size) {
  const started = new Date().toISOString();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: config.viewport,
    });
    await page.goto(`${url}?size=${size}`);
    await page.locator(`[data-task="${size}"]`).waitFor({ state: "attached" });
    const cpu = process.cpuUsage(),
      start = performance.now();
    const ms = await page.evaluate(async ({ operations, warmup }) => {
      const row = document.querySelector('[data-task="1"]'),
        count = document.querySelector("#completed");
      const samples = [];
      for (let i = 0; i < warmup + operations; i++) {
        await new Promise(requestAnimationFrame);
        const done = i % 2 === 0;
        const latency = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            observer.disconnect();
            reject(Error("DOM invariant timeout"));
          }, 3000);
          const observer = new MutationObserver(() => {
            if (
              row.getAttribute("aria-pressed") !== String(done) ||
              Number(count.textContent) !== Number(done)
            )
              return;
            const end = performance.now();
            clearTimeout(timer);
            observer.disconnect();
            resolve(
              end -
                performance.getEntriesByName("toggle-start").at(-1).startTime,
            );
          });
          observer.observe(row, { attributes: true });
          observer.observe(count, {
            subtree: true,
            characterData: true,
            childList: true,
          });
          row.click();
        });
        if (i >= warmup) samples.push(latency);
      }
      return samples;
    }, config);
    const durationMs = performance.now() - start;
    const usage = process.cpuUsage(cpu);
    return {
      started,
      size,
      block,
      label,
      ms,
      durationMs,
      driverCpuPct: (usage.system + usage.user) / (durationMs * 10),
    };
  } finally {
    await browser.close();
  }
}
