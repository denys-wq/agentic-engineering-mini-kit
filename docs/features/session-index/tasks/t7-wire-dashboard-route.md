---
id: T7
title: "Маршрут GET / у server.js — query-параметри й композиція"
layer: "ports"
deps: ["T6", "T8"]
blocks: ["T10", "T11"]
acs: ["AC-11"]
files_hint: ["server.js", "test/session-index-route.test.js"]
owner: "maintainer"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T7 — Маршрут GET / у server.js — query-параметри й композиція

## Place in the sequence

- **Blocked by:** T6 — агрегація/фільтр, T8 — `views/session-index.js` · **Blocks:** T10 — бенчмарк, T11 — крос-панельні приймальні тести · **Wave:** 6, разом з T9 (обидва чекають на T8).
- **Lane:** `server.js` — власна лінія, нічого не ділить із T2–T6/T8/T9.

## Why (user story)

> **As a** розробник
> **I want** таблицю проєктів зі спарклайнами активності за той самий період
> **So that** я розумію, який проєкт зʼїдає найбільше часу й токенів
>
> — `spec.md §4, US-03, verbatim` (вузол, що звʼязує всі панелі в один `GET /`) · full text: [spec.md](../spec.md)

Ця задача замінює нинішній `server.js:17-24` (`layout` з `empty('No slice is wired up yet.')`) на
реальний маршрут, що читає query-параметри, кличе pipeline T6 і композицію T8, і повертає готову
сторінку.

## Inlined context

> Один SSR-контейнер, строгий CSP, стан у query-string — дашборд це один Express-процес, що
> рендерить готовий HTML; немає окремого API, немає SPA.
>
> — `sad.md §4, п.1, abridged` · full text: [sad.md](../sad.md)

> Параметр ліміту менше 1 або нечисловий → пояснити розробнику і повернутися до дефолту 50
> (AC-11); параметр ліміту понад 1000 → мовчки обрізати до стелі 1000, без повідомлення (AC-11);
> параметр ліміту валідний або відсутній → використати задане значення або дефолт 50 (AC-11).
>
> — `sad.md §6, Critical flow 3, alt-гілки ліміту, abridged` · full text: [sad.md](../sad.md)

> `GET / з query (project?, q?, limit?)` → `server.js` звертається до `lib/claude` за фактами
> сесій, до `lib/store.js` за власними назвами, і передає зібрані дані у
> `views/session-index.js` для рендеру.
>
> — `sad.md §5, C4 Container Rel, abridged` · full text: [sad.md](../sad.md)

**Hard rule:** запис у `CLAUDE_HOME` заборонений повністю; маршрут лише читає через T2/T4/T5/T6.

— `AGENTS.md §Межі, abridged`

**Fallback:** недостатньо або суперечить коду → відкрий [sad.md](../sad.md) §6 Critical flow 1 і
Critical flow 3 повністю.

## Data delta

No DB changes.

## API contract

Internal — no API surface (сторінка, не JSON API; query-параметри вже повністю описані в
`spec.md` §5 AC-05/AC-11/AC-14, не дублюються окремим контрактом — `contracts/api-sync-report.md`
self-skip).

## Acceptance criteria

### AC-11 — happy path (порядок і обмеження переліку)

> **Given** у межах поточних 30 днів (і, якщо застосовано, фільтра за проєктом чи пошуку)
> кількість сесій перевищує типовий ліміт
> **When** розробник переглядає перелік сесій
> **Then** перелік сортується за часом останньої зміни файлу (найновіші перші) і обрізається до
> типових 50 записів; розробник може задати інше значення явним параметром у діапазоні 1–1000 —
> значення поза діапазоном чи нечисле система пояснює розробнику й повертається до дефолту 50, а
> значення понад 1000 мовчки обрізається до стелі 1000 без повідомлення про помилку
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `server.js` — замінити тіло `app.get('/', ...)` (нині `server.js:17-24`): прочитати
  `req.query.project`, `req.query.q`, `req.query.limit`.
- [ ] валідація `limit`: `Number(limit)` не ціле/`NaN`/`< 1` → `{ value: 50, note: 'limit "<raw>"
  is not valid — showing default 50' }`; `> 1000` → `{ value: 1000, note: null }` (мовчки);
  валідне 1–1000 або відсутнє → `{ value: limit ?? 50, note: null }` (AC-11, три гілки).
- [ ] викликати `listSessionFiles(projectsDir())` (T2) → `readLabels()` (T4) → побудувати
  `sessionFacts` (T5) для кожного файлу → `aggregate({ files, labels, project, q, limit: value,
  now: new Date() })` (T6).
- [ ] передати результат і `note` у `views/sessionIndexPage(...)` (T8) → `res.type('html').send(...)`.
- [ ] жодної синхронної роботи поза `lib/claude/`/`lib/store.js` — `server.js` лише звʼязує, не
  парсить і не агрегує сам.
- [ ] прибрати тепер нечинний `empty('No slice is wired up yet.')` і невикористаний імпорт
  `empty` з `server.js`, якщо після зміни він більше ніде не потрібен.

## Edge cases

| Case | Behaviour |
|---|---|
| `?limit=abc` | `note` = "limit \"abc\" is not valid — showing default 50", `value: 50` (AC-11) |
| `?limit=5000` | мовчки `value: 1000`, `note: null` (AC-11) |
| `?limit=0` або `?limit=-3` | та ж гілка, що нечислове значення — `value: 50` з поясненням |
| Без `limit` зовсім | `value: 50`, `note: null` |
| `?project=` (порожній рядок) | трактується як «без фільтра», не як фільтр на порожній проєкт |

## Definition of Done

- [ ] `test/session-index-route.test.js`: AC-11 усі три гілки ліміту через `srv.get('/?limit=...')`
  з перевіркою фактичного HTML (Note присутній/відсутній, кількість рядків переліку).
- [ ] `npm run verify` зелений, включно з наявними `test/skeleton.test.js` (CSP-заголовок і
  `<title>` далі коректні після зміни тіла маршруту).
- [ ] жодний запит до `CLAUDE_HOME` чи `AGENT_OPS_HOME` не записує файл (рев'ю коду).
