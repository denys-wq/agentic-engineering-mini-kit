---
status: draft
feature_size: "L"
updated_at: "2026-11-25"
---

# UX flows — session-index

> User flows for every UI-touching §4 user story, produced by `ux-flows` (after `clarify`, before
> `design`) and read by `design` (evidence for the target-surface + UI-architecture decisions),
> `sequences` (UI-driven flows align on SCR ids), `screens` (details every inventory row) and
> `plan-tests` (the e2e-through-UI paths). **Always markdown + mermaid `flowchart`**, whatever the
> design tool — this artifact is flow-altitude, not visual design.

## Platform decisions

- **Posture:** responsive-both — per `docs/design-system.md` (confirmed, no deviation for this feature). Один вузький варіант кожного екрана на порозі 720px, без окремих мобільних гілок у діаграмах нижче.
- **Navigation shape:** один маршрут, одна сторінка (`/`). Цей крок не додає `/sessions/:id`, `/projects/:dir` чи `/overview` (§3 Non-goals спека) — тож усі гілки нижче повертаються на той самий екран, ніколи не ведуть кудись далі.
- **Modality:** без діалогів і майстрів. Усі перемикачі (фільтр за проєктом, пошук, лімітом переліку) — це посилання/форма GET з query-параметрами (стан живе в URL, бекʼютиться); перемикач теми — єдина клієнтська взаємодія без перезавантаження сторінки (localStorage).

## Screen inventory

| ID | Screen | Purpose | Entry | Exit |
|---|---|---|---|---|
| SCR-01 | Dashboard (home) | Зведення за 30 днів, два денні графіки, розподіл за моделями, таблиця проєктів і перелік сесій з пошуком/фільтром/лімітом, усе над тим самим звуженим набором | Пряме відкриття `GET /` | Повторний `GET /` з іншими query-параметрами (фільтр/пошук/лімітом) — той самий екран; закриття вкладки. Жодна сторінка-наступник ще не існує (поза межами кроку) |

## Flows

### Flow: US-01 — Переглянути зведення за період

```mermaid
flowchart TD
    A[SCR-01 Dashboard - initial GET] --> B[Scan CLAUDE_HOME sessions within last 30 days]
    B --> C{Record field in ADR-0001 allowlist?}
    C -->|yes| D[Include field value in summary calc]
    C -->|no, e.g. text or thinking| E[Treat field as non-existent]
    D --> F[SCR-01 Dashboard - summary stats strip]
    E --> F
```

При відкритті дашборда система одразу читає сесії за останні 30 днів і для кожного поля запису перевіряє allowlist ADR-0001: дозволене поле йде в розрахунок (ходи — унікальні `message.id`, токени — усі поля `usage` з останнього запису при повторах стрімінгу, без подвійного рахунку), а поле поза переліком (наприклад текст повідомлення) система ігнорує так, ніби його не існує. Результат — стрічка чисел (сесії, активні дні, ходи, токени) над усім іншим на SCR-01.

### Flow: US-02 — Переглянути активність за днями на графіках

```mermaid
flowchart TD
    A[SCR-01 Dashboard] --> B{File at top level of project folder?}
    B -->|yes, session file| C[Count toward daily sessions and tokens]
    B -->|no, nested subagent transcript| D[Exclude from daily counts]
    C --> E[Group by day in server local timezone using session's first record]
    D --> E
    E --> F[SCR-01 Dashboard - two daily charts with hover tooltip]
```

Графіки будуються лише з файлів верхнього рівня теки проєкту — вкладені транскрипти підагентів виключаються і не додають токенів чи сесій. Кожна сесія потрапляє в день свого **першого** запису за часовим поясом **сервера** (не UTC, не mtime файлу), і цей день стає «активним», якщо в нього стартувала хоч одна сесія. SCR-01 показує два графіки поруч (сесії за проєктами, токени за типами); наведення чи фокус розкриває підказку з розкладом.

### Flow: US-03 — Побачити активність і внесок кожного проєкту

```mermaid
flowchart TD
    A[SCR-01 Dashboard] --> B{Projects home dir exists and non-empty?}
    B -->|no| C[SCR-01 Dashboard - empty state, no projects]
    B -->|yes| D{Each project readable?}
    D -->|no, symlink or permission denied| E[Skip project, add to shared skipped counter]
    D -->|yes| F[Compute session count, token sum per AC-01 rule, daily sparkline]
    E --> G[SCR-01 Dashboard - project table sorted by token sum desc]
    F --> G
```

Якщо домашньої теки проєктів немає або вона порожня, SCR-01 показує порожній стан замість помилки. Нечитабельний чи символічний проєкт пропускається з таблиці, але додається до того самого спільного лічильника «пропущено», що й пошкоджені сесії (Flow US-05). Кожен рядок, що пройшов, показує відновлений шлях (позначка «похідний», коли робочої теки в журналі нема), кількість сесій за період, суму токенів (правило AC-01) і спарклайн; рядки сортуються за сумою токенів від найбільшої до найменшої.

### Flow: US-04 — Побачити розподіл роботи за моделями

```mermaid
flowchart TD
    A[SCR-01 Dashboard] --> B[Aggregate deduplicated tokens and sessions per model, same rule as summary]
    B --> C[SCR-01 Dashboard - compact model distribution bar and rows]
```

Під зведенням рендериться складена смужка часток токенів/сесій за моделями, рахована тим самим дедублікованим правилом (останній запис на `message.id`, усі поля `usage`), що й зведення AC-01 — без окремої панелі чи розбіжності чисел між панелями.

### Flow: US-05 — Знайти потрібну сесію в переліку

```mermaid
flowchart TD
    A[SCR-01 Dashboard] --> B{Session file parses?}
    B -->|empty or bad JSON mid-file| C[Skip session entirely, add to shared skipped counter]
    B -->|only last line incomplete, prior lines ok, or 0 complete lines| D[Include session, sums from complete lines only]
    B -->|all lines ok| D
    D --> E{Label source}
    E -->|sessions.json has label| F[Use stored label]
    E -->|no stored label, aiTitle present| G[Use aiTitle]
    E -->|neither| H[Use fallback untitled plus first 8 chars of id]
    F --> I{Search query entered?}
    G --> I
    H --> I
    I -->|yes, no case-insensitive match in label or aiTitle| J[SCR-01 Dashboard - empty state, nothing found]
    I -->|yes, match found, or project filter applied| K[Narrow session list, charts, project table and summary to same matched set]
    I -->|no query, no filter| L[Full-period session list]
    K --> M{Limit param valid between 1 and 1000?}
    L --> M
    M -->|out of range or non-numeric| N[Explain in UI, fall back to default 50]
    M -->|over 1000| O[Silently clamp to 1000]
    M -->|valid or default 50| P[Sort by file mtime desc, truncate]
    N --> P
    O --> P
    P --> Q[SCR-01 Dashboard - session list rows with resolved labels]
```

Кожен файл спершу перевіряється на валідність: порожній чи з поламаним рядком десь усередині відкидається повністю і враховується в спільному лічильнику «пропущено» (разом із нечитабельними проєктами Flow US-03); якщо лише **останній** рядок недописаний (сесія, яку агент зараз пише) — сесія лишається з сумами з завершених рядків, а не позначається «пошкодженою», і це стосується навіть сесії з нулем завершених рядків. Підпис сесії шукається в порядку: власна назва зі сховища дашборду → `aiTitle` з журналу → запасний підпис «без назви · перші 8 символів id». Якщо введено пошуковий запит без збігів — SCR-01 показує порожній стан «нічого не знайдено»; якщо збіги є (або застосовано лише фільтр за проєктом), той самий звужений набір однаково впливає на перелік, графіки (Flow US-02), таблицю проєктів (Flow US-03) і зведення (Flow US-01) — жодна панель не лишається на повному наборі. Насамкінець перелік сортується за часом зміни файлу (найновіші перші) і обрізається: некоректне чи позамежне значення ліміту система пояснює і повертається до дефолту 50, а значення понад 1000 мовчки обрізається до стелі без помітки про помилку.

### Flow: US-06 — Працювати в темній або світлій темі без різкого перемикання

```mermaid
flowchart TD
    A[SCR-01 Dashboard - first load, no saved preference in this browser] --> B[Apply system color scheme before first paint]
    B --> C[SCR-01 Dashboard - rendered in matching theme, no flash]
    C --> D{User clicks theme toggle}
    D -->|single click| E[Switch light or dark explicitly, save choice in this browser localStorage]
    D -->|double click| F[Revert to following system theme, clear explicit choice]
    E --> C
    F --> C
```

Коли в цьому браузері ще немає збереженого вибору теми, перший кадр одразу відповідає системній темі — без видимого перемикання кольорів після завантаження. Клік на кнопку перемикає світлу/темну тему явно і зберігає вибір у `localStorage` цього браузера; подвійний клік повертає до системної теми й прибирає явний вибір. Обидва переходи лишають користувача на тому самому SCR-01.

## AC coverage

| AC | Shown by | Notes |
|---|---|---|
| AC-01 | Flow US-01 → node B/C/D (allowlist filter + dedup calc) | Базове правило дедуплікації, на яке посилаються US-04 і US-05 |
| AC-02 | Flow US-05 → branch "empty or bad JSON mid-file" (node B→C) | Той самий лічильник, що й AC-12 |
| AC-03 | Flow US-01 → branch "Record field in ADR-0001 allowlist?" (node C→E) | Інваріант приватності, без видимого UI-ефекту крім відсутності поля |
| AC-04 | Flow US-02 → branch "File at top level of project folder?" (node B→D) | Вкладені транскрипти підагентів виключені з рахунку |
| AC-05 | Flow US-05 → node K ("Narrow session list, charts, project table and summary to same matched set") | Крос-панельний інваріант; та ж вузька множина показана в Flow US-01/US-02/US-03 |
| AC-06 | Flow US-04 → happy path (node B) | Той самий дедублікований підрахунок, що й AC-01 |
| AC-07 | Flow US-05 → branch "neither" (node E→H) | Запасний підпис «без назви · перші 8 символів id» |
| AC-08 | Flow US-05 → branch "only last line incomplete… or 0 complete lines" (node B→D) | 0 хибних «пошкоджено» на активних сесіях |
| AC-09 | Flow US-02 → node "Group by day in server local timezone…" | Межа дня за локальним часом сервера, день за першим записом сесії |
| AC-10 | Flow US-06 → happy path (node A→B→C) | Без мерехтіння на першому кадрі |
| AC-11 | Flow US-05 → branch "Limit param valid between 1 and 1000?" (node M) | Три гілки: дефолт 50 з поясненням, мовчазне обрізання до 1000, валідне значення |
| AC-12 | Flow US-03 → branches "Projects home dir exists?" / "Each project readable?" (node B/D) | Той самий лічильник, що й AC-02 |
| AC-13 | Flow US-05 → branch "Label source" (node E) | Пріоритет: власна назва → `aiTitle` → фолбек |
| AC-14 | Flow US-05 → branch "Search query entered?" (node I→J/K) | Порожній стан «нічого не знайдено» при відсутності збігів |
| AC-15 | Flow US-03 → node "Compute session count, token sum…" + "project table sorted by token sum desc" | Колонки й порядок сортування таблиці проєктів |
