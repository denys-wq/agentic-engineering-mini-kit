---
id: T12
title: "server.js / metrics.js — guard query params against array values"
layer: "ports"
deps: []
blocks: []
acs: ["AC-11", "AC-14"]
files_hint: ["server.js", "lib/claude/metrics.js", "test/session-index-route.test.js"]
owner: "maintainer"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T12 — server.js / metrics.js — guard query params against array values

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Повторений `q`/`project`/`limit` валить GET / у 500".

## Why (fix, not a new feature)

Express 5 turns a repeated query key (`?q=a&q=b`) into an array. `server.js:32-34` passes
`req.query.q`/`project`/`limit` straight through; `lib/claude/metrics.js:185`
(`(q ?? '').trim()`) then throws `TypeError: q.trim is not a function` on an array, crashing the
whole page with a 500 on a URL shape any browser can produce by accident (e.g. pasting two
`&q=` params). AC-14 requires search to resolve to a result set, not a crash, for any input the
user can type into the address bar.

## Acceptance criteria touched

### AC-11 (US-05) — happy path (order and list limit)
> `limit`-поза-діапазоном пояснюється розробнику й повертається до дефолту 50 — не падає.

### AC-14 (US-05) — happy path (search)
> Пошуковий запит звужує набір сесій; немає сценарію, де звичайний ввід користувача валить сторінку.

## Checklist

- [ ] `server.js` — `resolveLimit` / the `project`/`q` reads accept the raw query value only when
  `typeof value === 'string'`; an array (or any other type) falls back to `undefined` exactly as
  a missing param does today.
- [ ] `lib/claude/metrics.js:185` stays as-is once the guard lands upstream in `server.js` — no
  defensive duplicate logic in `aggregate()` itself (single point of truth for query shape).
- [ ] `test/session-index-route.test.js` — add a case: `GET /?q=a&q=b` (and `?project=a&project=b`,
  `?limit=50&limit=100`) returns 200, not 500.

## Definition of Done

- [ ] New route test is RED before the fix, GREEN after.
- [ ] `npm run verify` green.
