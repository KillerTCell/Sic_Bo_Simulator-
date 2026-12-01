# Sic Bo Simulator — research-based, virtual-money edition

A local web application for **education and probability research**. It simulates Sic Bo (the three-dice game) with **virtual money only** and models the rules of The Star Gold Coast and The Star Brisbane **as far as public evidence allows**. Anything the evidence does not support is labelled, not guessed.

> **There is no real-money functionality**: no deposits, withdrawals, payments, accounts or cash-out. The app makes no network requests while running and is not affiliated with The Star or any casino operator.
>
> **It is not identical to any casino terminal.** The pay tables of the two dealer-table games are VERIFIED from each venue's own guide. The electronic *Lucky Sic Bo* pay table is PROVISIONAL (inferred, not printed by the venue), and chip values, betting limits, the betting-window length, bonus/jackpot mechanics and the terminal's exact screen layout are unpublished. See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). No accuracy percentage is claimed.

## Quick start (Windows)

Double-click **`delivery\START_SICBO.bat`**. It installs dependencies on the first run, builds the production bundle, starts the server and opens **http://localhost:4173**.

Requirements: Node.js 20 or newer and npm. (Vite 7 declares Node ≥ 20.19; everything here was built and tested on Node 20.18.0.)

## Commands

| Purpose | Command |
|---|---|
| Install | `npm install` |
| Development server (hot reload) | `npm run dev` → http://localhost:5173 |
| Production build | `npm run build` (type-checks first) |
| Production server | `npm run preview` → http://localhost:4173 |
| Unit tests (176) | `npm test` |
| Browser tests (186, Playwright, builds and serves the app itself) | `npm run test:e2e` |
| Everything | `npm run test:all` |
| Responsive audit at 15 viewports + real screenshots | `npx playwright test --project=responsive` → `delivery/responsive/screenshots/` |
| Firefox / WebKit / emulated phones and tablets | `npx playwright install firefox webkit`, then `npx playwright test --project=firefox --project=webkit --project=iphone-safari --project=android-chrome --project=ipad` |
| Throughput benchmark (1,000,000 sessions) | `npm run bench` |
| Regenerate reports | `npm run report:payouts`, `npm run report:stats` |
| Re-import the research files | `npm run sync:research` |

Playwright uses the installed Microsoft Edge (`channel: 'msedge'`). Elsewhere: `npx playwright install chromium`, then set `PW_CHANNEL=chromium`.

### Result source modes

| Mode | Status | How to use |
|---|---|---|
| **Simulated Results** | Available | Default. Web Crypto random dice, drawn only after bets lock. |
| **Historical Replay** | Available | Import your own CSV/JSON on the **Data** page. Labelled *user-supplied*. |
| **Manual Results** | Available | Type the dice you observed. Labelled *manually entered*. |
| **Verified Live Results** | **Unavailable** | No authorised feed exists. The option is disabled, explained, and never substituted. See [API_INTEGRATION_STATUS.md](API_INTEGRATION_STATUS.md). |

"No-API mode" is therefore the only mode: nothing needs configuring, no environment variables are read ([.env.example](../.env.example) documents this).

## What is in the app

| Page | Purpose |
|---|---|
| **Play** | Casino → game variant → result source → session. Terminal-style board with the pay label on every position, chips (A$1–A$100), Confirm / Undo / Clear / Repeat Previous / Double Bet, a message board, meters (round, time limit, credit, bet, available, win, total wagered, previous round), a results strip, highlighted winning positions, shooter step for electronic profiles (Shoot, or automatic after 10 s), an optional betting countdown (off by default), a *Game Rules* dialog and an explicit *End Session* with a report. |
| **Strategy Lab** | The same settlement engine, run for 1,000 / 10,000 / 100,000 / 1,000,000 sessions in Web Workers with progress and cancel. Reports average/median ending bankroll, expected loss, P(profit), P(at least one win), P(bankroll exhausted), drawdown, turnover, variance and 95 % confidence intervals, and states that a profitable session is not positive expectation. Flat plans can be checked against the exact dynamic-programming solution. |
| **Probability** | Exact win count, probability, fair odds, actual payout, EV, RTP, house edge, standard deviation and net/gross return for every position of every profile; house-edge comparison across profiles; dice-sum distribution; all 216 outcomes; calculators; **exact bankroll-exhaustion calculator**; observed-vs-expected frequencies per data source (never mixed) with chi-square tests and CSV/JSON export; bankroll performance. No hot/cold or "due" predictions. |
| **History** | Every completed session with all wagers, dice and settlements; filters; CSV/JSON export. |
| **Data** | Validated historical import and a manual-observation log. |
| **Rules & Sources** | Every profile with its evidence IDs, classification, and the 67-entry evidence register (filter/search). |

### Casino and variant profiles

| Profile | Classification | Notes |
|---|---|---|
| The Star Gold Coast — Sic Bo (dealer table) | **VERIFIED** | 180:1 / 11:1, 50 positions. Default. |
| The Star Brisbane — Sic Bo (dealer table) | **VERIFIED** | Brisbane publishes its own guide; same pay table, separate evidence. |
| The Star Gold Coast — Lucky Sic Bo (electronic, shooter) | PROVISIONAL | 190:1 / 12:1 inferred from corroboration; supplier "Aruze" PROVISIONAL. |
| The Star Gold Coast — Electronic Sic Bo (terminal) | PROVISIONAL | Pay table contested. |
| The Star Brisbane — Electronic Sic Bo (terminal) | unavailable | Offering cannot be verified; listed with the reason. |
| Queensland rules simulation — Sch 8(a) clause (190:1 / 12:1) | statutory | Not a claim about any casino. |
| Queensland rules simulation — Sch 8(a) diagram (180:1 / 11:1) | contradicted | Shown because the statute contradicts itself. |
| Queensland rules simulation — Sch 8 statutory table | statutory | Adds Odd/Even and four-number positions (56 positions); neither venue lists them. |

## Documents in this folder

| File | Contents |
|---|---|
| `FINAL_PRODUCT_REPORT.pdf` / `.docx` | Complete report with real screenshots — a generated artefact, not stored in git (rebuild with `delivery/tools/report/`) |
| [RESEARCH_TRACEABILITY_MATRIX.csv](RESEARCH_TRACEABILITY_MATRIX.csv) | 46 research findings → implementation, tests and honest status |
| [MATHEMATICAL_VALIDATION_REPORT.md](MATHEMATICAL_VALIDATION_REPORT.md) | How the maths was verified |
| [TEST_REPORT.md](TEST_REPORT.md) | Test results |
| [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) | What is not done and why |
| [API_INTEGRATION_STATUS.md](API_INTEGRATION_STATUS.md) | Why live mode is unavailable |
| [CHANGELOG.md](CHANGELOG.md) | What changed |
| `screenshots/` | Earlier screenshots (generated, not stored in git). The current set is in `responsive/screenshots/` |
| `responsive/` | **Responsive design report, 245 real screenshots at 15 viewports, device compatibility matrix and changelog** |

Also: `../docs/PAYOUT_VERIFICATION.md` (every pay table, generated), `../docs/STATISTICAL_VALIDATION.md` (RNG tests, generated), `../research/` (the six research deliverables).

## Architecture in brief

React 18 + TypeScript (strict) + Vite 7, no backend. `src/rules` builds rule profiles from `sicbo_verified_rules.json` and an evidence register; `src/engine` compiles each profile once into an `Int16Array[position × 216 + outcome]` net-multiplier table that settlement, exact probability, the exact session solver and the Monte Carlo all share, so they cannot disagree. Money is integer cents. Sessions and history are stored in the browser's IndexedDB. Details: [../ARCHITECTURE.md](../ARCHITECTURE.md).

## Responsible use

Every position has a house edge. No staking system or past result changes future odds, and an exact calculation shows that every plan has negative expected value. This tool produces risk statistics, not betting advice. If gambling is a problem for you or someone you know, call Gambling Help on 1800 858 858.
