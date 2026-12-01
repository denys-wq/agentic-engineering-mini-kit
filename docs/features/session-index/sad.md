---
status: Draft
owner: "maintainer"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-11-25"
feature_size: "L"
target_surfaces: ["web-frontend"]
---

# Software Architecture Document — session-index

## 1. Introduction and goals

**Intent.** Розробник, який щодня працює з coding-агентом, за кілька тижнів накопичує десятки сесій у кількох проєктах; з самого переліку файлів на диску не видно, про що була сесія, скільки вона коштувала і чи варто до неї повертатися. Цей крок будує головну сторінку дашборду — зведення за останні 30 днів, графіки активності, таблицю проєктів і перелік сесій з людськими назвами, пошуком і фільтром — рахуючи все on-demand з `CLAUDE_HOME`, без бази даних і без витоку тексту розмови.

**Top quality goals (1-liners; full scenarios в §10, по одному QG на кожну):**

1. Read performance на теплому кеші — p95 час відповіді ≤ 500 ms на домашній теці з ~200 сесіями (spec §6 NFR).
2. Точність токенів — 0 подвійного рахунку: той самий `message.id` рахується рівно раз.
3. Приватність закритого переліку полів — жодне поле поза allowlist ADR-0001 ніколи не зʼявляється на сторінці чи в логах.
4. Стійкість до активного запису — сесія, яку агент дописує саме зараз, не позначається «пошкодженою».

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| розробник (CONTEXT.md) | відкриває дашборд, шукає й ідентифікує потрібну сесію | No |
| Security Lead | перевіряє межу приватності ADR-0001 і §6.1 Security review перед релізом | No |
| Tech Lead | SAD approval | Yes |

<!-- Decision overrides (¶4) — немає, цей прохід нічого не перевизначає. -->

## 2. Constraints

**Technical.**
- JavaScript, ESM (`"type": "module"`), Node ≥22 (`.nvmrc` — 24; CI ганяє 22/24/26)
- Express 5.2.1 — єдина залежність, без фреймворка фронтенду і без бандлера
- Робота з файлами лише синхронна (`node:fs`: `readFileSync`, `readdirSync`, `lstatSync`); `node:fs/promises` у репо немає
- Архітектурна конвенція: без шарів/класів — маршрути в `server.js`, HTML-шар у `views/`, джерела даних у `lib/<vendor>/`, стан живе в замиканні модуля (`architecture-map.md` §Stack, §Conventions)

**Organisational.**
- Крок 1 роадмапу (`docs/roadmap.md`), розмір L, маршрут `full` (`.size`/`.route`)
- Дедлайну немає — роадмап living-документ без дат
- Команда: один maintainer (власник `AGENTS.md`)

**Conventions.**
- `AGENTS.md` (через `CLAUDE.md`) — межі й конвенції репозиторію
- `.claude/rules/javascript.md`, `.claude/rules/tests.md`, `.claude/rules/views.md` — ESM з префіксом `node:`, лише named exports, `catch` без привʼязки до змінної, `esc()` для будь-якого значення з даних у HTML

**Regulatory / external.**
- Data classification: confidential (spec §6.1) — журнали відбивають реальну роботу в кодових базах розробника
- Жодних зовнішніх регуляторних вимог; внутрішня межа приватності — закритий перелік полів ADR-0001
- Security review: Required перед релізом цього кроку (spec §6.1)

## 3. Context and scope

Локальний дашборд, що читає домашню теку coding-агента Claude Code (`CLAUDE_HOME`) і рендерить на сервері головну сторінку зі зведенням, графіками, таблицею проєктів і переліком сесій за останні 30 днів — для одного розробника на його машині, без мережі й без облікових записів.

<!-- brownfield: architecture-map.md фіксує лише skeleton (health endpoint + порожня головна сторінка); реальні модулі цього кроку (`lib/claude/` розширення, `lib/store.js`, `views/session-index.js`) ще не написані — карта є, код під неї ще ні. -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| розробник | Person | відкриває дашборд у браузері на `127.0.0.1`, переглядає/фільтрує/шукає |
| CLAUDE_HOME | System (external, інший процес і життєвий цикл — пише туди лише Claude Code) | дашборд лише читає сесії через allowlist полів ADR-0001 |

**C4 Context (L1):**

```mermaid
C4Context
    title session-index — System Context

    Person(dev, "Розробник", "відкриває дашборд локально, шукає сесію")

    System(app, "agent-ops-dashboard", "локальний дашборд над логами сесій coding-агентів")
    System_Ext(claudeHome, "CLAUDE_HOME", "домашня тека Claude Code — JSONL-файли сесій за проєктами")

    Rel(dev, app, "Переглядає зведення, графіки, таблицю проєктів і перелік сесій", "HTTP, 127.0.0.1")
    Rel(app, claudeHome, "Сканує і читає лише allowlist-поля", "readFileSync/readdirSync/lstatSync")
```

Розробник відкриває дашборд у браузері на `127.0.0.1`; система сама сканує `CLAUDE_HOME`, рахує все on-demand (сервер-рендер, ADR-0003) і ніколи туди не пише. Зовнішніх сервісів, мережевих викликів чи ідентити-провайдера немає — єдина зовнішня система це сама домашня тека агента, і межа довіри проходить рівно по allowlist полів ADR-0001. Власний стор дашборду (`AGENT_OPS_HOME/sessions.json`, ADR-0002) — це **не** друга зовнішня система: це внутрішній датастор нашого ж застосунку (ми самі пишемо туди в майбутніх кроках), тому на C4 Context він не показаний; його видно лише в §5 C4 Container.

## 4. Solution strategy

**Top strategic choices (the seeds for ADRs):**

1. **Один SSR-контейнер, строгий CSP, стан у query-string** — дашборд це один Express-процес, що рендерить готовий HTML; немає окремого API, немає SPA. Target surface: `web-frontend` (єдина поверхня). Рішення вже зафіксоване репозиторій-рівневим [docs/adr/0003-server-rendered-html-csp-state-in-url.md](../../adr/0003-server-rendered-html-csp-state-in-url.md) — цей крок його успадковує, не перевідкриває.
2. **Лише читання `CLAUDE_HOME`, закритий перелік полів** — журнал читається рівно за allowlist (`message.id`, `usage`, `aiTitle`, `timestamp` тощо), ніколи текстові поля. Успадковано з [docs/adr/0001-read-only-agent-home-closed-field-list.md](../../adr/0001-read-only-agent-home-closed-field-list.md).
3. **Один спільний pipeline скан→парсинг→агрегація→фільтр, що живить усі панелі** (NEW → ADR-0001 цього кроку) — кожен запит сканує сесії за 30 днів, будує дедубльовані «факти» на сесію один раз, а зведення, графіки, розподіл за моделями, таблиця проєктів і перелік сесій виводяться з того самого звуженого набору. Гарантує AC-05 (крос-панельна узгодженість) структурою, а не дисципліною коду.
4. **Власні назви сесій — окремий JSON-стор поза `CLAUDE_HOME`, лише читання в цьому кроці** — успадковано з [docs/adr/0002-dashboard-store-outside-agent-home.md](../../adr/0002-dashboard-store-outside-agent-home.md); запис і UI редагування — крок 4 «workspace».
5. **In-memory мемоізація за шляхом+розміром+mtime, без диск-кешу** — успадковано з [docs/adr/0006-in-memory-memo-no-persisted-cache.md](../../adr/0006-in-memory-memo-no-persisted-cache.md); природно лягає на пайплайн №3: мемоізуються «факти» на рівні файлу сесії, фільтр/агрегація перераховуються дешево з мемоізованих фактів.

Кожне тактичне рішення нижче трасується до одного з цих пʼяти пунктів.

## 5. Building block view

Без класичного шарування: один SSR-контейнер (ADR-0003) — маршрути в `server.js`, HTML-шар у `views/`, джерела даних у `lib/<vendor>/`, стан живе в замиканні модуля — та сама конвенція, що вже є в репо (`architecture-map.md` §Conventions). Для цього кроку `lib/claude/` отримує внутрішній розподіл за відповідальністю (скан / парсинг / агрегація / фільтр), а над ним зʼявляються `lib/store.js` і `views/session-index.js` — зона вже названа в `docs/roadmap.md` §Execution path, хвиля 1. Фільтр (період+проєкт+пошук, AC-05/AC-14) живе разом з агрегацією в `lib/claude/metrics.js` і приймає мапу власних назв від `lib/store.js` як вхід — пошук має звіряти підрядок і з `label` (сховище), і з `aiTitle` (журнал), тож `metrics.js` не може фільтрувати, не маючи обох джерел одразу.

**Internal decomposition:**

```
lib/claude/
├── index.js        <claudeHome(), projectsDir(), registerSource() — без змін>
├── scan.js         <перелік проєктів + сесій верхнього рівня за 30 днів, лічильник «пропущено»>
├── parse.js        <tolerant JSONL-парсер: завершені рядки, недописаний лише останній — не помилка>
└── metrics.js      <allowlist-читання полів, dedup за message.id, агрегація по дню/моделі/проєкту,
                      фільтр (період+проєкт+пошук за label+aiTitle) — приймає мапу label від lib/store.js>
lib/
└── store.js        <читання AGENT_OPS_HOME/sessions.json (ADR-0002) — лише lookup label(id), без запису>
views/
└── session-index.js <композиція SCR-01: stats strip, два графіки, models bar, таблиця проєктів
                       (кольори за рангом активності, ADR-0005), перелік сесій, toolbar>
public/
├── style.css        <+ chart/sparkline/models-bar/mark токени, кольори проєктів за рангом (ADR-0005)>
├── theme.js          <існує — тема за системою до першого кадру, явний вибір у localStorage (ADR-0004)>
└── chart-tip.js      <новий — рендер підказки графіка з data-tip>
```

**C4 Container (L2):**

```mermaid
C4Container
    title session-index — Containers

    Person(dev, "Розробник")

    Container_Boundary(app, "agent-ops-dashboard") {
        Container(server, "server.js", "Express", "маршрут GET / + складання сторінки")
        Container(claude, "lib/claude/", "JS", "скан + tolerant-парсинг + allowlist + агрегація (pipeline)")
        Container(store, "lib/store.js", "JS", "lookup власних назв сесій")
        Container(views, "views/session-index.js", "JS (SSR)", "композиція SCR-01 у HTML")
        Container(assets, "public/", "CSS + JS", "стилі, theme.js, chart-tip.js")
    }

    ContainerDb(claudeHome, "CLAUDE_HOME", "файлова система", "сесії coding-агента, лише читання")
    ContainerDb(agentOpsHome, "AGENT_OPS_HOME", "файлова система (sessions.json)", "власні назви сесій, лише читання в цьому кроці")

    Rel(dev, server, "GET / з query (project?, q?, limit?)", "HTTP, 127.0.0.1")
    Rel(server, claude, "скан + агрегація фактів (dedup message.id)")
    Rel(server, store, "lookup label(id)")
    Rel(server, claude, "фільтр (період/проєкт/пошук за label+aiTitle, мапа від store) і ліміт")
    Rel(server, views, "layout(), res.send()")
    Rel(server, assets, "express.static")
    Rel(claude, claudeHome, "readFileSync/readdirSync/lstatSync")
    Rel(store, agentOpsHome, "readFileSync")
```

Один процес, один контейнер-межа: `server.js` — вхідна точка, яка звертається до `lib/claude/` за фактами сесій, до `lib/store.js` за власними назвами, і передає зібрані дані у `views/session-index.js` для рендеру. `public/` обслуговується статично й не бере участі в обчисленнях.

## 6. Runtime view

**Critical flow 1: Відкриття головної сторінки (з edge-case гілками скану)**

```mermaid
sequenceDiagram
    actor Dev as Розробник
    participant Server as server.js
    participant Claude as lib/claude (pipeline)
    participant Store as lib/store.js
    participant Views as views/session-index.js

    Dev->>Server: GET / (period фіксовано 30д, project?, q?, limit?)
    Server->>Claude: скан CLAUDE_HOME за 30 днів

    alt домашня тека проєктів відсутня або порожня
        Claude-->>Server: порожній набір
    else проєкт нечитабельний або символічне посилання
        Claude->>Claude: пропустити проєкт, додати до лічильника "пропущено"
        Claude-->>Server: факти решти сесій + лічильник
    else файл сесії порожній або пошкоджений не на кінці
        Claude->>Claude: пропустити сесію повністю, додати до лічильника "пропущено"
        Claude-->>Server: факти решти сесій + лічильник
    else недописаний лише останній рядок файлу
        Claude->>Claude: врахувати завершені рядки, не позначати "пошкодженою"
        Claude-->>Server: факти сесії з частковими сумами
    else усі файли валідні
        Claude-->>Server: повні факти сесій (dedup за message.id, allowlist)
    end

    Server->>Store: lookup label(id) для кожної сесії
    Store-->>Server: мапа власних назв
    Server->>Claude: застосувати фільтр (проєкт/пошук за label+aiTitle, передаю мапу label) і ліміт переліку
    Claude-->>Server: звужений набір + узгоджені суми (AC-05)
    Server->>Views: layout(summary, charts, models, projects, sessions)
    Views-->>Server: готовий HTML
    Server-->>Dev: 200 OK, сторінка SCR-01
```

Один щасливий шлях з усіма гілками скану вбудовано як `alt` — порожня тека проєктів, нечитабельний/символічний проєкт, пошкоджений файл, недописаний останній рядок і повністю валідний файл. Деталізація агрегації по панелях (Critical flow 2), фільтра/пошуку/підпису/лімiту (Critical flow 3) і перемикання теми (Critical flow 4) додана нижче стадією `sequences` — разом усі чотири потоки покривають кожен AC §5 спеки.

**Critical flow 2: Агрегація зведення, графіків, розподілу за моделями і таблиці проєктів з одного звуженого набору фактів**

```mermaid
sequenceDiagram
    autonumber
    participant Server as server.js
    participant Claude as lib/claude (pipeline)
    participant Views as views/session-index.js

    Note over Server,Claude: Precondition: усередині обробки того самого GET / (Critical flow 1) — звужений набір сесій після фільтра/пошуку/лейбла/лімiту вже готовий (Critical flow 3)
    Server->>Claude: агрегувати зведення, графіки, розподіл за моделями, таблицю проєктів зі звуженого набору

    alt поле запису поза allowlist ADR-0001
        Claude->>Claude: ігнорувати поле, як неіснуюче
    else файл сесії верхнього рівня теки проєкту
        Claude->>Claude: врахувати сесію й токени у зведенні та графіках за день
    else вкладений транскрипт підагента
        Claude->>Claude: виключити з лічильника сесій і токенів (AC-04)
    end

    Claude->>Claude: зведення: сесії, активні дні, ходи (унікальні message.id), сума полів usage з останнього запису на message.id (AC-01)
    Claude->>Claude: групувати день за часовим поясом сервера, за часовою позначкою першого запису сесії (AC-09)
    Claude->>Claude: розподіл токенів/сесій за моделями тим самим дедублікованим правилом, що й зведення (AC-06)
    Claude->>Claude: агрегувати факти проєктів (сесії, токени за AC-01, спарклайн) зі звуженого набору — уже є в pipeline, без зовнішнього читання
    Claude->>Claude: сортувати таблицю проєктів за сумою токенів від найбільшої до найменшої (AC-15)
    Claude-->>Server: узгоджений набір: зведення + два графіки + розподіл за моделями + таблиця проєктів
    Server->>Views: передати панелі для композиції SCR-01
    Views-->>Server: готовий фрагмент HTML
    Note over Claude,Views: Postcondition: зведення, графіки, модельний розподіл і таблиця проєктів побудовані з одного й того самого дедублікованого звуженого набору фактів (жодна панель не розходиться з іншою)
```

Цей потік — деталізація кроку «агрегація» всередині того самого запиту `GET /`, який Critical flow 1 вже показує як один наскрізний обмін; окремого клієнтського запиту тут немає (архітектура §4 п.1 — один SSR-процес, без API/SPA). Зведення (AC-01), графіки за днями (AC-09), розподіл за моделями (AC-06) і таблиця проєктів (AC-15) усі виходять із того самого звуженого набору фактів, який Critical flow 3 вже підготувало фільтром/пошуком/лімiтом — рахованого рівно один раз (dedup за `message.id`) і лише за полями allowlist ADR-0001 (AC-03); поле поза переліком ігнорується, а вкладений транскрипт підагента (AC-04) не додає ні сесію, ні токени. Факти проєктів уже лежать у `lib/claude` (pipeline) — `lib/store.js` тут не читається, бо воно відповідає лише за lookup власної назви (§5, Critical flow 3). Жодна з цих панелей не рахує свою власну версію набору — усі читають з результату одного й того самого обчислення (сад §4, рішення №3), тому розбіжності між панелями структурно неможливі.

**Critical flow 3: Фільтр, пошук, підпис сесії й ліміт переліку**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Розробник
    participant Server as server.js
    participant Claude as lib/claude (pipeline)
    participant Store as lib/store.js

    Note over Server,Claude: Precondition: повний набір фактів сесій за 30 днів уже зібрано (Critical flow 1)
    Dev->>Server: GET / з фільтром за проєктом і/або пошуковим запитом, і/або параметром ліміту (project?, q?, limit?)

    Server->>Store: lookup власної назви (label) для кожної сесії
    Store-->>Server: мапа label (порожня, якщо сховище відсутнє/нечитабельне — AC-13)

    Server->>Claude: визначити підпис за пріоритетом label зі сховища, потім aiTitle з журналу, потім "без назви · перші 8 символів id" (AC-07, AC-13)

    alt пошуковий запит введено і збігів немає ні в label, ні в aiTitle
        Claude-->>Server: порожній набір сесій
    else пошук або фільтр за проєктом звужує набір
        Claude->>Claude: застосувати той самий звужений набір до зведення, графіків і таблиці проєктів (AC-05)
        Claude-->>Server: звужений набір сесій + узгоджені панелі
    else без фільтра і без пошуку
        Claude-->>Server: повний набір сесій за період
    end

    alt параметр ліміту менше 1 або нечисловий
        Server->>Server: пояснити розробнику і повернутися до дефолту 50 (AC-11)
    else параметр ліміту понад 1000
        Server->>Server: мовчки обрізати до стелі 1000, без повідомлення (AC-11)
    else параметр ліміту валідний або відсутній
        Server->>Server: використати задане значення або дефолт 50 (AC-11)
    end

    Claude->>Claude: сортувати перелік за часом останньої зміни файлу, найновіші перші, обрізати до ліміту
    Claude-->>Server: перелік сесій з підписами
    Server-->>Dev: SCR-01 — рядки переліку сесій, або порожній стан "нічого не знайдено" за пошуком без збігів (AC-14)
    Note over Claude,Store: Postcondition: перелік, зведення, графіки й таблиця проєктів показують один і той самий звужений набір, а підпис кожної сесії визначено за фіксованим пріоритетом
```

Розробник відкриває дашборд з фільтром за проєктом, пошуковим запитом або параметром ліміту; `server.js` спершу просить `lib/store.js` за власними назвами, а `lib/claude` визначає підпис кожної сесії за пріоритетом (власна назва зі сховища → `aiTitle` журналу → запасний підпис, AC-07/AC-13) — відсутнє чи нечитабельне сховище власних назв просто дає порожню мапу, а не помилку. Якщо пошук не дав збігів — показується порожній стан «нічого не знайдено» (AC-14); якщо пошук чи фільтр звужує набір — те саме звуження переноситься на зведення, графіки й таблицю проєктів (AC-05), і саме цей звужений набір споживає Critical flow 2. Ліміт переліку має три гілки, узгоджені з AC-11: менше 1 чи нечисловий → пояснення й дефолт 50, понад 1000 → мовчазне обрізання до стелі без повідомлення, валідний чи відсутній → як є; результат сортується за mtime файлу, найновіші перші.

**Critical flow 4: Перемикання теми без мерехтіння (чисто клієнтський потік)**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Розробник
    participant Theme as public/theme.js

    Note over Dev,Theme: Precondition: сторінка SCR-01 завантажується вперше в цьому браузері
    Theme->>Theme: перевірити збережений вибір теми в localStorage

    alt збереженого вибору немає
        Theme->>Theme: застосувати системну колірну схему до першого кадру (AC-10)
    else збережений вибір є
        Theme->>Theme: застосувати збережену тему до першого кадру
    end

    Theme-->>Dev: сторінка відрендерена без видимого перемикання кольорів після першого кадру

    Dev->>Theme: клік на перемикач теми
    alt одинарний клік
        Theme->>Theme: перемкнути світлу/темну тему явно
        Theme->>Theme: зберегти вибір у localStorage цього браузера
    else подвійний клік
        Theme->>Theme: повернутися до системної теми
        Theme->>Theme: прибрати явний вибір з localStorage
    end
    Theme-->>Dev: SCR-01 у новій темі, без перезавантаження сторінки

    Note over Dev,Theme: Postcondition: тема відповідає системній або явному вибору цього браузера, а сервер і сховище даних не беруть участі взагалі - увесь стан теми живе в localStorage клієнта
```

Цей потік не торкається сервера чи сховища: при першому завантаженні `public/theme.js` перевіряє `localStorage` цього браузера і застосовує системну тему до першого кадру, якщо явного вибору ще немає (AC-10) — тому немерехтливо. Клік на перемикач або явно фіксує світлу/темну тему в `localStorage`, або (подвійний клік) повертає до системної теми й прибирає явний вибір; в обох випадках розробник лишається на тому самому SCR-01 без перезавантаження.

## 7. Deployment view

Один локальний Node-процес (`node server.js`, запущений вручну через `npm start`/`npm run dev`), без реплік, без балансувальника, слухає лише `127.0.0.1`. Процес живе, доки розробник його не зупинить; оркестрації, контейнеризації чи CI-деплою немає — `Availability` і `Throughput` в spec §6 NFR позначені `N/A` саме тому.

**Monitoring:**
- Метрик і алертів немає — локальний інструмент для одного розробника, без APM
- Єдиний формальний сигнал — синтетичний p95-бенчмарк у `test/` (spec §6 NFR), інформаційний звіт, не CI-гейт
- Трасування немає; помилки читання логуються лише як імʼя файлу + загальна причина (§8), ніколи стек чи вміст

**Scaling thresholds:**
- Комфортно на фікстурі ~200 сесій — цільовий p95 ≤ 500 ms на теплому кеші (spec §6 NFR; тепле читання забезпечує мемоізація ADR-0006)
- Сотні сесій і мегабайтні `tool_result` — відкрите питання D6 роадмапу (§11), прототип перед `/sdd:tasks`

## 8. Crosscutting concepts

| Concept | Convention | Where defined |
|---|---|---|
| Logging | `console.error` лише санітизований (імʼя файлу + загальна причина), ніколи виняток чи фрагмент вмісту | spec §6.1 abuse case |
| Authentication | Немає — лише `127.0.0.1`, без облікових записів | `AGENTS.md` §Межі |
| Authorization / privacy | Закритий allowlist полів журналу; UI ніколи не рендерить поле поза переліком | ADR-0001 |
| Error handling | `try { … } catch { continue/default }` без привʼязки до змінної; пошкоджена сесія/проєкт → спільний лічильник «пропущено», не виняток на сторінку | `.claude/rules/javascript.md` |
| ID strategy | Ідентифікатор сесії = UUID з імені файлу; власних ID не генеруємо | `CONTEXT.md` |
| Theming | Один набір токенів, темна тема — перевизначення; типово за системою до першого кадру, явний вибір у `localStorage` | ADR-0004 |
| Internationalisation | UI англійською (microcopy tone), документи українською | `docs/design-system.md` |
| Observability | Немає формальної — лише p95-бенчмарк у `test/` | spec §6 NFR |
| Caching | In-memory мемоізація за шляхом+розміром+mtime, без диск-кешу | ADR-0006 |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| 0001 | Share one per-request session-facts pipeline across every dashboard panel | Accepted | §4 |

ADR файли цього кроку лежать у `docs/features/session-index/adr/NNNN-<title>.md`.

**Успадковані репозиторій-рівні рішення** (ухвалені під час грумінгу роадмапу, до цього проходу `design`; не дублюються новими файлами — цей крок лише цитує й застосовує):

| Root ADR | Title | Status | Застосовано в §§ |
|---|---|---|---|
| [docs/adr/0001](../../adr/0001-read-only-agent-home-closed-field-list.md) | Agent home is read-only, and the journal fields we may read are a closed list | Accepted | §2, §3, §4, §6, §8 |
| [docs/adr/0002](../../adr/0002-dashboard-store-outside-agent-home.md) | Dashboard's own data lives outside the agent home, in a single JSON file | Accepted | §4, §5 |
| [docs/adr/0003](../../adr/0003-server-rendered-html-csp-state-in-url.md) | Server-rendered HTML, strict CSP, page state in the query string | Accepted | §3, §4, §5 |
| [docs/adr/0004](../../adr/0004-theme-same-tokens-system-first.md) | One set of tokens, dark theme by override, system first | Accepted | §5, §8 |
| [docs/adr/0005](../../adr/0005-project-colors-by-rank.md) | Project colors are assigned by activity rank; models are steps of one hue | Accepted | §5 |
| [docs/adr/0006](../../adr/0006-in-memory-memo-no-persisted-cache.md) | Numbers are memoized in memory by path, size and mtime; no cache on disk | Accepted | §4, §7 |

`docs/adr/0007` (статична таблиця цін) не застосовується до цього кроку — оцінка вартості це крок 3 «overview» (spec §3 non-goals).

## 10. Quality requirements

**QG-1. Read performance на теплому кеші**
- **When:** розробник відкриває `GET /` після прогріву in-memory мемоізації (ADR-0006) на домашній теці з ~200 сесіями
- **Then:** серверний час відповіді p95 ≤ 500 ms (spec §6 NFR, рядок «Latency p95»)
- **How verify:** синтетичний фікстур-бенчмарк у `test/`, інформаційний звіт — не жорсткий CI-гейт

**QG-2. Точність токенів (0 подвійного рахунку)**
- **When:** той самий `message.id` трапляється в кількох JSONL-записах (стрімінг)
- **Then:** 0 подвійного рахунку — рахується значення з останнього запису на `message.id` (spec §6 NFR, рядок «Точність токенів»)
- **How verify:** юніт-тест на фікстурі з багатоблоковою відповіддю

**QG-3. Приватність закритого переліку полів**
- **When:** запис журналу сесії містить поле поза дозволеним переліком ADR-0001 (AC-03)
- **Then:** значення цього поля ніде не зʼявляється — ні на сторінці, ні в логах (не числовий NFR — безпековий інваріант, spec §6.1)
- **How verify:** приймальний тест на AC-03 (фікстура із записом поза allowlist)

**QG-4. Стійкість до активного запису**
- **When:** агент зараз дописує файл сесії, недописаний лише останній рядок
- **Then:** 0 хибних «пошкоджено» на сесіях з недописаним останнім рядком (spec §6 NFR, рядок «Стійкість до активного запису»)
- **How verify:** юніт-тест на фікстурі з truncated tail

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| Застарілі/оманливі числа після відновлення `CLAUDE_HOME` з бекапу чи синхронізації (mtime змінюється на момент відновлення) | Low | Прийнятий ризик без гарантії коректності поза типовим випадком — виявлений під час ideation (spec §6.1) | maintainer |
| Open architectural decision: чи вкладається перше читання всіх журналів у бюджет §6 на реальній домашній теці з сотнями сесій, включно з мегабайтними `tool_result` | Open question | Resolve before `/sdd:tasks` (roadmap D6); типові сесії вважаються виконуваними, екстремальні файли не перевірені | maintainer |
| Open architectural decision: чи додавати токени підагентів до зведення вже в цьому кроці | Open question | Resolve перед специфікацією кроку 3 «overview»; зараз — ні, лише верхньорівневий файл сесії | maintainer |

**Accepted debt (acceptable in v1, plan to fix later):**
- Лише верхньорівневий файл сесії рахується сесією; вкладені транскрипти підагентів і їхні токени не входять у зведення (AC-04, spec §3 non-goal)
- Немає гарантії коректності чисел після відновлення домашньої теки з бекапу/синхронізації (mtime-залежність)

## 12. Glossary

| Term | Meaning |
|---|---|
| розробник | людина, яка відкриває локальний дашборд; облікових записів немає (`CONTEXT.md`) |
| джерело | coding-агент, чиї сесії читає дашборд; зараз одне — Claude Code (`CONTEXT.md`) |
| проєкт | тека проєкту в домашній теці джерела, імʼя — закодований шлях (`CONTEXT.md`) |
| сесія | одна розмова з агентом, файл `<sessionId>.jsonl` на верхньому рівні теки проєкту (`CONTEXT.md`) |
| індекс сесій | перелік сесій усіх проєктів, будований з метаданих файлів (`CONTEXT.md`) |
| хід | одна відповідь асистента, рахується за унікальним `message.id` (`CONTEXT.md`) |
| активний день | день, у який стартувала хоча б одна сесія, за її першим записом, локальний час сервера (`CONTEXT.md`) |
| похідний шлях | відновлений із закодованого імені теки проєкту шлях, позначений як похідний — термін вживається в spec/ux-flows, ще не канонізований у `CONTEXT.md`; рекомендовано `/sdd:glossary session-index` |
| лічильник «пропущено» | спільний рахунок пошкоджених файлів сесій, нечитабельних і символічних проєктів (AC-02, AC-12); термін вживається в spec/ux-flows, ще не канонізований у `CONTEXT.md`; рекомендовано `/sdd:glossary session-index` |
