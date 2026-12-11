import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [directory, output] = process.argv.slice(2);
const runs = readdirSync(directory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^\d+-\d+$/.test(entry.name))
  .map(({ name }) => {
    const [runId, attempt] = name.split("-");
    const read = (file) =>
      JSON.parse(readFileSync(join(directory, name, file), "utf8"));
    const { started, commit, config, cpu } = read("raw.json");
    return {
      id: name,
      runId,
      attempt,
      name: "GitHub Actions",
      started,
      commit,
      config,
      cpu,
      summary: read("summary.json"),
      source:
        "https://github.com/vpkuropatoochka/virentia-ui-lab/tree/experiment-history/" +
        name,
    };
  });
runs.sort((a, b) => Date.parse(b.started) - Date.parse(a.started));
writeFileSync(output, `${JSON.stringify(runs)}\n`);
