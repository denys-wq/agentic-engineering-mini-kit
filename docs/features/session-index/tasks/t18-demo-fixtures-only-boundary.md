---
id: T18
title: "scripts/demo.mjs — never read the developer's real AGENT_OPS_HOME; keep fixtures in-window"
layer: "infra"
deps: []
blocks: []
acs: []
files_hint: ["scripts/demo.mjs", "test/helpers.js"]
owner: "maintainer"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T18 — scripts/demo.mjs — never read the developer's real AGENT_OPS_HOME; keep fixtures in-window

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "`npm run demo` може читати реальний домашній `~/.agent-ops/sessions.json` розробника".

## Why (fix, not a new feature — a boundary violation)

`demoEnvironment()` (`scripts/demo.mjs:9`) sets `CLAUDE_HOME` to the bundled fixtures but never
sets `AGENT_OPS_HOME`. `lib/store.js` falls back to `homedir()/.agent-ops/sessions.json` whenever
the env var is absent, so `npm run demo` — the one sanctioned local run path — reads whatever
label store exists on the developer's own machine. `AGENTS.md` §Межі is explicit: "Тести й
локальний запуск працюють на синтетичних `fixtures/claude-home/`" — this is the same requirement,
extended to the label store. Separately, the demo's clock is the real wall clock; the fixture
sessions are dated August 2026, so as real time moves past the 30-day window the sanctioned demo
run shows an almost-empty dashboard regardless of this fix.

## Checklist

- [ ] `scripts/demo.mjs` — `demoEnvironment()` also sets `AGENT_OPS_HOME` to a fixtures path (a
  sibling of `fixtureHome`, e.g. `fixtures/agent-ops-home`, matching the existing
  `fixtures/agent-ops-home/sessions.json` used by `test/helpers.js`).
- [ ] `startDemo()` propagates `AGENT_OPS_HOME` into `process.env` the same way it already does
  for `CLAUDE_HOME`/`PORT`, before `server.js` is imported.
- [ ] Add a clock override for the demo path only (e.g. an env var the demo sets and `server.js`'s
  `now: new Date()` call respects when present) so the fixture window stays populated regardless
  of the real calendar date — scoped to `npm run demo`, never affecting `npm start`/`npm run dev`
  against a real `CLAUDE_HOME`.

## Definition of Done

- [ ] Running `npm run demo` with a non-empty real `~/.agent-ops/sessions.json` on the host
  machine does not change the rendered dashboard (verified by temporarily pointing
  `AGENT_OPS_HOME` away in a manual check, or a unit test on `demoEnvironment()`'s returned env).
- [ ] `npm run verify` green.
