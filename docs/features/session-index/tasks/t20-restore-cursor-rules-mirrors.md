---
id: T20
title: "Restore .cursor/rules/*.mdc mirrors deleted outside their own commit"
layer: "infra"
deps: []
blocks: []
acs: []
files_hint: [".cursor/rules/javascript.mdc", ".cursor/rules/tests.mdc", ".cursor/rules/views.mdc"]
owner: "maintainer"
estimate: "XS"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T20 — Restore .cursor/rules/*.mdc mirrors deleted outside their own commit

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Непов'язане видалення `.cursor/rules/*.mdc` сховане в docs-коміті".

## Why (fix, not a new feature)

`.cursor/rules/javascript.mdc`, `tests.mdc`, and `views.mdc` were deleted inside an unrelated
docs commit on this branch (a `clarify: session-index CONTEXT.md` commit). `AGENTS.md` ("Правила
за зонами") still states that `.cursor/rules/*.mdc` mirror `.claude/rules/*.md` for Cursor users —
the deletion is out of scope for this feature, hidden inside a commit whose message doesn't
mention it, and leaves that AGENTS.md claim false.

## Checklist

- [ ] Restore `.cursor/rules/javascript.mdc`, `.cursor/rules/tests.mdc`, `.cursor/rules/views.mdc`
  as mirrors of the current `.claude/rules/javascript.md`, `.claude/rules/tests.md`,
  `.claude/rules/views.md` (same content, `.mdc` extension/frontmatter per whatever format the
  prior versions used — check `git log -p` on the deleting commit for the exact prior content).
- [ ] No other changes to `.claude/rules/*.md` in this task — this restores the mirror, it
  doesn't re-author the rules.

## Definition of Done

- [ ] `.cursor/rules/javascript.mdc`, `tests.mdc`, `views.mdc` exist again and match their
  `.claude/rules/` counterparts.
- [ ] `npm run verify` green (this task touches no test-relevant code).
