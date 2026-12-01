---
id: T15
title: "views/session-index.js — add a real UI control for the project filter"
layer: "ui"
deps: []
blocks: []
acs: ["AC-05"]
files_hint: ["views/session-index.js", "test/session-index-view.test.js"]
owner: "maintainer"
estimate: "S"
context_budget: "S"
status: "done"
step: "COMMIT"
---

# T15 — views/session-index.js — add a real UI control for the project filter

## Place in the sequence

- **Blocked by:** none · **Blocks:** none · **Wave:** review follow-up, independent of T1–T11.
- **Source:** `docs/features/session-index/_review/review-2026-11-26.md`, finding "Немає UI-елемента для фільтра за проєктом".

## Why (fix, not a new feature)

`renderToolbar` (`views/session-index.js:168-189`) only shows "Project: X · clear" once
`?project=` is already in the URL; nothing on the page links to `?project=<dir>` in the first
place, and the project rows in `renderProjectsTable` (line 217) are plain text. AC-05's Given
("розробник звужує перелік фільтром за проєктом") is reachable today only by hand-editing the
URL — `screens.md`'s SCR-01 default-state wireframe declares a `[ All projects v ]` toolbar
control that doesn't exist in the rendered output.

## Acceptance criteria touched

### AC-05 (US-03) — cross-context
> **Given** розробник звужує перелік фільтром за проєктом або пошуковим запитом **When** фільтр
> чи пошук застосовано **Then** і таблиця проєктів, і графіки за днями, і зведення над ними
> показують числа, узгоджені з тим самим звуженим набором сесій.

(The aggregation side of AC-05 is already correct per T6/T11 — this task is the missing *entry
point* into that filter.)

## Checklist

- [ ] `renderProjectsTable` — each project-name cell becomes a link built with
  `buildQuery({ project: row.project, q, limit })` (reuse the existing `buildQuery` helper; pass
  `q`/`limit` through from the current `filters`, matching the pattern already used for the limit
  segmented control).
- [ ] No new UI framework/library — plain `<a href>`, consistent with every other filter link on
  the page (`.claude/rules/views.md`: values through `esc()`, CSP in `layout()` untouched).
- [ ] `renderToolbar`'s existing "Project: X · clear" chip stays as the *active-filter* indicator;
  this task only adds the way *into* a project filter, not a second display of the active one.

## Definition of Done

- [ ] `test/session-index-view.test.js` — a project row's rendered `<a href>` contains
  `project=<encoded-project>` (and preserves `q`/`limit` if set).
- [ ] `npm run verify` green.
