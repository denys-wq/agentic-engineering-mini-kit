# Epic — session-index

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) (N/A — немає БД) · **ADRs:** [adr/](../adr/) + успадковані `docs/adr/0001-0006`

## Goal

Крок 1 роадмапу: головна сторінка дашборду, яка за один `GET /` показує зведення за останні 30 днів,
два денні графіки, розподіл за моделями, таблицю проєктів і перелік сесій з пошуком/фільтром/лімітом —
усе над тим самим звуженим набором сесій (spec §2 Goals, ADR-0001 цього кроку). Без цього кроку наступні
кроки дорожньої карти (сторінка сесії, огляд за період, робочий простір) не мають з чого провалюватись
углиб (`spec.md` §1).

## Scope

- **In:** `lib/claude/scan.js`, `lib/claude/parse.js`, `lib/claude/metrics.js` (facts + aggregate),
  `lib/store.js`, маршрут `GET /` у `server.js`, `views/session-index.js`, `public/chart-tip.js`,
  фікстури та тестовий гарнес під нові edge-case сценарії.
- **Out (spec §3):** перемикач періоду й кілька вікон (крок 3 «overview»); сторінки `/sessions/:id`,
  `/projects/:dir` (крок 2 «session-page»); UI редагування власної назви/тегів (крок 4 «workspace»);
  токени підагентів у зведенні; будь-який показ тексту розмови.

## Task map

```mermaid
flowchart LR
    T1[T1 tests: fixtures+harness] --> T2[T2 infra: scan.js]
    T1 --> T3[T3 infra: parse.js]
    T1 --> T4[T4 infra: store.js]
    T3 --> T5[T5 domain: session facts]
    T2 --> T6[T6 app: aggregate+filter]
    T4 --> T6
    T5 --> T6
    T6 --> T8[T8 ui: session-index view]
    T6 --> T7[T7 ports: GET / wiring]
    T8 --> T7
    T8 --> T9[T9 ui: chart-tip.js]
    T7 --> T10[T10 tests: perf benchmark]
    T7 --> T11[T11 tests: cross-panel ACs]
    T9 --> T11
```

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | Розширити фікстури й тестовий гарнес edge-case сценаріями | tests | — | нові фікстури (corrupted/truncated/symlink/empty, `AGENT_OPS_HOME`) читаються хелпером |
| T2 | `lib/claude/scan.js` — перелік проєктів і сесій верхнього рівня | infra | T1 | AC-04/AC-12 проходять на фікстурах |
| T3 | `lib/claude/parse.js` — толерантний JSONL-парсер | infra | T1 | AC-02/AC-08 проходять на фікстурах |
| T4 | `lib/store.js` — lookup власних назв | infra | T1 | AC-13 (порожнє/нечитабельне сховище) проходить |
| T5 | `lib/claude/metrics.js` — факти сесії (allowlist + dedup) | domain | T3 | AC-01/AC-02/AC-03/AC-08 проходять |
| T6 | `lib/claude/metrics.js` — агрегація, фільтр, пошук, ліміт | app | T2, T4, T5 | AC-01/05/06/07/09/13/14/15 проходять, AC-05 структурно |
| T7 | Маршрут `GET /` у `server.js` | ports | T6, T8 | AC-11 (три гілки ліміту) проходить |
| T8 | `views/session-index.js` — композиція SCR-01 | ui | T6 | 5 станів SCR-01 рендеряться коректно |
| T9 | `public/chart-tip.js` — підказка графіка | ui | T8 | скрипт віддається, підказка читає `data-tip` |
| T10 | Бенчмарк p95 на теплому кеші (~200 сесій) | tests | T7 | інформаційний звіт, не валить `npm run verify` |
| T11 | Крос-панельні приймальні тести (AC-05 та інші) | tests | T7, T9 | жодна панель не розходиться під фільтром/пошуком |

**Total:** 11 задач.

## Review follow-up (T12–T20)

`/sdd:review` на 2026-11-26 дав вердикт **CHANGES REQUESTED**: 9 знахідок "Fix now", зафіксовані
як задачі T12–T20 (повний текст кожної — у `tasks/t12-…md`…`t20-…md`; джерело —
[`_review/review-2026-11-26.md`](../_review/review-2026-11-26.md)). Усі незалежні одна від одної —
виправляють конкретний баг чи конвенційне відхилення, знайдене рев'ю, а не нову функціональність.

| # | Task | Layer | DoD (short) |
|---|---|---|---|
| T12 | `server.js`/`metrics.js` — захист query-параметрів від масивів | ports | `?q=a&q=b` не валить 500 |
| T13 | `parse.js`/`metrics.js`/`store.js` — захист від не-об'єктного JSON | infra | `null`-запис/лейбл/сховище не валять сторінку |
| T14 | `scan.js` — симлінки/збої stat у `skipped` | infra | символічне посилання рахується, не читається як дані |
| T15 | `views/session-index.js` — UI-елемент фільтра за проєктом | ui | рядок таблиці проєктів — лінк на `?project=` |
| T16 | `views/session-index.js` — лічильник «скипнуто» в empty-станах | ui | обидві empty-гілки рендерять `renderSkippedNote` |
| T17 | `views/session-index.js` — шлях проєкту з `cwd` | ui | дефіс у реальній назві теки не калічиться |
| T18 | `scripts/demo.mjs` — лише fixtures, вікно годинника | infra | `npm run demo` не читає реальний `~/.agent-ops` |
| T19 | Тимчасові теки тестів поза `fixtures/` | tests | `mkdtempSync` цілить `os.tmpdir()` |
| T20 | Відновити `.cursor/rules/*.mdc` | infra | три файли знову дзеркалять `.claude/rules/` |

**Total (з follow-up):** 20 задач.

## Risks / Hard rules

- **Allowlist ADR-0001 (успадковано):** читати лише `type`, `timestamp`, `cwd`, `aiTitle`;
  `message.id`, `message.model`, `message.usage`; `message.content[].type`; `tool_use.name/id`;
  `tool_result.tool_use_id/is_error`; `system.subtype`; `compactMetadata.trigger/preTokens/postTokens`;
  `agentType`. Текстові поля (`text`, `input`, `thinking`, вміст `tool_result`) — ніколи. Порушення
  цього правила в будь-якому модулі — дефект, не варіація реалізації.
- **Запис заборонений:** жоден модуль цього кроку не пише в `CLAUDE_HOME`. `lib/store.js` лише читає
  `AGENT_OPS_HOME/sessions.json` цього кроку (запис — крок 4 «workspace», ADR-0002).
- **Один спільний pipeline (ADR-0001 цього кроку):** T6 — єдине місце дедуплікації й фільтра; жодна
  панель (T8) не рахує власну версію набору.
- **CSP і UI-фреймворк (`AGENTS.md` §Межі):** T8/T9 не послаблюють CSP у `layout()` і не додають
  бібліотек/бандлера.
- **Лог без вмісту (spec §6.1 abuse case):** будь-яке `console.error` у T2/T3/T5 — лише імʼя файлу й
  загальна причина, ніколи виняток чи фрагмент рядка.
