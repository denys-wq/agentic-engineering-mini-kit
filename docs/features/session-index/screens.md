---
status: draft
feature_size: "L"
tool: "code"
updated_at: "2026-11-26"
---

# Screens — session-index

> The canonical **screen manifest** — every screen in every state — produced by `screens` (between
> `api` and `tasks`) and read by `tasks` (each `ui` task cites SCR ids + states), `implement`
> (builds the screen to the declared states) and `review` (the built screen must match this).
> Downstream stages reference **only this manifest** — never the raw design file.

## Source

- **Tool:** code (from `docs/design-system.md` — no Figma/Pencil file for this project; CSP forbids
  external design-tool resources, the component inventory already lives in the repo).
- **File:** inline wireframes below.

## Screens

### SCR-01 — Dashboard (home)

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | Sessions exist in the current 30-day period, project home dir is readable (AC-01, AC-04, AC-06, AC-07, AC-09, AC-13, AC-15; Critical flow 1 "усі файли валідні" + Critical flow 2) | Shell, Page heading + summary, Stat strip, Chart (×2: sessions by project, tokens by type), Share bar (models-bar) + Project marks, Toolbar + Segmented links (limit), Data table (projects) + Project cell + Sparkline, Data table (session list), Theme toggle, Icons, Focus ring | wireframe below |
| empty — no projects/sessions | Projects home dir missing or empty, or no sessions fall in the 30-day period (AC-12; `sad.md` Critical flow 1, `alt` "домашня тека проєктів відсутня або порожня") | Shell, Page heading + summary, Empty state (`empty()`) | wireframe below |
| empty — search no match | A search query is entered and matches neither `label` nor `aiTitle` on any session (AC-14; Critical flow 3, `alt` "пошуковий запит введено і збігів немає") | Shell, Toolbar (search retains the typed query), Empty state (`empty()`) | wireframe below |
| partial — skipped items | One or more sessions are corrupted / empty, or one or more projects are unreadable / a symlink (AC-02, AC-12; Critical flow 1, `alt` branches "проєкт нечитабельний", "файл сесії порожній або пошкоджений не на кінці") | Shell, Note (skipped count, expandable to file names + reason), + the full default panel set (the page is never blocked — it renders everything that *did* read) | wireframe below |
| validation — invalid limit | `limit` query param is non-numeric or out of 1–1000 (AC-11; Critical flow 3, `alt` "параметр ліміту менше 1 або нечисловий") | Shell, Note (explains the fallback), + the full default panel set with limit = 50 | wireframe below |
| loading | — | — | N/A: `docs/design-system.md` §Interaction — "Loading: немає. Сторінка рендериться на сервері цілком" (SSR, ADR-0003); there is no partial/streaming render to show a skeleton for. |
| error (page-level, blocking) | — | — | N/A: `docs/design-system.md` §Interaction — "Errors: page-level. Помилки читання джерела не зупиняють сторінку" — every read failure (AC-02/AC-12) is absorbed into the **partial — skipped items** state above via `Note`, never a dedicated error screen. |

Not a separate screen state (cosmetic, orthogonal to every state above): the **theme toggle**
(light / dark / system, ADR-0004) applies to all five real states identically — the wireframes
below are theme-agnostic. A `limit` value above 1000 (AC-11, silent clamp) also renders
pixel-identical to **default** — no distinct visual state, so no separate row.

```text
+----------------------------------------------------------------------+
| Shell: brand mark · "agent-ops-dashboard"      [source badge] [nav] |
+----------------------------------------------------------------------+
| Dashboard                                           [theme toggle]  |
| Showing last 30 days                                                 |
+----------------------------------------------------------------------+
| [ 42 sessions ] [ 18 active days ] [ 310 turns ] [ 1.2M tokens ]     |  <- Stat strip (AC-01)
+----------------------------------------------------------------------+
| Toolbar: [ All projects v ] [ search______ ] [ limit: 50 100 All ]  |  <- Segmented links (AC-05/11/14)
+----------------------------------------------------------------------+
| Sessions by project (chart)      | Tokens by type (chart)           |  <- Chart x2 (AC-02/AC-09)
+----------------------------------------------------------------------+
| [=== models share bar ===]  claude-opus 60%  claude-sonnet 40%      |  <- Share bar (AC-06)
+----------------------------------------------------------------------+
| Projects                                                              |
| * agent-ops-dashboard   12 sessions   410K tok   [sparkline]        |  <- Data table + Project
| * other-project          8 sessions   120K tok   [sparkline]        |     cell + Sparkline (AC-15)
+----------------------------------------------------------------------+
| Sessions                                                              |
| Fix the sparkline bug         agent-ops  2h ago   12K tok           |  <- Data table (session
| без назви · a1b2c3d4         other-proj  1d ago    3K tok           |     list) (AC-07/AC-13)
+----------------------------------------------------------------------+
| Footer: reads CLAUDE_HOME, read-only                                 |
+----------------------------------------------------------------------+
```

```text
+----------------------------------------------------------------------+
| Shell                                            [theme toggle]      |
+----------------------------------------------------------------------+
| Dashboard                                                             |
+----------------------------------------------------------------------+
|                    No sessions found in CLAUDE_HOME                  |  <- empty() (AC-12)
|                    for the last 30 days.                             |
+----------------------------------------------------------------------+
```
(same shell for **empty — search no match**, with the toolbar's search box still showing the typed
query and the empty-state sentence reading "No sessions match <query>." instead.)

```text
+----------------------------------------------------------------------+
| Shell                                            [theme toggle]      |
+----------------------------------------------------------------------+
| Dashboard                                                             |
+----------------------------------------------------------------------+
| Note: 3 items skipped (unreadable or corrupted) — show details       |  <- Note (AC-02/AC-12)
+----------------------------------------------------------------------+
| ... rest identical to default, built from what DID read ...          |
+----------------------------------------------------------------------+
```

```text
+----------------------------------------------------------------------+
| Shell                                            [theme toggle]      |
+----------------------------------------------------------------------+
| Dashboard                                                             |
+----------------------------------------------------------------------+
| Note: limit "abc" is not valid — showing default 50                  |  <- Note (AC-11)
+----------------------------------------------------------------------+
| ... rest identical to default, with limit = 50 applied ...           |
+----------------------------------------------------------------------+
```

## New components

None — all five states compose the existing `docs/design-system.md` inventory (Shell, Page
heading + summary, Stat strip, Chart, Share bar, Toolbar + Segmented links, Note, Empty state,
Data table + Project cell + Sparkline, Theme toggle, Icons, Focus ring).
