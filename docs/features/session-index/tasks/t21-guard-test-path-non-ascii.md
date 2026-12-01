---
id: T21
title: "test/no-temp-dirs-in-fixtures.test.js — resolve its own directory with fileURLToPath, not raw URL#pathname"
layer: "tests"
deps: []
blocks: []
acs: []
files_hint: ["test/no-temp-dirs-in-fixtures.test.js"]
owner: "maintainer"
estimate: "XS"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T21 — test/no-temp-dirs-in-fixtures.test.js — resolve its own directory with fileURLToPath, not raw URL#pathname

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T20.
- **Source:** `docs/features/session-index/_review/review-2026-11-27.md`, finding "Guard-тест ламається на шляху з пробілом чи кирилицею".

## Why (fix, not a new feature)

`test/no-temp-dirs-in-fixtures.test.js:12` derives its own directory with
`new URL('.', import.meta.url).pathname.replace(...)`. `URL#pathname` stays percent-encoded, so a
repo path containing a space or a non-ASCII character (e.g. a Cyrillic Windows username) makes
the later `fs.readdirSync(testDir)` throw `ENOENT`, turning `npm run verify` red on that machine.
CI's own matrix never catches this because its runner paths are plain ASCII. `server.js:12-13`
already has the correct pattern (`dirname(fileURLToPath(import.meta.url))`) — this task brings
the guard test in line with it.

## Checklist

- [x] `test/no-temp-dirs-in-fixtures.test.js` — replace the `.pathname.replace(...)` derivation
  with `dirname(fileURLToPath(url))` (import `fileURLToPath`, `pathToFileURL` from `node:url`,
  `dirname` from `node:path`), factored into a small local function so a test can exercise it
  directly.
- [x] Add a regression test that builds a real temp directory whose name contains a space and a
  non-ASCII character, resolves it through that function from a synthetic `file://` URL, and
  asserts `fs.readdirSync` succeeds (this must fail against the current `.pathname`-based logic
  before the fix, and pass after).
- [x] No other behavior change — the existing forbidden-substring scan is untouched.

## Definition of Done

- [x] The new regression test is RED against the pre-fix derivation and GREEN after.
- [x] `npm run verify` green.
