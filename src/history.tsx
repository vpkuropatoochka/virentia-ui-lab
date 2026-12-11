import { useEffect, useState } from "react";
import ciRaw from "../evidence/ci/raw.json";
import ci from "../evidence/ci/summary.json";
import localRaw from "../evidence/local/raw.json";
import local from "../evidence/local/summary.json";

const repository = "https://github.com/vpkuropatoochka/virentia-ui-lab";
const pilots = [
  {
    id: "local",
    name: "Apple M4 Pro",
    ...localRaw,
    summary: local,
    runId: "",
    attempt: "",
    source: `${repository}/tree/pr3-v1/evidence/local`,
  },
  {
    id: "48766944384-1",
    name: "GitHub Actions",
    ...ciRaw,
    summary: ci,
    runId: "48766944384",
    attempt: "1",
    source: `${repository}/tree/pr3-v1/evidence/ci`,
  },
];
type Measurement = Pick<
  (typeof pilots)[number],
  | "id"
  | "name"
  | "started"
  | "commit"
  | "cpu"
  | "config"
  | "summary"
  | "runId"
  | "attempt"
  | "source"
> & {
  profile?: string;
  summary: typeof ci & {
    thresholdSignP?: number;
    preflight?: { permutationP: number; iqrMs: number };
    driverMaxPct?: number;
  };
};
function profileLabel(profile?: string) {
  return profile === "full"
    ? "ПР4 — полный"
    : profile === "short"
      ? "ПР4 — сокращённый"
      : "ПР3";
}
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  dateStyle: "short",
  timeStyle: "medium",
});
const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const format = (n: number) => number.format(Math.round(n * 1000) / 1000);
export function History() {
  const [runs, setRuns] = useState<Measurement[]>([pilots[1], pilots[0]]);
  const [selected, setSelected] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch(new URL("history.json", document.baseURI), {
        signal: controller.signal,
        cache: "no-cache",
      });
      if (!response.ok) throw Error("History unavailable");
      const history: Measurement[] = await response.json();
      const entries = new Map(
        [...pilots, ...history].map((run) => [run.id, run]),
      );
      setRuns(
        [...entries.values()].sort(
          (a, b) => Date.parse(b.started) - Date.parse(a.started),
        ),
      );
    }
    load().catch(() => {
      if (!controller.signal.aborted) setUnavailable(true);
    });
    return () => controller.abort();
  }, []);
  const run = runs.find((item) => item.id === selected) ?? runs[0];
  const { name, summary } = run;
  const { A, B } = summary.medianMs;
  return (
    <>
      <header>
        <h1>
          Статистика<span>.</span>
        </h1>
        <p>История измерений · московское время</p>
      </header>
      <label htmlFor="run">Выберите прогон</label>
      <select
        id="run"
        value={run.id}
        onChange={(event) => setSelected(event.target.value)}
      >
        {runs.map((run) => (
          <option key={run.id} value={run.id}>
            {dateFormat.format(new Date(run.started))} ·{" "}
            {profileLabel(run.profile)} · {run.name} · {run.commit.slice(0, 7)}
          </option>
        ))}
      </select>
      {unavailable && (
        <p role="status">
          Полный архив недоступен. Показаны сохранённые прогоны пилота.
        </p>
      )}
      <article>
        <h2>Задержка обновления DOM</h2>
        <p>
          {profileLabel(run.profile)} · {name} · {run.config.blocks} блоков ·
          медианы, мс
        </p>
        <p>
          Версия стенда —{" "}
          <a href={`${repository}/commit/${run.commit}`}>
            <code>{run.commit.slice(0, 7)}</code>
          </a>
          .{" "}
          {run.runId && (
            <a
              href={
                repository +
                "/actions/runs/" +
                run.runId +
                "/attempts/" +
                run.attempt
              }
            >
              Запуск {run.runId}, попытка {run.attempt} ↗
            </a>
          )}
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
          Порог пилота — {run.config.thresholdMs} мс.{" "}
          {summary.BA.ci95[0] > run.config.thresholdMs
            ? "Доверительный интервал целиком выше порога."
            : summary.BA.ci95[1] < run.config.thresholdMs
              ? "Доверительный интервал целиком ниже порога."
              : "Интервал включает порог."}
        </p>
        {summary.preflight && (
          <p>
            Проверка A/A (5 + 5): p = {format(summary.preflight.permutationP)}.
            Шум (IQR): {format(summary.preflight.iqrMs)} мс. CPU драйвера:{" "}
            {format(summary.driverMaxPct ?? 0)}%.{" "}
            {run.profile === "full" && (
              <>
                Односторонний тест порога: p ={" "}
                {summary.thresholdSignP?.toPrecision(3)}.
              </>
            )}
          </p>
        )}
        {run.profile && run.profile !== "pr3" && (
          <p>
            <a href={`${run.source.replace("/tree/", "/blob/")}/plots.png`}>
              Графики распределения и стабильности ↗
            </a>
          </p>
        )}
        <a href={run.source}>Исходные измерения ↗</a>
      </article>
    </>
  );
}
