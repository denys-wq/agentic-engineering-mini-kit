---
id: T8
title: "views/session-index.js — композиція SCR-01 (усі 5 станів)"
layer: "ui"
deps: ["T6"]
blocks: ["T7", "T9"]
acs: ["AC-02", "AC-07", "AC-10", "AC-11", "AC-12", "AC-13", "AC-14", "AC-15"]
files_hint: ["views/session-index.js", "test/session-index-view.test.js"]
owner: "maintainer"
estimate: "L"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T8 — views/session-index.js — композиція SCR-01 (усі 5 станів)

## Place in the sequence

- **Blocked by:** T6 — агрегація, фільтр, пошук, ліміт · **Blocks:** T7 — маршрут `GET /` (потребує готового рендера), T9 — `chart-tip.js` (потребує розмітки з `data-tip`) · **Wave:** 5.
- **Lane:** `views/session-index.js` — нова, не перетинається з `views/layout.js` (лише імпортує `layout`, `esc`, `icon`, `empty` звідти, за конвенцією `views/AGENTS.md`).

## Why (user story)

> **As a** розробник
> **I want** таблицю проєктів зі спарклайнами активності за той самий період
> **So that** я розумію, який проєкт зʼїдає найбільше часу й токенів
>
> — `spec.md §4, US-03, verbatim` (одна з пʼяти панелей, які ця задача складає разом) · full text: [spec.md](../spec.md)

Ця задача перетворює обʼєкт з T6 на HTML SCR-01 у всіх пʼяти станах, визначених `screens.md` —
default, порожньо (без сесій), порожньо (пошук без збігів), частково (пропущені елементи),
валідаційна нотатка (невалідний ліміт).

## Inlined context

> | State | Trigger | Components | |---|---|---|
> | default | Сесії є, тека проєктів читабельна | Shell, Page heading+summary, Stat strip, Chart
> (×2), Share bar (models-bar)+Project marks, Toolbar+Segmented links, Data table (projects)+
> Project cell+Sparkline, Data table (session list), Theme toggle, Icons, Focus ring |
> | empty — no projects/sessions | Тека відсутня/порожня, або 0 сесій за 30 днів | Shell, Page
> heading+summary, Empty state (`empty()`) |
> | empty — search no match | Пошук введено, збігів нема | Shell, Toolbar (пошук лишає введений
> текст), Empty state |
> | partial — skipped items | Є пропущені сесії/проєкти | Shell, Note (кількість, розгортається
> до імен+причини), + повний набір панелей default |
> | validation — invalid limit | `limit` поза 1–1000 або нечисловий | Shell, Note (пояснює
> фолбек), + повний набір панелей з `limit = 50` |
>
> — `screens.md §Screens, SCR-01 table, abridged` · full text: [screens.md](../screens.md)

> Loading: немає. Сторінка рендериться на сервері цілком — N/A, немає часткового/стрімінгового
> рендера, щоб показувати скелетон. Errors: page-level — помилки читання джерела не зупиняють
> сторінку: показуємо, що вдалося, і додаємо `Note` з кількістю пропущеного.
>
> — `screens.md §Screens, SCR-01 loading/error rows, verbatim` · full text: [screens.md](../screens.md)

> Theme toggle (`views/layout.js`, кнопка `data-theme-toggle`) — застосовується до всіх пʼяти
> станів однаково; ця сторінка нічого власного для теми не додає.
>
> — `screens.md §Screens, Not a separate screen state, abridged` · full text: [screens.md](../screens.md)

**Hard rule:** значення з даних (назви проєктів, назви сесій, шляхи) пропускай через `esc()`.
`body` вставляється як готовий HTML, тому екранування лежить на тому, хто його збирає.

— `.claude/rules/views.md, verbatim`

**Hard rule:** екран може використовувати лише ці компоненти (Shell, Page heading+summary, Stat
strip, Chart, Share bar, Toolbar+Segmented links, Note, Empty state, Data table+Project
cell+Sparkline, Theme toggle, Icons, Focus ring) або оголосити `NEW: <name>` з поясненням — для
цього кроку нових компонентів немає.

— `screens.md §New components, verbatim`

**Fallback:** недостатньо або суперечить коду → відкрий [screens.md](../screens.md) повністю
(вайрфрейми ASCII для кожного стану) і [docs/design-system.md](../../../design-system.md)
§Component inventory.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

(Ця задача рендерить, а не рахує — AC нижче перевіряють, що правильний **стан/вміст сторінки**
зʼявляється з готового обʼєкта T6; самі числа вже перевірені в T5/T6.)

### AC-02 / AC-12 — «пропущено» (рендер)

> …лічильник показує число, а за наведенням/розгортанням — список імен файлів і короткої
> причини; ні інтерфейс, ні лог сервера не показують фрагмент вмісту файлу чи повідомлення про
> помилку розбору.
>
> — `spec.md §5, AC-02, abridged` · full text: [spec.md](../spec.md)

### AC-07 / AC-13 — підпис сесії (рендер)

> Рядок показує зрозумілий запасний підпис «без назви · перші 8 символів id сесії», а не
> порожній чи голий UUID-рядок.
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

### AC-10 — тема без мерехтіння (регресія на новій сторінці)

> Тема відповідає системній без видимого перемикання кольорів після першого кадру; подальший
> явний вибір зберігається в цьому браузері.
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — валідаційна нотатка (рендер)

> Значення поза діапазоном чи нечисле система пояснює розробнику й повертається до дефолту 50.
>
> — `spec.md §5, AC-11, abridged` · full text: [spec.md](../spec.md)

### AC-14 — порожньо «нічого не знайдено» (рендер)

> Якщо збігів немає — показується порожній стан із поясненням «нічого не знайдено», а не порожня
> сторінка без пояснення.
>
> — `spec.md §5, AC-14, verbatim` · full text: [spec.md](../spec.md)

### AC-15 — таблиця проєктів (рендер)

> Кожен рядок показує назву проєкту (відновлений шлях, позначений як похідний), кількість сесій
> за період, суму токенів за період і спарклайн кількості сесій за днями.
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `views/session-index.js` — `sessionIndexPage({ summary, dailyCharts, modelsDistribution,
  projectsTable, sessions, skipped, searchHadNoMatch, limitNote, home, source })`: повертає
  готовий `body`-рядок, який `server.js` (T7) передає в `layout({ body, ... })`.
- [ ] гілка **empty — no projects/sessions**: якщо `summary.sessions === 0` і немає `q` —
  `empty('No sessions found in CLAUDE_HOME for the last 30 days.')`, нічого іншого не рендерити.
- [ ] гілка **empty — search no match**: `searchHadNoMatch === true` — toolbar з пошуком, що
  лишає введений рядок у полі (`value="${esc(q)}"`), і `empty('No sessions match "<q>".')`.
- [ ] гілка **partial — skipped items**: `skipped.length > 0` — `.note` з текстом «N items skipped
  (unreadable or corrupted)» і `<details>` з іменами+причинами (усі через `esc()`), далі повний
  набір панелей default.
- [ ] гілка **validation — invalid limit**: `limitNote` непорожній — `.note` з текстом нотатки,
  далі повний набір панелей з `limit = 50`, застосованим у T7.
- [ ] гілка **default**: Stat strip (`.stats`, 4 `.stat` — sessions/activeDays/turns/tokens,
  іконки `sessions`/`calendar`/`turns`/`tokens` з `icon()`), два `.chart-host` (inline SVG
  стовпчики, `data-tip` з `{title, subtitle, rows}` на кожен стовпець — для T9), `.models-bar` +
  рядки моделей (кольори `--model-0…3`/`model-other`, ADR-0005), `.table-wrap` з таблицею проєктів
  (`.project`/`.project-name`/`.project-path` + `.mark`/`.mark-N`, `.spark` спарклайн, `data-label`
  на кожній `td` для вузького екрана), `.table-wrap` з таблицею сесій (`.id` моно-обрізання +
  `title` з повним значенням, підпис підпису за пріоритетом T6).
- [ ] жодне значення з `summary`/`projectsTable`/`sessions` не йде в HTML без `esc()`, крім
  попередньо згенерованих числел (`esc()` і для чисел не шкодить — не обов'язково, але дозволено).

## Edge cases

| Case | Behaviour |
|---|---|
| `summary.sessions === 0`, `q` задано, порожній результат | показати **search no match**, не **no projects/sessions** |
| `skipped.length > 0` одночасно з `searchHadNoMatch` | Note про пропущене + empty-search, обидва видимі (не взаємовиключні) |
| Назва проєкту містить `<`/`&` (екзотичний шлях) | `esc()` рятує від розбитої розмітки |
| `projectsTable` порожній, але `sessions` не порожній | таблиця проєктів не рендериться взагалі (а не порожній `<table>`) |

## Definition of Done

- [ ] `test/session-index-view.test.js`: по одному тесту на кожен з пʼяти станів SCR-01 (HTML
  містить очікуваний текст/клас), плюс один тест на `esc()` escaping назви проєкту з `<script>` у
  шляху (XSS-подібний регрес).
- [ ] `test/skeleton.test.js` лишається зеленим: `<title>`, CSP-заголовок, порядок `theme.js`
  перед стилем і наявність `data-theme-toggle` (AC-10) — без змін, бо все це йде через `layout()`,
  який ця задача не чіпає.
- [ ] `npm run verify` зелений.
- [ ] жодного нового класу в `public/style.css` — усі використані класи вже існують в інвентарі
  (`docs/design-system.md` §Component inventory); якщо чогось не вистачає, задача зупиняється і
  це рішення людини, а не мовчазне додавання.
