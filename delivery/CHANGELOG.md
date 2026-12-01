# Changelog

## 2.2.0 — responsive redesign (2026-12-01)
Intentional layouts for desktop, laptop, tablet, phone and landscape phone; compact mobile header and single collapsible navigation; sticky chips/actions dock; container-query board; responsive charts with tap readouts; Settings page; press-and-hold chip removal. 245 real screenshots at 15 viewports, 186 browser tests across Edge, Firefox and WebKit/emulated devices, all passing locally and against the Linux production server. Details: `responsive/RESPONSIVE_CHANGELOG.md`.

## 2.1.0 — Render deployment preparation (2026-12-01)
- Zero-dependency production server (`server/index.mjs`): `PORT`/`HOST`, `GET /health`, security headers, ETag/gzip/brotli, graceful SIGTERM shutdown; 11 unit tests.
- `render.yaml` (free Static Site, recommended) and `deploy/render.web-service.yaml`; validated against Render's JSON schema. Node pinned in `.node-version`.
- Storage honesty: History-page notice, footer line and a *keep my data* request; tests that two visitors never share a wallet.
- Code splitting: initial JavaScript 107 kB → 83 kB gzip. Strategy import and tests adjusted for on-demand pages.
- Rehearsed on Linux (Node 22.12.0, 0.1 CPU / 512 MB): 176 unit tests and all 105 browser tests pass. Found and fixed: `npm start` swallowed SIGTERM (use `node server/index.mjs`).
- New documents: `DEPLOYMENT_GUIDE.md`, `RENDER_DEPLOYMENT_CHECKLIST.md`, `PRODUCTION_TEST_REPORT.md`; `.env.example` rewritten.

## 2.0.0 — research-based final edition (2026-12-01)

Builds on 1.0.0 (the first implementation) using the six research deliverables in `research/`. Correct existing functionality (settlement, sessions, Strategy Lab, importers) was preserved, not rebuilt.

### Rules and evidence
- **Rules are now generated from `sicbo_verified_rules.json`** and a 67-entry evidence register (`src/rules/`); every field carries a classification — VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN or CONTRADICTED — and evidence IDs that must resolve (validated at load).
- **Separate venue profiles**: The Star Gold Coast and The Star Brisbane dealer tables (VERIFIED, 180:1 / 11:1, 50 positions); Gold Coast Lucky Sic Bo and Electronic Sic Bo (PROVISIONAL, 190:1 / 12:1, shooter step); Brisbane electronic (listed, unavailable, reason given).
- **"Queensland rules simulation"** profiles for the statutory readings (Sch 8(a) clause 190/12, Diagram 8(a) 180/11, Sch 8 table with Odd/Even and four-number). Comparator venues (Star Sydney, Crown) are no longer selectable.
- Corrected earlier statements: Brisbane does publish a Sic Bo guide; the Gold Coast guide's page 2 holds the pay table; neither venue lists Odd/Even or four-number bets; a triple wins on its specific double.
- Default profile is the verified Gold Coast dealer table (180:1 / 11:1). The 190/12 conflict is displayed wherever it matters.

### Engine and mathematics
- Per-position **variance, standard deviation, net and gross return** added; optional **maximum total wager per round** limit.
- **Exact session calculator** (dynamic programming) for flat plans: mean ending bankroll, P(profit), P(exhausted), P(doubling). Verified against the independent Python implementation and against the Monte Carlo.
- RNG battery extended with poker, gap, runs, coupon-collector, grouped-result, sub-sequence and two-tailed checks, plus negative controls that must fail.

### Application
- **Casino → variant → result source** selection with a profile summary (classification badges, limits, evidence IDs) before a session starts.
- Terminal-style play screen: meters, message board, results strip, shooter step with a 10-second automatic roll, optional betting countdown (off by default), Double Bet, Game Rules dialog, previous-round display, winning-position highlighting, "keep losing wagers" option.
- Result sources always labelled; **Verified Live Results** shown disabled with the explanation; never substituted.
- Probability page: exact calculator, observed-vs-expected by data source with chi-square tests and CSV/JSON export, house-edge comparison across profiles, bankroll performance.
- Strategy Lab: exact-vs-Monte-Carlo validation table; explicit "positive sessions are not positive expectation" note.
- Rules & Sources page: profile inspector and filterable evidence register.

### Quality and security
- Tests: 82 → **165 unit**, 43 → **87 browser** tests (venue profiles, terminal behaviours, analytics, security, five viewports).
- Defects fixed: countdown timer stale closure; 1280 px overflow; clipped dropdown; imported strategy not selected.
- Strict **Content-Security-Policy** in the production build; strategy import fully validated; dependency toolchain upgraded (vitest 4, vite 7, plugin-react 5) — `npm audit`: 0 vulnerabilities.
- Real screenshots at 1920×1080, 1440×900, 1280×800, 768×1024 and 390×844.

### Delivery
- `delivery/`: README, CHANGELOG, TEST_REPORT, KNOWN_LIMITATIONS, API_INTEGRATION_STATUS, MATHEMATICAL_VALIDATION_REPORT, RESEARCH_TRACEABILITY_MATRIX.csv, FINAL_PRODUCT_REPORT (PDF and DOCX), `.env.example`, `START_SICBO.bat`, screenshots.

## 1.0.0 — first implementation
Settlement engine for Queensland Casino Gaming Rule Schedules 8 and 8(a); virtual bankroll sessions; simulated, historical and manual result modes; Strategy Lab with Monte Carlo in Web Workers; probability tables; history and exports.
