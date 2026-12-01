---
id: T13
title: "parse.js / metrics.js / store.js — guard against non-object JSON"
layer: "infra"
deps: []
blocks: []
acs: ["AC-02", "AC-13"]
files_hint: ["lib/claude/parse.js", "lib/claude/metrics.js", "lib/store.js", "test/parse.test.js", "test/metrics-facts.test.js", "test/store.test.js"]
owner: "maintainer"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T13 — parse.js / metrics.js / store.js — guard against non-object JSON

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Не-об'єктний JSON валить пайплайн замість skip".

## Why (fix, not a new feature)

Three confirmed crash paths, all on data that is *valid JSON but not the shape the code assumes*:

1. A JSONL line that parses to `null` (or any non-object) passes `parseSessionFile` unchanged;
   `factsFromRecords` (`lib/claude/metrics.js:19,27`) then throws reading `r.type` off `null`.
2. A stored `label` or journal `aiTitle` that isn't a string throws on `.toLowerCase()` in the
   search path (`lib/claude/metrics.js:180,187`).
3. `sessions.json` that parses to `null` makes `readLabels()` (`lib/store.js:14`) return `null`,
   and `labels[id]` in `aggregate()` throws on the very first session.

AC-02 says one corrupted session file is skipped and counted, never a crash for every user; AC-13
says an unreadable/malformed label store behaves as empty, never an error.

## Acceptance criteria touched

### AC-02 (US-05) — error
> Файл сесії ... жоден рядок усередині нього не розбирається як валідний JSON ... ця сесія
> пропускається повністю і враховується в спільному лічильнику «пропущено» ... ні інтерфейс, ні
> лог сервера не показують фрагмент вмісту файлу чи повідомлення про помилку розбору.

### AC-13 (US-05) — cross-context (сховище власних назв)
> Сховище ... може бути відсутнім, порожнім або містити запис ... відсутній або нечитабельний
> файл сховища означає порожній стан, а не помилку чи порожню сторінку.

## Checklist

- [ ] `lib/claude/parse.js` — a line that parses to anything other than a plain object (including
  `null`, an array, a number, a string) is treated the same as unparseable JSON: `corrupted: true,
  reason: 'invalid json mid-file'` (or `'empty'`/`'unreadable'` where already applicable). No
  `catch` touches this — it's a shape check after a *successful* `JSON.parse`.
- [ ] `lib/claude/metrics.js` — `factsFromRecords` only reads `aiTitle`/`label` through the search
  path when `typeof === 'string'`; a non-string value is treated as absent (`null`), matching the
  existing "no label" behavior.
- [ ] `lib/store.js` — `readLabels()` returns the parsed value only when it is a plain,
  non-array object; otherwise `{}` (same bucket as "file missing" / "invalid JSON").
- [ ] Error paths never print the record/line content (AGENTS.md "Чого не робити" — лог без тіла
  розмов); only the file name + the short closed-list reason, unchanged from current behaviour.

## Edge cases

| Case | Behaviour |
|---|---|
| JSONL line parses to `null` | session treated as corrupted (`invalid json mid-file`), skipped and counted |
| JSONL line parses to `[1,2]` or `"text"` | same — corrupted, skipped |
| `message.aiTitle` or stored `label` is a number/object | treated as absent, falls through to the next signature-priority step |
| `sessions.json` parses to `null`, `[]`, or `"x"` | `readLabels()` returns `{}` |

## Definition of Done

- [ ] `test/parse.test.js` — a fixture line that is valid JSON but not an object is classified
  `corrupted`.
- [ ] `test/metrics-facts.test.js` — a non-string `aiTitle`/`label` doesn't throw and is treated as
  absent.
- [ ] `test/store.test.js` — a `sessions.json` containing `null` returns `{}` from `readLabels()`.
- [ ] `npm run verify` green.
