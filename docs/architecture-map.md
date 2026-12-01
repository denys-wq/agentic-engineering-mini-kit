---
status: current
mode: current
updated_at: "2026-11-02"
reflects_commit: "ebab14a"
language: "javascript (node >=22, esm)"
build_cmd: ""
test_cmd: "npm run verify"
lint_cmd: ""
migration_tool: ""
frontend: "server-rendered html + vanilla css (no framework)"
---

# Architecture map — agent-ops-dashboard

> Поточна архітектура (що є зараз), побудована `survey` і читана `specify` / `design` /
> `data-model` / `implement`. Онови через `survey`, коли репозиторій відійде за межі
> `reflects_commit`. `AGENTS.md` у корені — авторитетний рукописний документ меж і конвенцій;
> ця карта з ним узгоджена, а не замінює його (див. §Узгодження нижче).

## Stack

- Мова / runtime: JavaScript, ESM (`"type": "module"` у `package.json`), Node ≥22 (`.nvmrc` — 24; CI ганяє 22, 24, 26)
- Фреймворки: express 5.2.1 — єдина залежність
- Build / test / lint: build немає (без бандлера); тест — `npm run verify` → `node --test "test/*.test.js"` (вбудований `node:test`); лінтера немає, ворота — тести

## C4 — система як вона є

```mermaid
C4Container
    title Поточні контейнери — agent-ops-dashboard
    Person(dev, "Розробник", "дивиться дашборд локально")
    Container(server, "server.js", "Express", "маршрути + складання HTML-сторінок")
    Container(views, "views/layout.js", "JS (SSR)", "HTML-шар: layout(), esc(), icon(), empty()")
    Container(lib, "lib/", "JS", "реєстр джерел + адаптер Claude Code")
    Container(public, "public/", "CSS + JS", "стилі й клієнтський theme.js")
    ContainerDb(claudeHome, "CLAUDE_HOME", "файлова система", "сесії coding-агента, лише читання")
    Rel(dev, server, "HTTP, 127.0.0.1")
    Rel(server, lib, "import (реєстрація адаптера + claudeHome())")
    Rel(server, views, "layout(), res.send()")
    Rel(server, public, "express.static")
    Rel(lib, claudeHome, "readFileSync / readdirSync / lstatSync")
```

## Module inventory

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| server | `server.js` | маршрути + composition | `server.js:4,13-24` | Express routes, health endpoint, складання сторінок |
| sources registry | `lib/sources.js` | registry | `lib/sources.js:10-28` | `registerSource()` / `listSources()`, Map у замиканні |
| claude adapter | `lib/claude/index.js` | adapter | `lib/claude/index.js:14-18` | `claudeHome()`, реєстрація на імпорті |
| views | `views/layout.js` | HTML-шар (SSR) | кінцева точка, не імпортує `lib/*` | `layout()`, `esc()`, `icon()`, `empty()`, CSP-заголовок |
| public assets | `public/style.css`, `public/theme.js` | styling / client script | `express.static` у `server.js` | design tokens, компоненти, перемикач теми |
| test harness | `test/` | test infra | `npm run verify` | `helpers.js` (startServer, fixtureHome), `oracle.js` (факти з диска без shell) |
| scripts | `scripts/` | standalone | `preverify`/`predemo` hooks, `npm run demo` | `demo.mjs`, `pin-fixture-mtimes.mjs`, `cert-check.mjs`, `verify-hook.mjs` |

## Conventions (cited)

- **Module wiring / registration:** нове джерело = `lib/<vendor>/index.js`, що викликає `registerSource()` на імпорті — `lib/claude/index.js:14-18`; без явного `import` у `server.js` адаптер не зареєструється
- **Error handling:** `throw new Error(...)` без кастомних класів — `lib/sources.js:14`; `try { ... } catch { continue; }` без привʼязки змінної — `test/oracle.js:17`
- **IDs:** адаптер має `id` (slug-like) + `label` (читаний текст) — `lib/claude/index.js:14-18`
- **Persistence / DB access:** немає БД; джерело правди — файли на диску, синхронний `node:fs` (`readFileSync`, `readdirSync`, `lstatSync`) — `lib/claude/index.js:6-8`
- **Migrations:** немає (немає БД, немає схеми)
- **Tests:** `node:test` + `node:assert/strict`, файли `test/*.test.js`, підйом застосунку через `test/helpers.js:startServer()` на фікстурах — `test/skeleton.test.js:1-12`
- **Inter-module communication:** прямі викли/імпорти, без подій і HTTP між модулями — `server.js:4`
- **UI / styling:** vanilla CSS-токени в `public/style.css`, без CSS-in-JS і фреймворку; HTML-шар рядками в `views/layout.js` — `views/layout.js:58-94`

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|
| CLAUDE_HOME | файлова система (`~/.claude` або `$CLAUDE_HOME`) | синхронний `node:fs` у `lib/claude/index.js` | лише читання; застосунок нічого туди не пише (виняток: `scripts/pin-fixture-mtimes.mjs`, чіпає лише фікстури в репо) |

Окремої БД немає — це свідоме архітектурне рішення, задокументоване в `docs/adr/0001-read-only-agent-home-closed-field-list.md` і `docs/adr/0002-dashboard-store-outside-agent-home.md`.

## Frontend / UI foundation

- **Component library / design system:** власний, у коді — `public/style.css` + `docs/design-system.md` (living document); без Figma, без CSS-in-JS
- **Design tokens:** CSS-змінні — фон, surface, accent (petrol), text, `--mark-0`…`--mark-5` (кольори проєктів за рангом), `--tok-out`/`--tok-in`/`--tok-cache` (типи токенів), spacing scale `--s1`…`--s7` — `public/style.css:3-72`
- **Styling approach:** ванільний CSS, один файл, без бандлера — `public/style.css`
- **Shared primitives:** shell/`layout()` (header+main+footer), icon-спрайт (11 іконок), source badge, navigation, theme toggle, page heading, toolbar, segmented links, empty state, data table, stats strip — інвентар у `docs/design-system.md`, реалізація в `views/layout.js:12-98` і `public/style.css`
- **State / data-fetching:** немає; сервер рендерить HTML, клієнтський JS лише для theme toggle (`public/theme.js`, localStorage)
- **Closest UI precedent:** поточний skeleton-екран — `layout()` з порожнім станом `empty('No slice is wired up yet.')` (`server.js:20`, `views/layout.js:96-98`)

## Where things live / closest precedents

- Нове джерело даних → `lib/<vendor>/index.js`, модельоване на `lib/claude/index.js` (`lib/claude/index.js:14-18`); не забути `import` у `server.js`, інакше `listSources()` його не покаже
- Нова сторінка → рядок HTML → `layout({ title, body, ... })` → `res.send()`, як у `server.js:13-24`
- Новий UI-компонент → клас у `public/style.css`, задокументований у `docs/design-system.md`, композиція з існуючих токенів/примітивів, а не з нуля
- Нові тести → `test/*.test.js`, через `test/helpers.js` (підйом сервера) і `test/oracle.js` (факти з диска, без shell-утиліт)

## Constraints & known tech-debt

- Рівно одна залежність (`express`); нову без окремого рішення людини не додавати — `AGENTS.md` §Межі
- CSP (`default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:`) і привʼязка до `127.0.0.1` в `layout()` — не послаблювати без окремого рішення — `views/layout.js:66`
- Застосунок лише читає `CLAUDE_HOME`; запис туди заборонений (виняток — скрипт вирівнювання mtime фікстур)
- Git не зберігає mtime фікстур — `preverify`/`predemo` вирівнюють дати через `scripts/pin-fixture-mtimes.mjs`; тест, запущений іншим шляхом, повинен спершу виконати цей скрипт
- CI ганяє `verify` на Linux/macOS/Windows — у тестах заборонені shell-утиліти (`find`, `grep`, `wc`, `jq`); для підрахунків з диска є `test/oracle.js`
- Поки реалізовано лише skeleton (health endpoint + порожня головна сторінка); реальні фічі дашборду — за `docs/roadmap.md`

## Reconciliation with the authored architecture doc

Рукописний документ меж і конвенцій — корінний `AGENTS.md` (через `CLAUDE.md`). Ця карта з ним узгоджена: межі (лише читання `CLAUDE_HOME`, без БД/автентифікації/збірки фронтенду, одна залежність), конвенції (ESM, named exports, синхронний `node:fs`, англійський код) і карта розташування файлів (`server.js`, `lib/`, `views/`, `public/style.css`, `test/`, `scripts/`) співпадають з тим, що виявив скан. Розбіжностей не знайдено.
