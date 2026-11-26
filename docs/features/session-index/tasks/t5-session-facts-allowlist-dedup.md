---
id: T5
title: "lib/claude/metrics.js — факти сесії (allowlist + dedup)"
layer: "domain"
deps: ["T3"]
blocks: ["T6"]
acs: ["AC-01", "AC-02", "AC-03", "AC-08"]
files_hint: ["lib/claude/metrics.js", "test/metrics-facts.test.js"]
owner: "maintainer"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T5 — lib/claude/metrics.js — факти сесії (allowlist + dedup)

## Place in the sequence

- **Blocked by:** T3 — толерантний JSONL-парсер · **Blocks:** T6 — агрегація, фільтр, пошук, ліміт · **Wave:** 3.
- **Lane:** `lib/claude/metrics.js` — ділить файл з T6 (наступна хвиля); серіалізовано природно через `deps`, не потребує окремого компайл-coupled маркування.

## Why (user story)

> **As a** розробник
> **I want** активність і витрати (моделі, токени, проєкти) видно одним погляом на головному екрані
> **So that** я розумію, з чого складається кожен день, а не лише підсумок
>
> — `spec.md §2 Goals, abridged` (US-01 деталізує те саме через "хочу побачити числа за 30 днів
> одразу") · full text: [spec.md](../spec.md)

Ця задача будує «факт» на одну сесію — найменшу одиницю, яку T6 потім фільтрує й агрегує по днях,
моделях і проєктах. Саме тут живе дедуплікація за `message.id` і межа приватності ADR-0001.

## Inlined context

> Дозволено читати: запис: `type`, `timestamp`, `cwd`, `aiTitle` (для запису типу `ai-title`);
> `message`: `id`, `model`, `usage`; `message.content[]`: лише `type` блока; блок `tool_use`:
> `name`, `id`; блок `tool_result`: `tool_use_id`, `is_error`; запис `system`: `subtype`;
> `compactMetadata`: `trigger`, `preTokens`, `postTokens`; `agentType` з файлів
> `agent-*.meta.json`. Заборонено читати й показувати будь-яке поле з текстом: `text`, `input`,
> `content` як рядок, `thinking`, а також вміст `tool_result` поза `is_error`.
>
> — `docs/adr/0001-read-only-agent-home-closed-field-list.md §Decision outcome, verbatim`

> Система показує зведення за цей період: кількість сесій, активні дні, ходи (глосарій: унікальні
> `message.id` відповідей асистента) і токени — сума всіх полів `usage` (вхідні, вихідні, читання
> кешу, запис кешу) для кожного унікального `message.id`; якщо той самий `message.id` трапляється
> в кількох JSONL-записах (стрімінг), рахується значення з **останнього** запису в межах одного
> файлу сесії, а не сума дублікатів. Сесія, що використала кілька моделей, додає свої токени в
> розподіл кожної моделі окремо, пропорційно її частці записів.
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

> Запис журналу сесії містить поле поза дозволеним переліком ADR-0001 → значення цього поля ніде
> не зʼявляється — система поводиться так, ніби цього поля не існує.
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

> jq: `[inputs | select(.type=="assistant") | select(.message.usage)] | unique_by(.message.id) |
> map(.message.usage.<field> // 0) | add` — дедуплікація за `message.id`, значення з останнього
> запису перемагає через `unique_by` на вже відсортованому вхідному потоці.
>
> — `test/oracle.js, dedupUsageSum(), abridged` · full text: [test/oracle.js](../../../../test/oracle.js)

**Hard rule:** заборонено друкувати повідомлення виключення чи фрагмент рядка — лише імʼя файлу й
загальна причина (поширюється на skip цієї сесії при `corrupted: true` з T3).

— `spec.md §6.1, Abuse cases, verbatim`

**Fallback:** недостатньо або суперечить коду → відкрий [sad.md](../sad.md) §6 Critical flow 2
(кроки з allowlist/AC-04) повністю.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-01 — happy path

> **Given** розробник має сесії в кількох проєктах за останні 30 днів
> **When** розробник відкриває дашборд
> **Then** система показує зведення за цей період: кількість сесій, активні дні (глосарій: день
> старту хоча б однієї сесії), ходи (глосарій: унікальні `message.id` відповідей асистента) і
> токени — сума всіх полів `usage` (вхідні, вихідні, читання кешу, запис кешу) для кожного
> унікального `message.id`; якщо той самий `message.id` трапляється в кількох JSONL-записах
> (стрімінг), рахується значення з **останнього** запису в межах одного файлу сесії, а не сума
> дублікатів. Сесія, що використала кілька моделей, додає свої токени в розподіл кожної моделі
> окремо, пропорційно її частці записів.
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — error

> **Given** файл сесії порожній (0 байт) або жоден рядок усередині нього не розбирається як
> валідний JSON (включно з випадком, коли непарсований рядок лежить не останнім, а посередині
> файлу)
> **When** система будує перелік
> **Then** ця сесія пропускається повністю і враховується в спільному лічильнику «пропущено»
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-03 — authorization

> **Given** запис журналу сесії містить поле поза дозволеним переліком ADR-0001
> **When** система формує зведення, графіки чи рядок переліку
> **Then** значення цього поля ніде не зʼявляється — система поводиться так, ніби цього поля не
> існує, незалежно від того, що фактично лежить у файлі
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-08 — happy path (resiliency)

> **Given** агент зараз дописує файл сесії, і недописаний лише **останній** рядок файлу (жоден
> попередній рядок не пошкоджений)
> **When** система читає цей файл
> **Then** усі завершені попередні рядки розбираються нормально, сесія з'являється в переліку з
> сумами, рахованими з завершених рядків, а недописаний останній рядок просто ігнорується без
> позначення сесії як «пошкодженої». Якщо файл має 0 завершених рядків — сесія все одно
> з'являється з нульовими поки-що сумами, а не позначається «пошкодженою».
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `lib/claude/metrics.js` — `sessionFacts({ project, path, filename, mtimeMs })`: викликає
  `parseSessionFile(path)` (T3); якщо `corrupted` → повернути `{ skipped: { name: filename, reason }
  }` і нічого більше (AC-02).
- [ ] з `records` узяти лише allowlisted поля: `record.type`, `record.timestamp`, `record.cwd`,
  `record.aiTitle` (коли `type === 'ai-title'`), `record.message.id`, `record.message.model`,
  `record.message.usage`; будь-яке інше поле (`record.message.content[].text`, `.thinking`,
  `tool_result` вміст поза `is_error`) просто не читається — не «відкидається», а не існує в коді
  взагалі (AC-03 за конструкцією, не фільтром значень).
- [ ] дедуплікація: `Map` за `message.id`; останній запис з цим id у файлі перемагає (AC-01) —
  відповідає `test/oracle.js dedupUsageSum()`.
- [ ] перший запис типу `user`/`assistant` із `timestamp` → `firstTimestamp` сесії (для T6, AC-09).
- [ ] підсумувати `usage.{input_tokens, output_tokens, cache_read_input_tokens,
  cache_creation_input_tokens}` з переможних (останніх) записів за `message.id`; зберегти
  розподіл токенів за `message.model` (AC-01, «пропорційно частці записів» — рахуй по фактичній
  моделі кожного переможного запису, без додаткового «пропорційного» розмазування, бо кожен
  унікальний `message.id` вже належить рівно одній моделі).
- [ ] підрахувати `turns` = кількість унікальних `message.id` (хід, `CONTEXT.md`).
- [ ] повернути `{ project, sessionId, firstTimestamp, mtimeMs, aiTitle, turns, tokensByModel,
  skipped: null }`.

## Edge cases

| Case | Behaviour |
|---|---|
| `corrupted: true` з T3 | `{ skipped: {...} }`, жодних сум не рахується |
| Запис без `message.usage` (напр. `msg_fixture_nousage` у T1-фікстурі) | трактується як `usage` з нулями, не кидає |
| Два записи з однаковим `message.id`, різні `usage` | рахується лише останній (AC-01, `dedupUsageSum`) |
| Запис з полем поза allowlist (напр. майбутній `tool_result.content`) | поле просто не читається коду — немає гілки, яка б його чіпала |
| 0 завершених рядків (AC-08) | `turns: 0`, `tokensByModel: {}`, `firstTimestamp: undefined`, `skipped: null` (не позначено пошкодженою) |

## Definition of Done

- [ ] `test/metrics-facts.test.js`: AC-01 (дедуп на фікстурі `aaaaaaaa-...` з повторним
  `msg_fixture_dup`, звірка з `test/oracle.js dedupUsageSum`), AC-02 (skip на фікстурах T1), AC-03
  (поле поза allowlist ніколи не читається — тест на об'єкті-шпигуні/getter-trap, що кидає, якщо
  до нього звернулись), AC-08 (truncated tail і 0-рядковий файл з T1) — усі зелені.
- [ ] `npm run verify` зелений.
- [ ] жодне поле з allowlist ADR-0001 не пропущене і жодне поле поза переліком не читається —
  перевірено рев'ю коду рядок за рядком проти переліку.
