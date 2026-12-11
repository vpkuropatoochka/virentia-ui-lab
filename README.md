# Virentia Lab

Минимальный стенд для исследования реактивного обновления интерфейса. Одно действие меняет статус задачи и число выполненных задач. Эксперимент сравнивает задержку этого обновления в списках из 100 и 1 000 строк.

[Задачи](https://vpkuropatoochka.github.io/virentia-ui-lab/#tasks) · [Статистика](https://vpkuropatoochka.github.io/virentia-ui-lab/#history) · [Две полные серии ПР4](https://github.com/vpkuropatoochka/virentia-ui-lab/actions/runs/48779623425) · [Как повторить ПР4](#pr4)

## Демонстрация

1. Введите название задачи и включите «Ошибка следующего запроса».
2. Нажмите «Добавить», дождитесь ошибки и нажмите «Повторить».
3. Отметьте новую задачу и проверьте счётчик.
4. Во вкладке «Статистика» выберите прогон по дате и времени (МСК). Для каждого доступны медианы, парный прирост, доверительный интервал и исходные данные.

## Локальный запуск

Требуется Node.js 24.21.0 с npm.

```sh
git clone https://github.com/vpkuropatoochka/virentia-ui-lab
cd virentia-ui-lab
npm ci
npm run dev
```

- `npm run check` — проверить код с Biome.
- `npm run format` — применить форматирование и безопасные исправления.
- `npm run build` — проверить типы и собрать сайт в `dist/`.

## Повторить пилот ПР3

Для воспроизведения версии из отчёта переключитесь на тег `pr3-v1` и выполните `npm ci`. Для исследования текущего интерфейса используйте ветку `main`.

```sh
npx playwright install chromium --only-shell
npm run experiment
```

На минимальном Linux добавьте `--with-deps` к установке браузера. Драйвер сам поднимает локальный сервер, проверяет сценарий с ошибкой и запускает измерения.

- **Вход** — [конфигурация](experiment/config.json). В каждом из 10 блоков перемешаны три отдельных запуска браузера: A и A2 по 100 строк, B — 1 000 строк.
- **Серия** — 5 переключений для прогрева и 20 для измерения. Интервал начинается в обработчике и заканчивается, когда наблюдатель видит верные значения строки и счётчика в DOM.
- **Выход** — `results/raw.json` (среда и 600 отсчётов) и `results/summary.json` (медианы и интервалы). Для пересчёта текущих данных выполните `node experiment/analyze.mjs`.

## Архитектура

```mermaid
flowchart TD
    driver["Конфигурация → Playwright"] --> action["Chromium: переключение задачи"]
    action --> state["Virentia: состояние задачи"]
    state --> count["Вычисляемый счётчик"]
    state --> dom["React → DOM"]
    count --> dom
    dom --> observe["MutationObserver → raw.json"]
    observe --> summary["Парный bootstrap → summary.json"]
```

## Результаты пилота

| Среда | 100 задач, мс | 1 000 задач, мс | Парный прирост, мс | 95% ДИ, мс |
|---|---:|---:|---:|---:|
| [Apple M4 Pro](evidence/local) | 0,75 | 2,15 | +1,43 | 1,13…1,55 |
| [GitHub Actions](evidence/ci) | 0,68 | 3,43 | +2,78 | 2,60…2,95 |

Прирост — медиана десяти внутриблочных разностей B−A. Интервал получен из 10 000 bootstrap-выборок по блокам. Порог пилота 2 мс превышен на сервере. Контроль A2−A на обеих машинах укладывается в ±2 мс. Версия измеряемого кода — [7d51ede](https://github.com/vpkuropatoochka/virentia-ui-lab/commit/7d51ede). После успешной публикации CI сохраняет сырые измерения и сводку в ветке `experiment-history`. Страница статистики читает индекс `history.json` со своего сайта. Для каждой записи доступны SHA измеренного коммита, попытка запуска и исходные данные.

<a id="pr4"></a>

## ПР4. Контейнерный эксперимент

Требуются Git, Docker с Compose v2, Make и Python 3 (стандартная библиотека на хосте). Из чистой копии версии ПР4 выполните:

```sh
git clone --branch pr4-v1 https://github.com/vpkuropatoochka/virentia-ui-lab
cd virentia-ui-lab
make experiment
```

Команда собирает два образа, проверяет доступность SUT, выполняет smoke и калибровку, 10 контрольных процессов A/A (случайные группы 5 + 5), затем 10 блоков A, A2, B. Каждый новый вызов создаёт отдельный каталог results/ и заново поднимает контейнеры. Для короткой проверки используйте `PROFILE=short make experiment` (3 блока). В Actions выберите **Experiment and Pages → Run workflow → full** для двух полных серий подряд на одном runner. Push запускает короткую серию.

```mermaid
flowchart TD
    compose[Docker Compose] --> sut[SUT · Vite production preview]
    compose --> runner[Runner · Node и Chromium]
    runner -->|HTTP по сети Compose| sut
    runner --> dom[Virentia → React → DOM]
    dom --> raw[raw.json и manifest.json]
    raw --> analysis[summary.json и plots.png]
    analysis --> history[Архив и GitHub Pages]
```

- **Среда.** SUT получает 0,5 CPU и 512 МиБ, runner — 2 CPU и 2 ГиБ. Драйвер измеряется через process.cpuUsage в процентах одного ядра, отдельно от дочернего Chromium. Значение — среднее за серию действий каждого процесса. Критерий загрузки — максимум этих средних ниже 80%.
- **Анализ.** Единица анализа — медиана процесса. Для A/A до опыта — точный двусторонний перестановочный тест по всем 252 разбиениям десяти медиан. Для B−A — парная медиана, bootstrap по блокам и односторонний точный тест знаков относительно 2 мс (совпадения с порогом учитываются консервативно). Уровень значимости 0,05. Короткий профиль служит технической проверкой.
- **Файлы.** raw.json содержит метаданные и все отсчёты; manifest.json — коммит, идентификаторы образов, параметры, seed, время, хост и лимиты; summary.json — оценки и проверки; plots.png — распределения и временной порядок. Повторный запуск должен сохранить вывод при учёте интервалов и контроля шума. Абсолютные значения зависят от машины.
- **Повторный анализ.** Из корня репозитория выполните команды ниже. Они скачивают сырые измерения первой опубликованной серии и пересчитывают статистику без нового эксперимента. Для второй серии замените `full1` на `full2`.

```sh
series=48779623425-1-full1
mkdir -p "results/$series"
curl -fsSL "https://raw.githubusercontent.com/vpkuropatoochka/virentia-ui-lab/experiment-history/$series/raw.json" -o "results/$series/raw.json"
node experiment/analyze.mjs "results/$series"
```

Для этой команды требуется Node.js. Если на хосте есть только Docker, выполните вместо последней строки `docker compose run --build --rm --no-deps runner node experiment/analyze.mjs "results/$series"`. Тем же способом можно построить графики, заменив `node experiment/analyze.mjs` на `python3 experiment/figures.py`.
