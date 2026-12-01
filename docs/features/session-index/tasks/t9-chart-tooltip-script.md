---
id: T9
title: "public/chart-tip.js — підказка графіка з data-tip"
layer: "ui"
deps: ["T8"]
blocks: ["T11"]
acs: ["AC-09"]
files_hint: ["public/chart-tip.js", "views/session-index.js"]
owner: "maintainer"
estimate: "S"
context_budget: "M"
status: "done"
step: "COMMIT"
---

# T9 — public/chart-tip.js — підказка графіка з data-tip

## Place in the sequence

- **Blocked by:** T8 — `views/session-index.js` (потрібна розмітка з `data-tip` на стовпцях графіка) · **Blocks:** T11 — крос-панельні приймальні тести · **Wave:** 6, разом з T7.
- **Lane:** `public/chart-tip.js` — нова, окремий файл за конвенцією «клієнтський скрипт лише як окремий файл у `public/`».

## Why (user story)

> **As a** розробник
> **I want** бачити два графіки за днями — сесії за проєктами й токени за типами, з підказкою при
> наведенні
> **So that** я бачу, з чого складається кожен день, а не лише підсумок
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

Ця задача додає саме «з підказкою при наведенні» з US-02 — T8 уже рендерить графіки й кладе дані
в `data-tip`, цей скрипт лише їх показує.

## Inlined context

> Одна рамка для всіх денних графіків: inline SVG, стовпчики ≤24px із 2px проміжком між
> сегментами, одна лінія сітки на максимумі, підписи осі тільки по датах. Два екземпляри поруч:
> сесії за проєктами, токени за типами. Дані для підказки в `data-tip` (`title`, `subtitle`,
> `rows`), підказку рендерить окремий скрипт із `public/`; `<title>` лишається як fallback без
> скрипта.
>
> — `docs/design-system.md §Component inventory, Chart row, abridged` · full text: [design-system.md](../../../design-system.md)

> `public/chart-tip.js` <новий — рендер підказки графіка з `data-tip`>
>
> — `sad.md §5, Internal decomposition, verbatim` · full text: [sad.md](../sad.md)

> Клієнтський скрипт допускається лише як окремий файл у `public/`, підключений через `head`, і
> лише для того, що без нього не працює (підказки графіків); сторінка без скрипта лишається
> повною.
>
> — `docs/design-system.md §Interaction & writing conventions, verbatim` · full text: [design-system.md](../../../design-system.md)

**Hard rule:** Content-Security-Policy в `layout()` забороняє inline-скрипти; не послаблювати її
заради сторінки.

— `.claude/rules/views.md, verbatim`

**Fallback:** недостатньо або суперечить коду → відкрий [docs/design-system.md](../../../design-system.md)
§Component inventory (Chart row) повністю і порівняй з `public/theme.js` як прецедентом структури
клієнтського скрипта.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

Немає окремого Given/When/Then AC саме на підказку графіка — найближчий `spec.md §5, AC-09`
(групування за днем) визначає ЩО показано в кожному стовпці; ця задача лише додає інтерактивне
розкриття того самого дня при наведенні/фокусі, вимогу з `spec.md §4, US-02` «I want».

> Межа дня визначається за локальним часовим поясом сервера; сесія належить дню свого першого
> запису.
>
> — `spec.md §5, AC-09, abridged` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `public/chart-tip.js` — за зразком `public/theme.js` (IIFE, `DOMContentLoaded`, `try/catch`
  без привʼязки до змінної на будь-який доступ до `localStorage`/DOM, що може кинути).
- [ ] знайти всі елементи з `[data-tip]` усередині `.chart-host`; `data-tip` містить JSON
  (`{title, subtitle, rows: [{label, value}]}`), покладений туди T8.
- [ ] на `mouseenter`/`focus` елемента — розпарсити `data-tip` (`try { JSON.parse(...) } catch {
  return; }`, зіпсований JSON просто не показує підказку, не кидає), заповнити `.chart-tip` (вже
  є в `public/style.css`: `.tip-day`, `.tip-total`, `ul`/`li`) і позиціонувати біля курсора/
  елемента в межах `.chart-host`.
- [ ] на `mouseleave`/`blur` — сховати підказку.
- [ ] `<title>` на тому самому елементі лишається як є (T8) — цей скрипт нічого не видаляє, лише
  додає `.chart-tip` поверх.
- [ ] підключити в `views/layout.js`? — ні: `head` для `session-index`-сторінки додає `<script
  src="/chart-tip.js" defer></script>` у `views/session-index.js`, не в спільному `layout()`
  (інші майбутні сторінки можуть не мати графіків).

## Edge cases

| Case | Behaviour |
|---|---|
| `data-tip` відсутній на елементі | скрипт просто не чіпає цей елемент |
| `data-tip` зіпсований JSON | `catch` → підказка не показується, `<title>` fallback лишається видимим браузеру |
| JavaScript вимкнено | графік усе ще показує дані (SVG) і `<title>`-tooltip браузера — сторінка лишається повною (design-system §Interaction) |
| Клавіатурна навігація (focus) | підказка з'являється так само, як на hover — доступність без миші |

## Definition of Done

- [ ] `test/session-index-view.test.js` або новий `test/chart-tip.test.js`: GET `/chart-tip.js`
  повертає 200 і коректний `content-type` (через `express.static`, як і `theme.js`); структурна
  перевірка, що файл не містить inline-обробників і не порушує CSP.
- [ ] Повноцінна інтерактивність (hover → видима підказка в DOM) перевіряється вручну через
  `npm run demo` — у репозиторії немає DOM-тестового рушія (`node:test` без jsdom, нових
  dev-залежностей не додаємо), тож це задокументована межа автоматичного тесту для цього файлу,
  не прогалина, яку мовчки закрили.
- [ ] `npm run verify` зелений.
