---
id: T14
title: "lib/claude/scan.js — symlinked/unreadable session files must be skipped, not read or dropped"
layer: "infra"
deps: []
blocks: []
acs: ["AC-02", "AC-12"]
files_hint: ["lib/claude/scan.js", "test/scan.test.js"]
owner: "maintainer"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T14 — lib/claude/scan.js — symlinked/unreadable session files must be skipped, not read or dropped

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Симлінки читаються як дані або зникають без обліку".

## Why (fix, not a new feature)

`lib/claude/scan.js:27-28` stats a candidate session file with `statSync`, which follows
symbolic links — a symlink pointing at a `.jsonl` file outside `CLAUDE_HOME` is read as session
data instead of being counted as skipped (spec §6.1 abuse case, explicit). A stat failure or a
non-regular file at that point hits a bare `continue`, vanishing from every counter instead of
landing in `skipped`. `test/oracle.js` already counts with `lstat` for exactly this reason — the
implementation doesn't match its own test oracle.

## Acceptance criteria touched

### AC-02 (US-05) — error
> ... пропускається повністю і враховується в спільному лічильнику «пропущено» (разом із
> нечитабельними проєктами AC-12 і символічними посиланнями §6.1) ...

### AC-12 (US-03) — error
> ... нечитабельний чи символічний проєкт пропускається зі списку, але враховується у тому самому
> спільному лічильнику «пропущено» ...

### spec §6.1 abuse case
> символічні посилання на теки проєктів чи файли сесій: не читаються як дані, але не зникають
> мовчки — рахуються в тому самому лічильнику пропущених.

## Checklist

- [ ] `lib/claude/scan.js:27-28` — use `lstatSync` instead of `statSync` for the session-file
  check (matches the project-level check at line 17, which already uses `lstatSync`).
- [ ] A symlink (`st.isSymbolicLink()`) at the session-file position pushes
  `{ name, reason: 'symlink' }` into `skipped` instead of being read.
- [ ] A stat failure (`catch`) or a non-regular, non-symlink entry pushes
  `{ name, reason: 'unreadable' }` into `skipped` instead of a bare `continue`.

## Definition of Done

- [ ] `test/scan.test.js` — a mocked `lstatSync` returning a symlink stat for a `.jsonl` entry is
  counted in `skipped`, never in `sessions` (mirror the existing `lstatSync`-mock pattern for the
  project-level test).
- [ ] A mocked stat failure on a session file is also counted in `skipped`.
- [ ] `npm run verify` green.
