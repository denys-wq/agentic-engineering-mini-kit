---
id: T19
title: "test/scan.test.js, test/store.test.js — move mkdtempSync out of the committed fixture tree"
layer: "tests"
deps: []
blocks: []
acs: []
files_hint: ["test/scan.test.js", "test/store.test.js"]
owner: "maintainer"
estimate: "XS"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T19 — test/scan.test.js, test/store.test.js — move mkdtempSync out of the committed fixture tree

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Тести пишуть тимчасові теки всередині закомітжених fixtures".

## Why (fix, not a new feature)

`test/scan.test.js:42,51` and `test/store.test.js:36` call
`mkdtempSync(join(fixtureHome, …))` / `mkdtempSync(join(fixtureAgentOpsHome, …))`, writing
temporary directories inside `fixtures/`. An interrupted run leaves stray directories in a
committed tree; `node --test` can run files concurrently, which is exactly the race
`test/metrics-aggregate.test.js:73-74` already calls out in its own comment for staying out of
the fixture tree. `test/perf-benchmark.test.js` and the AC-09 test already use `os.tmpdir()`
correctly — this task brings the other two files in line.

## Checklist

- [ ] `test/scan.test.js` — replace `mkdtempSync(join(fixtureHome, …))` with
  `mkdtempSync(join(os.tmpdir(), …))` (import `node:os`); clean up with the existing `rmSync`
  pattern if present.
- [ ] `test/store.test.js` — same change for its `mkdtempSync` call.
- [ ] No other behavior changes — this is a pure test-infrastructure fix.

## Definition of Done

- [ ] `git status` on `fixtures/` after a full `npm run verify` run shows no new/leftover
  directories.
- [ ] `npm run verify` green.
