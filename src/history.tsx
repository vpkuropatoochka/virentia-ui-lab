import { useState } from "react";
import ciRaw from "../evidence/ci/raw.json";
import ci from "../evidence/ci/summary.json";
import localRaw from "../evidence/local/raw.json";
import local from "../evidence/local/summary.json";

const archive = [
  { name: "Apple M4 Pro", raw: localRaw, summary: local, folder: "local" },
  { name: "GitHub Actions", raw: ciRaw, summary: ci, folder: "ci" },
];
const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const format = (n: number) => number.format(Math.round(n * 1000) / 1000);
export function History() {
  const [index, setIndex] = useState(0);
  const { name, raw, summary, folder } = archive[index];
  const { A, B } = summary.medianMs;
  return (
    <>
      <header>
        <h1>
          Статистика<span>.</span>
        </h1>
        <p>Архив контрольных измерений ПР3 · версия pr3-v1</p>
      </header>
      <label htmlFor="run">Выберите прогон</label>
      <select
        id="run"
        value={index}
        onChange={(event) => setIndex(Number(event.target.value))}
      >
        {archive.map((run, i) => (
          <option key={run.folder} value={i}>
            {run.name} ·{" "}
            {new Date(run.raw.started).toLocaleDateString("ru-RU", {
              timeZone: "Europe/Moscow",
            })}
          </option>
        ))}
      </select>
      <article>
        <h2>Задержка обновления DOM</h2>
        <p>
          {name} · {raw.config.blocks} блоков · медианы, мс
        </p>
        {[
          [100, A],
          [1000, B],
        ].map(([size, value]) => (
          <div className="bar" key={size}>
            <span>{size} задач</span>
            <strong>{format(value)} мс</strong>
            <div>
              <b style={{ width: `${(100 * value) / Math.max(A, B)}%` }} />
            </div>
          </div>
        ))}
        <dl>
          <div>
            <dt>Парный прирост</dt>
            <dd>{format(summary.BA.deltaMs)} мс</dd>
          </div>
          <div>
            <dt>95% доверительный интервал</dt>
            <dd>{summary.BA.ci95.map(format).join(" … ")} мс</dd>
          </div>
          <div>
            <dt>Контроль A/A</dt>
            <dd>{format(summary.AA.deltaMs)} мс</dd>
          </div>
        </dl>
        <p>
          Порог пилота — {raw.config.thresholdMs} мс.{" "}
          {summary.BA.ci95[0] > raw.config.thresholdMs
            ? "Доверительный интервал целиком выше порога."
            : summary.BA.ci95[1] < raw.config.thresholdMs
              ? "Доверительный интервал целиком ниже порога."
              : "Интервал включает порог."}
        </p>
        <a
          href={
            "https://github.com/vpkuropatoochka/virentia-ui-lab/tree/pr3-v1/evidence/" +
            folder
          }
        >
          Исходные измерения ↗
        </a>
      </article>
    </>
  );
}
