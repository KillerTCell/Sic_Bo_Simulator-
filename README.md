# Sic Bo Simulator

A local, browser-based **Sic Bo simulator and Monte Carlo backtester** for education and probability research. It models the rules of The Star Gold Coast and The Star Brisbane **as far as public evidence allows**, and labels everything it cannot verify.

> **Virtual money only.** There are no deposits, withdrawals, payments or accounts, and the app makes no network requests while running. It is not affiliated with The Star or any casino operator, and it is **not identical to any casino terminal**.

![Play screen](docs/screenshots/play-board.png)

## Highlights

- **Evidence-labelled rules.** Every rule profile is generated from a verified rules file and a 67-entry evidence register. Values are classified `VERIFIED`, `CORROBORATED`, `PROVISIONAL`, `UNKNOWN` or `CONTRADICTED`, and the classification is shown in the UI. Unknown values stay unknown.
- **One maths engine.** Each profile compiles once into a table of net multipliers (`Int16Array[position × 216 + outcome]`) shared by settlement, exact probability, the exact session solver and the Monte Carlo, so they cannot disagree. Money is integer cents.
- **Exact and simulated risk.** Per-position probability, fair odds, RTP, house edge and variance for every one of the 216 outcomes; an exact dynamic-programming bankroll calculator; Strategy Lab runs of up to 1,000,000 sessions in Web Workers.
- **Terminal-style play.** Casino → variant → result source → session, with chips, Confirm / Undo / Clear / Repeat / Double Bet, a shooter step for electronic profiles, an optional countdown, and an explicit End Session report.
- **Honest data sources.** Simulated, Historical Replay and Manual results are always labelled. *Verified Live Results* is unavailable (no authorised feed exists) and is never silently substituted.

| Strategy Lab | Rules and evidence |
|---|---|
| ![Strategy Lab](docs/screenshots/strategy-lab.png) | ![Rules and evidence](docs/screenshots/rules-and-evidence.png) |

**Designed for every screen** — phone, tablet and landscape phone (real screenshots, browser emulation):

![Responsive layouts](docs/screenshots/responsive.png)

## Getting started

Requires Node.js 20.18 or newer.

```bash
npm install
npm run dev        # development server on http://localhost:5173
```

Production build:

```bash
npm run build
npm run preview    # http://localhost:4173
```

On Windows, `delivery\START_SICBO.bat` does the install, build and launch in one step. No environment variables are required (see [`.env.example`](.env.example)).

## Deploying

The app is a static, client-side bundle, so the recommended host is a free **Render Static Site** (always on, CDN, no cold starts). `render.yaml` is ready; a Node web-service variant with a `/health` endpoint is in `deploy/`. Step-by-step: [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) · checklist: [`RENDER_DEPLOYMENT_CHECKLIST.md`](RENDER_DEPLOYMENT_CHECKLIST.md) · evidence: [`PRODUCTION_TEST_REPORT.md`](PRODUCTION_TEST_REPORT.md). Sessions and history live only in each visitor's browser (IndexedDB), never on the server.

```bash
npm run build && npm start     # production server on http://localhost:10000 (PORT / HOST configurable)
```

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Production server for `dist/` (`PORT`, default 10000; `/health`) |
| `npm test` | Unit, property and statistical tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright; builds and serves the app itself, uses installed Microsoft Edge) |
| `npx playwright test --project=responsive` | Layout audit at 15 viewports (writes screenshots to `delivery/responsive/screenshots/`) and functional/rotation tests; `--project=firefox\|webkit\|iphone-safari\|android-chrome\|ipad` for other engines (`npx playwright install firefox webkit` first) |
| `npm run test:all` | Type-check, unit tests, build and browser tests |
| `npm run bench` | Throughput benchmark for 1,000,000 simulated sessions |
| `npm run report:payouts` / `report:stats` | Regenerate `docs/PAYOUT_VERIFICATION.md` / `docs/STATISTICAL_VALIDATION.md` |
| `npm run sync:research` | Refresh the rules JSON and evidence register from `research/` |

On a machine without Edge: `npx playwright install chromium`, then set `PW_CHANNEL=chromium`.

## Project layout

```
src/
  rules/       rule profiles built from sicbo_verified_rules.json + the evidence register
  engine/      outcomes, settlement, probability, exact session solver, money
  rng/         Web Crypto and seeded generators, statistics toolkit, test battery
  game/        session and bankroll model
  providers/   historical import, manual entry, live-feed safety guard (no feed exists)
  strategy/    strategy model and presets
  sim/         Monte Carlo trial engine and worker pool
  storage/     IndexedDB wrapper
  ui/          React pages and components
server/        zero-dependency production server (static files, /health, graceful shutdown)
tests/         unit, property and statistical tests
e2e/           Playwright tests (desktop plus five viewport sizes)
research/      the research deliverables the rules are built from
docs/          generated verification reports and rule-text extracts
delivery/      product documentation: limitations, test report, traceability matrix
deploy/        alternative Render Blueprint (Node web service)
```

Design notes: [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Quality

205 unit tests and 187 browser tests (15 required viewports with real screenshots, Firefox, WebKit, device emulation, a production-server suite and a constrained-CPU check), exhaustive settlement checks over every position × all 216 outcomes for every playable profile, an independent Python reference for the maths, an RNG battery with negative controls, and a strict Content-Security-Policy on the production build. Redesign and verification notes: [`delivery/ui-overhaul/`](delivery/ui-overhaul/UI_OVERHAUL_REPORT.md). Details: [`delivery/TEST_REPORT.md`](delivery/TEST_REPORT.md) and [`delivery/MATHEMATICAL_VALIDATION_REPORT.md`](delivery/MATHEMATICAL_VALIDATION_REPORT.md).

## Documentation

| | |
|---|---|
| [`delivery/README.md`](delivery/README.md) | Full overview, profiles and result modes |
| [`delivery/KNOWN_LIMITATIONS.md`](delivery/KNOWN_LIMITATIONS.md) | What is not modelled, and why |
| [`delivery/API_INTEGRATION_STATUS.md`](delivery/API_INTEGRATION_STATUS.md) | Why live results are unavailable |
| [`delivery/RESEARCH_TRACEABILITY_MATRIX.csv`](delivery/RESEARCH_TRACEABILITY_MATRIX.csv) | Research finding → implementation → tests → status |
| [`research/`](research/README.md) | Research report, evidence register and verification data |

## Sources and attribution

Rule extracts in `docs/evidence/` come from the Queensland *Casino Gaming Rule* (Queensland Government, CC BY 4.0). Venue guides and other third-party documents are cited by URL in the evidence register and are not redistributed here.

## Responsible use

Every position has a house edge; no staking system or past result changes future odds, and Strategy Lab output is risk statistics, not betting advice. If gambling is a problem for you or someone you know, call Gambling Help on 1800 858 858.
