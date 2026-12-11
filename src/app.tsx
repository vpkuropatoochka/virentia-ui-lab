import {
  computed,
  effect,
  event,
  reaction,
  scope,
  store,
} from "@virentia/core";
import { ScopeProvider, useUnit } from "@virentia/react";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { History } from "./history";
import "./style.css";

function createTask(id: number, title: string) {
  const done = store(false);
  const toggle = event<void>();
  reaction({
    on: toggle,
    run() {
      done.value = !done.value;
    },
  });
  return { id, title, done, toggle };
}

const requested = Number(new URLSearchParams(location.search).get("size"));
const size = [100, 1000].includes(requested) ? requested : 3;
const tasks = store(
  Array.from({ length: size }, (_, i) => createTask(i + 1, `Задача ${i + 1}`)),
);
const completed = computed(
  () => tasks.value.filter((task) => task.done.value).length,
);
const save = effect(
  async ({ title, fail }: { title: string; fail: boolean }) => {
    await new Promise((resolve) => setTimeout(resolve, 450));
    if (fail) throw new Error("Не удалось сохранить задачу.");
    return title;
  },
);
reaction({
  on: save.doneData,
  run(title) {
    tasks.value = [...tasks.value, createTask(tasks.value.length + 1, title)];
  },
});

function Row({ task }: { task: ReturnType<typeof createTask> }) {
  const done = useUnit(task.done);
  const toggle = useUnit(task.toggle);
  return (
    <li>
      <button
        type="button"
        className="row"
        data-task={task.id}
        aria-pressed={done}
        onClick={() => {
          performance.clearMarks("toggle-start");
          performance.mark("toggle-start");
          void toggle();
        }}
      >
        <span aria-hidden="true">{done ? "✓" : "○"}</span>
        {task.title}
      </button>
    </li>
  );
}

function App() {
  const list = useUnit(tasks);
  const count = useUnit(completed);
  const pending = useUnit(save.pending);
  const submit = useUnit(save);
  const [title, setTitle] = useState("");
  const [fail, setFail] = useState(false);
  const [error, setError] = useState("");
  async function add() {
    if (!title.trim() || pending) return;
    setError("");
    try {
      await submit({ title: title.trim(), fail });
      setTitle("");
    } catch {
      setError("Не удалось сохранить задачу. Повторите попытку.");
    } finally {
      setFail(false);
    }
  }
  return (
    <>
      <header>
        <h1>
          Список задач<span>.</span>
        </h1>
        <p>Добавление и обновление задач в реактивной модели Virentia.</p>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label htmlFor="title">Новая задача</label>
        <div className="entry">
          <input
            placeholder="Название задачи"
            id="title"
            value={title}
            disabled={pending}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" disabled={pending || !title.trim()}>
            {pending ? "Сохранение…" : error ? "Повторить" : "Добавить"}
          </button>
        </div>
        <label>
          <input
            type="checkbox"
            checked={fail}
            disabled={pending}
            onChange={(e) => setFail(e.target.checked)}
          />{" "}
          Ошибка следующего запроса
        </label>
        {error && <p role="alert">{error}</p>}
      </form>
      <h2>
        Список{" "}
        <small>
          Выполнено <output id="completed">{count}</output> из {list.length}
        </small>
      </h2>
      <ul>
        {list.map((task) => (
          <Row key={task.id} task={task} />
        ))}
      </ul>
    </>
  );
}
function Lab() {
  const [history, setHistory] = useState(location.hash === "#history");
  useEffect(() => {
    const navigate = () => setHistory(location.hash === "#history");
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  return (
    <>
      <nav aria-label="Страницы стенда">
        <strong>
          Virentia <i>Lab</i>
        </strong>
        <div>
          <a href="#tasks" aria-current={!history ? "page" : undefined}>
            Задачи
          </a>
          <a href="#history" aria-current={history ? "page" : undefined}>
            Статистика
          </a>
        </div>
      </nav>
      <div hidden={history}>
        <App />
      </div>
      {history && <History />}
      <footer>
        <a href="https://github.com/vpkuropatoochka/virentia-ui-lab">
          Исходный код ↗
        </a>
      </footer>
    </>
  );
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <ScopeProvider scope={scope()}>
      <Lab />
    </ScopeProvider>,
  );
