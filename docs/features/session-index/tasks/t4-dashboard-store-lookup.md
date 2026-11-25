---
id: T4
title: "lib/store.js — lookup власних назв сесій"
layer: "infra"
deps: ["T1"]
blocks: ["T6"]
acs: ["AC-13"]
files_hint: ["lib/store.js", "test/store.test.js"]
owner: "maintainer"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T4 — lib/store.js — lookup власних назв сесій

## Place in the sequence

- **Blocked by:** T1 — фікстури й гарнес · **Blocks:** T6 — агрегація, фільтр, пошук, ліміт · **Wave:** 2, паралельно з T2 і T3.
- **Lane:** власна лінія (`lib/store.js`), не перетинається з `lib/claude/`.

## Why (user story)

> **As a** розробник
> **I want** перелік недавніх сесій із людськими назвами, пошуком і фільтром
> **So that** я швидко знаходжу сесію, яку шукаю, навіть якщо вона ще не має власної назви
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

Ця задача дає T6 мапу `id → label`, перший крок пріоритету підпису сесії (власна назва → `aiTitle`
→ запасний підпис).

## Inlined context

> Сховище власних назв дашборду (`AGENT_OPS_HOME/sessions.json`, поза `CLAUDE_HOME`) може бути
> відсутнім, порожнім або містити запис `{id: {label, ...}}` для сесії → система визначає підпис
> сесії за пріоритетом: поле `label` зі сховища, якщо є → інакше `aiTitle` з журналу, якщо є →
> інакше запасний підпис з AC-07; цей крок **лише читає** сховище й ніколи не створює чи не
> записує файл; відсутній або нечитабельний файл сховища означає порожній стан («власних назв ще
> немає»), а не помилку чи порожню сторінку.
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

> `lib/store.js` <читання `AGENT_OPS_HOME/sessions.json` (ADR-0002) — лише lookup `label(id)`, без
> запису>
>
> — `sad.md §5, Internal decomposition, verbatim` · full text: [sad.md](../sad.md)

> Читання: файла немає або він нечитабельний — це порожнє сховище, а не помилка. Ключ це id сесії;
> значення розширюється новими полями без міграції формату. Тести й `demo` задають
> `AGENT_OPS_HOME` самі.
>
> — `docs/adr/0002-dashboard-store-outside-agent-home.md §Decision outcome, abridged`

**Hard rule:** цей крок **лише читає** сховище й ніколи не створює чи не записує файл (створення
сховища й UI для власних назв — крок 4 «workspace»).

— `spec.md §5, AC-13, verbatim`

**Fallback:** недостатньо або суперечить коду → відкрий [data-model.md](../data-model.md)
«Logical shape of the one stateful file» повністю.

## Data delta

| Key | Type | Constraints | Change |
|---|---|---|---|
| `<sessionId>` | object key | UUID з імені файлу сесії, не PK застосунку | read-only |
| `.label` | `string`, optional | — | read-only (запис — крок 4) |

— `data-model.md §Logical shape of the one stateful file, verbatim` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-13 — cross-context (сховище власних назв)

> **Given** сховище власних назв дашборду (`AGENT_OPS_HOME/sessions.json`, поза `CLAUDE_HOME`)
> може бути відсутнім, порожнім або містити запис `{id: {label, ...}}` для сесії
> **When** система визначає підпис сесії в переліку
> **Then** пріоритет такий: поле `label` зі сховища, якщо є → інакше `aiTitle` з журналу, якщо є →
> інакше запасний підпис з AC-07; цей крок **лише читає** сховище й ніколи не створює чи не
> записує файл (створення сховища й UI для власних назв — крок 4 «workspace»); відсутній або
> нечитабельний файл сховища означає порожній стан («власних назв ще немає»), а не помилку чи
> порожню сторінку
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

(Ця задача реалізує lookup-половину AC-13 — читання сховища; пріоритетну логіку підпису разом з
`aiTitle` та фолбеком будує T6.)

## Checklist

- [ ] `lib/store.js` — `agentOpsHome()`: `process.env.AGENT_OPS_HOME || join(homedir(), '.agent-ops')`
  (симетрично до `claudeHome()` у `lib/claude/index.js:6-8`).
- [ ] `lib/store.js` — `readLabels()`: `readFileSync(join(agentOpsHome(), 'sessions.json'), 'utf8')`
  у `try`; `catch` без привʼязки до змінної → повернути `{}` (файла немає, нечитабельний, чи
  зіпсований JSON — усі три один і той самий порожній результат).
- [ ] `lib/store.js` — `labelFor(id, labels)`: `labels[id]?.label ?? null` — чистий lookup, без
  побічних ефектів.
- [ ] жодного `writeFileSync` чи подібного в цьому файлі — лише `readFileSync`.

## Edge cases

| Case | Behaviour |
|---|---|
| `AGENT_OPS_HOME` не задано і `~/.agent-ops` не існує | `readLabels()` повертає `{}` |
| Файл є, але це не валідний JSON | `catch` → `{}`, не падає |
| Файл є, валідний JSON, запису для цього id немає | `labelFor` повертає `null` |
| Файл має запис `{label: "Fixture label"}` для відомого id (T1 фікстура) | `labelFor` повертає `"Fixture label"` |

## Definition of Done

- [ ] `test/store.test.js`: відсутній файл, зіпсований JSON, порожній обʼєкт, і реальний запис з
  фікстури T1 (`fixtures/agent-ops-home/sessions.json`) — усі чотири сценарії зелені.
- [ ] `npm run verify` зелений.
- [ ] жодного запису в `AGENT_OPS_HOME` з коду цього модуля (перевірено читанням коду — нуль
  `writeFileSync`/`renameSync`).
