---
id: T17
title: "views/session-index.js — derive the project path from cwd, not naive dash-splitting"
layer: "ui"
deps: []
blocks: []
acs: ["AC-15"]
files_hint: ["views/session-index.js", "lib/claude/metrics.js", "test/session-index-view.test.js"]
owner: "maintainer"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T17 — views/session-index.js — derive the project path from cwd, not naive dash-splitting

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Похідний шлях проєкту ігнорує cwd, калічить дефіси в іменах тек".

## Why (fix, not a new feature)

`restorePath`/`shortProjectName` (`views/session-index.js:38-46`, used at line 217) always split
the encoded project-folder name on every `-`. A real project folder with a hyphen in its own name
— `/Users/demo/sources/web-shop`, encoded by Claude Code as `-Users-demo-sources-web-shop` — comes
back as `/Users/demo/sources/web*shop*` instead of the real path, and `/Users/demo/notes` renders
as `demo-notes`. `design-system.md` and `ux-flows.md` both specify the derived-path asterisk `*`
only when `cwd` is genuinely absent from the journal. `cwd` is already on the ADR-0001 allowlist
and present in every session record in the fixtures — it's read and discarded.

## Acceptance criteria touched

### AC-15 (US-03) — happy path (projects table)
> ... кожен рядок показує назву проєкту (відновлений шлях, позначений як похідний) ...

(The "позначений як похідний" qualifier only applies when the path really is reconstructed from
the encoded folder name, not read from `cwd` — this task restores that distinction.)

## Checklist

- [ ] `lib/claude/metrics.js` — `factsFromRecords` captures the first record's `cwd` (already
  allowlisted; mirrors how `firstTimestamp` is captured) and returns it as a fact.
- [ ] `lib/claude/metrics.js` — `sessionFacts`/the aggregate pipeline threads a representative
  `cwd` through to the per-project row (first non-null `cwd` seen for that project in-period).
- [ ] `views/session-index.js` — when a project row has a known `cwd`, render it verbatim (via
  `esc()`), no derived-path asterisk. When `cwd` is unavailable for every session in that project,
  fall back to the existing `restorePath`/dash-split logic with the `*` marker, unchanged.
- [ ] `shortProjectName` — same precedence: prefer the last two segments of the real `cwd` when
  known.

## Edge cases

| Case | Behaviour |
|---|---|
| Every session in a project has `cwd` | render `cwd` verbatim, no `*` |
| No session in a project has `cwd` (old-format journal) | fall back to decoded-path + `*`, unchanged from today |
| A project's sessions disagree on `cwd` (rare — same folder, moved) | use the most recent session's `cwd` |

## Definition of Done

- [ ] `test/metrics-aggregate.test.js` or `test/session-index-view.test.js` — a fixture project
  with a hyphenated real path (e.g. `web-shop`) renders that path intact, without a mid-word `*`.
- [ ] A fixture with no `cwd` anywhere still renders the derived path with `*`, unchanged.
- [ ] `npm run verify` green.
