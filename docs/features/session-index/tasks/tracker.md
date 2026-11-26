# Tracker — session-index

> Статус кожної задачі епіка. `implement` оновлює **Status** і **Step** після кожного субагента й
> комітить їх разом із задачею, тож ця таблиця показує, де прогін зараз.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` до старту задачі).

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | Розширити фікстури й тестовий гарнес edge-case сценаріями | tests | maintainer | S | — | done | COMMIT |
| T2 | `lib/claude/scan.js` — перелік проєктів і сесій верхнього рівня | infra | maintainer | S | T1 | done | COMMIT |
| T3 | `lib/claude/parse.js` — толерантний JSONL-парсер | infra | maintainer | M | T1 | done | COMMIT |
| T4 | `lib/store.js` — lookup власних назв | infra | maintainer | S | T1 | done | COMMIT |
| T5 | `lib/claude/metrics.js` — факти сесії (allowlist + dedup) | domain | maintainer | M | T3 | done | COMMIT |
| T6 | `lib/claude/metrics.js` — агрегація, фільтр, пошук, ліміт | app | maintainer | L | T2, T4, T5 | done | COMMIT |
| T7 | Маршрут `GET /` у `server.js` | ports | maintainer | M | T6, T8 | done | COMMIT |
| T8 | `views/session-index.js` — композиція SCR-01 | ui | maintainer | L | T6 | done | COMMIT |
| T9 | `public/chart-tip.js` — підказка графіка | ui | maintainer | S | T8 | done | COMMIT |
| T10 | Бенчмарк p95 на теплому кеші (~200 сесій) | tests | maintainer | S | T7 | done | COMMIT |
| T11 | Крос-панельні приймальні тести (AC-05 та інші) | tests | maintainer | M | T7, T9 | done | COMMIT |

**Total:** 11 задач, ~7–9 person-days (феча розміру `L`, маршрут `full`).
