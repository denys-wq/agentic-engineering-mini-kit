---
slug: session-index
date: 2026-12-01
triage: gap
acs: [AC-16]
commit: 9d0d936
recurrence_of: none
---

# Fix: a non-default limit is silently lost when searching or clearing a filter

## Symptom

Doing: set a non-default limit (e.g. `limit=1000` via the "All" toolbar control), then submit the
search form, or click the "clear" link next to an active project filter, or click the "Clear" link
next to an active search query.
Expected: the chosen limit stays applied.
Got: the resulting page silently falls back to the default limit of 50 — no note, no indication.
Scope: all users, every time, found via `/code-review` on the current diff — not reported by an
end user.

## Root cause

`views/session-index.js`'s `buildQuery({ project, q, limit })` only emits the keys it is given.
Three call sites omitted `limit`: the project "clear" link (`buildQuery({ q })`), the search
"Clear" link (`buildQuery({ project })`), and the search `<form>` itself, which had a hidden input
for `project` but none for `limit` — so a GET submit only sent `q` (+ `project` if set). `limit` is
always a real number by the time it reaches the view (`server.js`'s `resolveLimit()` never returns
`undefined`), so every one of these paths unconditionally dropped it. No test exercised the
"non-default limit + another toolbar action" combination — `test/session-index-view.test.js` and
`test/session-index-acceptance.test.js` each varied limit, project and q independently, never
together, so the gap had no regression coverage.

## The pinning test

Added to `test/session-index-view.test.js` (unit level, matches the file's existing style of
asserting on rendered HTML fragments):

- `toolbar: clearing the project filter preserves a non-default limit`
- `toolbar: clearing the search query preserves a non-default limit`
- `toolbar: the search form carries the current limit as a hidden field`

First-run (GOOD red) failures, quoted:

```
AssertionError [ERR_ASSERTION]: clearing the project filter must keep the chosen limit
    at test\session-index-view.test.js:152
  actual: '/'
  expected: /limit=1000/
```

```
AssertionError [ERR_ASSERTION]: clearing the search query must keep the chosen limit
    at test\session-index-view.test.js:159
  actual: '/'
  expected: /limit=1000/
```

```
AssertionError [ERR_ASSERTION]: submitting search must not drop a non-default limit
    at test\session-index-view.test.js:164
  expected: /<form class="search"[^>]*>[\s\S]*?<input type="hidden" name="limit" value="1000">/
```

All three failed on the assertion encoding the expected behaviour (not a setup error), then passed
after the fix with the full gate green (88/88, `npm run verify`).

## Spec patch

(c) gap — added AC-16 (US-05) to `spec.md` §5, marked `<!-- added-by-fix: 2026-12-01 -->`:

> **Given** розробник явно вибрав ліміт переліку (AC-11), відмінний від дефолтного 50
> **When** розробник після цього подає пошуковий запит, очищає фільтр за проєктом чи очищає пошук
> **Then** обраний ліміт лишається застосованим — жодна з цих дій не скидає його мовчки назад до
> дефолтного значення

Confirmed with the user before writing (AskUserQuestion, before/after shown).

## Follow-ups

- None — the fix is three one-line additions (`limit` passed through at the two "clear" links plus
  one hidden form field); nothing else was touched.
