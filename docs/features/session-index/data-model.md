---
status: Draft
owner: "maintainer"
reviewers: []
updated_at: "2026-11-26"
feature_size: "L"
---

# Data model — session-index

## N/A — no database, no schema change

This step introduces **no relational schema and no migrations**. The architecture has no database
at all (`docs/architecture-map.md` §Stack: `migration_tool: ""`; §Persistence: «немає БД; джерело
правди — файли на диску»), and `AGENTS.md` §Межі forbids adding one («Баз даних... немає»; «Нових
залежностей не додаємо без рішення людини»). This is a repo-level constraint, not a decision scoped
to this feature.

Every data source `session-index` touches is read via plain file I/O, never SQL:

- **`CLAUDE_HOME`** — the coding agent's own JSONL session logs. External, read-only, allowlisted
  fields only (ADR-0001, repo-root). This app never writes here and never will.
- **`AGENT_OPS_HOME/sessions.json`** — the dashboard's own store (ADR-0002, repo-root), a single
  JSON file keyed by session id. This step only **reads** it (`lib/store.js`, lookup-only, per
  spec §3 non-goals); writing/editing is step 4 "workspace".

Confirms with `sad.md §6`: none of the four sequence flows carries a `persist`/write note — every
flow reads `CLAUDE_HOME` and/or `AGENT_OPS_HOME/sessions.json` and renders; nothing is written back.
ADR-0002 also states the JSON value shape explicitly extends with new fields **without a migration
step** («значення розширюється новими полями без міграції формату») — so even the one stateful file
this app owns has no schema-migration concept to design against.

## Logical shape of the one stateful file (for `lib/store.js`, not a DB schema)

Documented for completeness only — this is a JSON object shape, not a table, and carries no index
or migration implications:

```
AGENT_OPS_HOME/sessions.json
{
  "<sessionId>": {
    "label": "<string, optional>"
    // further fields (tags, notes, bookmark) are step-4 "workspace" scope — AC-13 only reads `label`
  }
}
```

- **Key:** session id (UUID from the `CLAUDE_HOME` session filename) — not an app-generated PK.
- **Lookup:** O(1) object-key access by `lib/store.js`; no query planner, no index to design.
- **Missing/empty/unreadable file:** per AC-13, treated as an empty store, never an error.

## ER diagram

<!-- N/A: no relational entities — see "N/A" section above. -->

## Entities

<!-- N/A: no SQL entities. See "Logical shape" above for the one JSON-file record this step reads. -->

## Indexes

<!-- N/A: no database, so no index to design. Lookup is O(1) key access (see above). -->

## Migrations

<!-- N/A: zero staged migration files in docs/features/session-index/migrations/ — there is no
schema to create, alter, or roll back. This is the documented valid "no schema change" outcome
(data-model skill protocol step 9), not a skipped step. -->

## Test fixtures

No SQL seeds. For the label-priority tests (AC-07/AC-13), `implement` will need a way to stand up
a temporary `AGENT_OPS_HOME` pointing at a fixture `sessions.json` (mirroring how `test/helpers.js`
already pins `CLAUDE_HOME` to `fixtures/claude-home`) — a plain JS fixture object written to a temp
file, not a migration seed. Left for `implement`/`tasks` to wire; no PII (session ids + `label`
strings only, synthetic).
