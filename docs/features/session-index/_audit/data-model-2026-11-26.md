# data-model audit — session-index — 2026-11-26

## Outcome: N/A, no schema change, zero staged migrations

This is the documented valid "no schema change" outcome (data-model skill protocol step 9), not a
skipped or failed run.

## Why

- `docs/architecture-map.md` §Stack frontmatter: `migration_tool: ""`. §Persistence / DB access:
  «немає БД; джерело правди — файли на диску, синхронний `node:fs`». §Migrations: «немає (немає
  БД, немає схеми)».
- `AGENTS.md` §Межі: «Нових залежностей не додаємо без рішення людини. Зараз вона рівно одна,
  `express`» and the repo intro: «Баз даних... немає». Adding a database/migration tool would
  cross a boundary this stage cannot unilaterally cross.
- `docs/adr/0002-dashboard-store-outside-agent-home.md` (Accepted, repo-root): the one stateful
  file this app owns (`AGENT_OPS_HOME/sessions.json`) explicitly has no migration concept —
  «значення розширюється новими полями без міграції формату».
- `docs/adr/0006-in-memory-memo-no-persisted-cache.md` (Accepted, repo-root): the computed session
  facts are memoized in memory only, never written to disk.
- `docs/features/session-index/sad.md §6`: all four sequence flows (page open + scan edge cases,
  cross-panel aggregation, filter/search/label/limit, theme switch) are read-only — none carries a
  `persist`/write note.

## Staged migrations

None. No `docs/features/session-index/migrations/` directory was created — there is nothing to
stage.

## Convention deviations

None — this run follows the repo's existing "no database" convention; it does not introduce one.

## Drift findings

None checked — drift detection compares a domain layer against a DB schema; neither exists for
this feature.

## Open `<!-- TBD -->` markers

None in `data-model.md`.

## What `implement` needs to know

- No migration to promote.
- The fixture gap noted in `data-model.md` §Test fixtures (a temp `AGENT_OPS_HOME` + fixture
  `sessions.json`, mirroring `test/helpers.js`'s existing `CLAUDE_HOME` fixture pinning) is left for
  `tasks`/`implement` to wire as plain JS fixtures, not a migration seed.

## Next stage

`/sdd:api session-index` — expected to also be N/A (no contract change: this feature has no
backend-service surface beyond the existing `GET /` route, and `target_surfaces: [web-frontend]`
per `sad.md` means `api` *consumes*, never authors, a backend contract — see `surfaces.md`'s gating
table). `api` should confirm this itself; `data-model` does not skip it on `api`'s behalf.
