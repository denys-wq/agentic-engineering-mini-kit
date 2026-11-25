---
status: Draft
owner: "maintainer"
reviewers: ["Tech Lead"]
updated_at: "2026-11-26"
feature_size: "L"
---

# Test plan — session-index

Server-rendered `GET /` dashboard that counts the last 30 days of sessions on-demand from
`CLAUDE_HOME` + `AGENT_OPS_HOME/sessions.json` and renders the one SCR-01 page — the plan below
ties every `spec.md` §5 acceptance criterion to the test(s) that prove it.

## Levels

| Level | Scope | Strategy (generic — no tool names) |
|---|---|---|
| Unit | Pure logic — dedup/aggregation rules, the tolerant JSONL parser, the label-priority rule, the limit parser, the theme-selection rule, `views/*.js` composition functions (input → HTML string, no I/O). | In-memory, no external dependency. |
| Integration | `lib/claude/scan.js` / `lib/store.js` against the real local filesystem they own (fixture project folders under `fixtures/claude-home/`, the fixture `AGENT_OPS_HOME/sessions.json`), including a symlink/unreadable project and a corrupted/truncated-tail file. | Read from the real fixture tree on disk, never a mocked `fs`. |
| E2E-through-UI | A full `GET /` through the real Express app (the only entry point — one SSR page, no API, ADR-0003), asserting on the returned HTML. | `startServer()` from `test/helpers.js` against `fixtures/claude-home/`; no browser needed since the whole page is static server-rendered markup. |
| Component *(UI surface)* | `views/session-index.js` composition exercised in isolation. | <!-- N/A as a separate harness: the repo has zero dev dependencies and no component-isolation tool (AGENTS.md "Нових залежностей не додаємо"). These functions are deterministic (data in → HTML string out), so they are tested as plain Unit tests scoped to `views/*.js` — same mechanism as Unit, no separate row in AC coverage below. --> |
| Visual-regression *(web UI)* | <!-- N/A: no screenshot/visual-diff tool in the stack and AGENTS.md forbids adding one without a human decision. SSR output is checked by asserting on the HTML string (see E2E-through-UI), not by pixel diff. --> |
| Contract | A boundary between two independently-deployed participants. | <!-- N/A: `docs/features/session-index/contracts/api-sync-report.md` records a self-skip — this step has no consumed/produced API contract; the only client is the page's own browser against the same SSR process. --> |
| Load | NFR validation — only when an NFR carries a number. | The repo's existing test runner's own timing instrumentation, no separate load-generation tool (spec §6 "Throughput: N/A" — one local developer, one browser). |

## AC coverage

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 — happy path, summary dedup | `dedup by message.id sums usage once per hop, split proportionally across models when a session used several` | unit + e2e-through-ui | Summary stats (sessions, active days, turns, tokens) on the page match the hand-computed total from the fixture, with each `message.id` counted once from its last record |
| AC-02 — error, corrupted/empty session file | `parser classifies an empty file or a mid-file-corrupted line as fully unreadable` (unit); `scan skips the corrupted session on real disk and adds it to the shared "skipped" counter` (integration) | unit + integration | Session fully skipped, counted in the shared skipped counter; no file content or parse-error text ever appears in the response or the server log |
| AC-03 — authorization/privacy invariant | `field outside the ADR-0001 allowlist is dropped before aggregation` (unit); `dashboard page never renders a value from a disallowed journal field` (e2e-through-ui) | unit + e2e-through-ui | The disallowed field's value never appears on the rendered page, under any panel |
| AC-04 — domain invariant, nested transcripts excluded | `nested subagent transcript files next to the session file are excluded from session and token counts` | integration | Nested files don't count as sessions and their tokens aren't added, verified against a real nested fixture tree |
| AC-05 — cross-context, panel consistency | `project filter and search narrow summary, charts and project table to the same matched session set` | e2e-through-ui | Every panel on the returned page reflects the same narrowed set — none stays on the full set |
| AC-06 — happy path, model distribution | `per-model token/session distribution uses the same dedup rule as the summary` (unit); `models distribution bar matches the summary's token total` (e2e-through-ui) | unit + e2e-through-ui | No discrepancy between the models-bar numbers and the summary numbers for the same fixture |
| AC-07 — happy path, fallback label | `session with no stored label and no aiTitle falls back to "untitled · first 8 chars of id"` (unit); `session list row shows the fallback label, not a raw UUID` (e2e-through-ui) | unit + e2e-through-ui | Fallback label text shown exactly, never an empty or bare-UUID row |
| AC-08 — resiliency, truncated active write | `parser tolerates an incomplete last line — including a file with zero complete lines — without flagging the session corrupted` | unit | 0 false "corrupted" results on a session with only its last line incomplete, including the zero-complete-lines case |
| AC-09 — happy path, server-local day boundary | `daily grouping uses the server's local timezone and a session's first-record timestamp, not UTC and not file mtime` | unit | Day-bucket assignment matches hand-computed boundaries for UTC timestamps that fall on different local calendar days |
| AC-10 — happy path, theme no-flash | `theme-selection logic applies the system theme with no saved preference, and the saved explicit choice otherwise` | unit | Correct theme resolved for both the "no preference yet" and "explicit choice saved" cases |
| AC-11 — happy path, limit bounds | `limit parser resolves out-of-range/non-numeric input to the default 50 with an explanation, silently clamps anything above 1000, and passes a valid value through unchanged` | unit | All three branches produce the spec'd value and explanation state |
| AC-12 — error, empty/unreadable project | `missing or empty projects home renders the empty state; an unreadable or symlinked project is skipped and added to the shared skipped counter` | integration | No crash on a missing/empty projects dir; a bad project is skipped and lands in the same shared counter as AC-02 |
| AC-13 — cross-context, label-store priority | `label priority resolves stored label, then aiTitle, then the AC-07 fallback; a missing/unreadable store behaves as an empty store, not an error` | unit | Priority order honored for every combination; missing/corrupt store never throws or blocks the page |
| AC-14 — happy path, search | `case-insensitive substring search over label and aiTitle narrows the result set; no match yields the "nothing found" empty state` | unit | Correct narrowing on a match; the named empty state (not a blank page) on no match |
| AC-15 — happy path, project table | `project table aggregates session count, token sum (AC-01 rule) and sparkline per project, sorted by token sum descending` | unit | Rows carry the correct per-project numbers and are ordered by token sum, largest first |

## Edge cases / error paths

- Missing `CLAUDE_HOME` projects home directory entirely → empty state rendered, not a 500 (AC-12).
- Malformed JSONL with the bad line **not** at the end of the file (mid-file corruption) → treated identically to a fully empty file: the whole session is skipped, never partially trusted (AC-02).
- `AGENT_OPS_HOME/sessions.json` missing, empty, or unreadable → treated as an empty label store, never an error page (AC-13).
- `limit` query param non-numeric or `< 1` → explained fallback to the default 50, never a silent wrong count (AC-11).
- `limit` query param `> 1000` → silently clamped to the 1000 ceiling, no error message shown (AC-11).
- Symlinked or permission-denied project folder → skipped from the project table, counted in the shared "skipped" counter, page still renders everything that did read (AC-12).

## Test data

- Seed strategy: `fixtures/claude-home/` (existing synthetic session JSONL tree, extended by task T1 with the corrupted-mid-file, truncated-tail, nested-subagent-transcript, and symlinked/unreadable-project cases this plan's integration rows need) plus a new `fixtures/agent-ops-home/sessions.json` fixture for the label-store lookup tests (AC-13), mirrored the same way `test/helpers.js` already pins `CLAUDE_HOME`.
- Integration dependency: the real local filesystem under `fixtures/` — `scan.js` / `parse.js` / `store.js` read actual files and directories (including the symlink and the truncated file), never a mocked `fs`. This is the ephemeral-real-dependency equivalent for a filesystem-backed app with no database.
- Cleanup boundary: fixtures are static and checked into the repo (read-only input, never mutated by a test) — no teardown needed. The only mutable state is the in-memory memoization (ADR-0006); each test file gets a fresh process via `startServer()` so memoization never leaks between files. After adding/editing any fixture, run `scripts/pin-fixture-mtimes.mjs` (per `AGENTS.md`: "Git не зберігає mtime") so the mtime-dependent sort assertions (AC-11, AC-15) stay deterministic across a fresh clone.

## NFR validation (load)

- NFR: p95 server response time ≤ 500 ms on a warm cache, ~200-session fixture (spec §6 "Latency p95") → scenario: issue two consecutive `GET /` requests against the fixture (first warms the in-memory memoization per ADR-0006, second is measured), assert the measured response time's p95 ≤ 500 ms using the timing instrumentation already in the repo's test suite — **informational report, not a hard CI gate**, exactly as spec §6 states ("не жорсткий CI-гейт, щоб не валити збірку через час на повільнішій машині CI").
- NFR: Throughput / Availability → `<!-- N/A: spec §6 marks both N/A — one local developer, one browser, no concurrent load and no uptime SLO. -->`

## CI placement

- On every PR (`npm run verify`, the repo's only gate): all unit, integration and e2e-through-ui suites, plus the p95 benchmark running inline but non-blocking (logs its number, never fails the build on threshold).
- On schedule / pre-release: none beyond the above — this is a manually-started local tool (`npm start` / `npm run dev`) with no deploy pipeline (`Availability: N/A`, `sad.md` §7); revisit this section only if a later roadmap step adds one.
