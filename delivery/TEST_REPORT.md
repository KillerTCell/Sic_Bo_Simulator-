# Test report

All results below come from real runs on the delivery build (Windows 11, Node 20.18.0, Microsoft Edge via Playwright). No test was removed, skipped or weakened to obtain a pass.

## Summary

| Check | Command | Result |
|---|---|---|
| Type-check (strict, `noUncheckedIndexedAccess`) | `npx tsc --noEmit` | **0 errors** |
| Unit / property / statistical tests | `npm test` | **176 passed, 0 failed** (7 files) |
| Browser tests (Playwright) | `npm run test:e2e` | **180 passed, 6 skipped (production-server-only specs), 0 failed, 0 flaky** in Edge, Firefox and WebKit/emulated devices — and **186 of 186** against the production server on Linux (see `PRODUCTION_TEST_REPORT.md`, `responsive/RESPONSIVE_TEST_REPORT.md`) |
| Production build | `npm run build` | succeeds; JS 371 kB (107 kB gzip), worker 44 kB, CSS 15 kB |
| Dependency audit | `npm audit` | **0 vulnerabilities** (production and dev) |
| Console errors | asserted empty in e2e on every page and flow | none |

## Unit tests (176)

| File | Tests | Covers |
|---|---:|---|
| `engine.test.ts` | 60 | 216 unique outcomes and index round-trip; sum distribution; **every offered position × all 216 outcomes for every playable profile vs an independent oracle**; closed-form probability/RTP/house edge; variance, SD, gross and net; unsupported rules cannot silently activate; bet validation (min, max, balance, round cap); payout examples A$181 / A$176 / A$175 |
| `profiles.test.ts` | 16 | Profiles generated from `sicbo_verified_rules.json`; classification vocabulary; every evidence ID resolves in the 67-entry register; Gold Coast and Brisbane separate; comparators not selectable; pay tables equal the figures printed in each venue's own guide (transcribed into the test with the guide's publication date and evidence IDs); Brisbane electronic unavailable with a reason; no invented Lucky Sic Bo multipliers |
| `exact.test.ts` | 28 | Exact DP equals the independent Python constants; Monte Carlo within 4 SE of exact for verified profiles; probabilities sum to 1; refuses oversized/invalid requests |
| `rng.test.ts` | 22 | Statistics toolkit reference values; seeded determinism; 5 seeds × 2,160,000 rolls through the basic battery; 5 seeds × 2,160,000 through the extended battery (two-tailed); CSPRNG at a strict threshold; **three negative controls that must fail**; Monte Carlo convergence |
| `session.test.ts` | 19 | Bankroll invariants (never negative, no double deduction or payout, chained balances); void rounds; importers; mocked live-feed guard (the guard has never touched a real feed) |
| `sim.test.ts` | 20 | Fast engine = independent reference simulator trial-by-trial; Monte Carlo vs exact probability; identical results for any worker/chunk split; stop rules; progressions; exhaustion |
| `server.test.ts` | 11 | Production server: `/health` fast and non-sensitive, security headers, immutable caching, gzip/brotli, ETag/304, deep-link fallback and 404, 405, path-traversal and malformed-URL safety, clear failure without a build, listener closes on stop |

## Browser tests (186: 180 on the default preview server and device projects + 6 production-server-only)

| File | Tests | Covers |
|---|---:|---|
| `play.spec.ts` | 13 | Setup defaults (A$100, source label, live disabled); invalid balance; chip placement, Undo, Clear, right-click/Delete/keyboard; insufficient balance; **every position takes a chip and settlement + highlighting match the oracle**; Repeat Previous with confirmation; End Session and report; exhaustion; refresh persistence; manual mode and void; clean console |
| `venue.spec.ts` | 21 | Casino/variant selection (Gold Coast, Brisbane, Queensland simulation; Brisbane electronic disabled with reason; Lucky Sic Bo PROVISIONAL, board shows 190/12); Game Rules dialog; limits line; **every chip denomination**; betting cutoff (nothing can change after lock); Double Bet incl. insufficient funds; previous-round meters; keep/clear losing wagers; round cap; shooter step and 10 s auto-roll (fake clock); roll-immediately option; optional countdown (lock, auto-play, restart with notice); live mode disabled and source label always shown; IndexedDB failure banner; offline play; clean console |
| `analytics.spec.ts` | 6 | Exact calculator reproduces the Python constants (A$64.49; 18.707 %; 81.293 %); invalid input; observed panel (sources separate, live disabled, N shown, no predictions, CSV); bankroll panel; Lab vs exact with \|z\| < 4; progression plans not eligible for exact comparison |
| `lab.spec.ts` | 10 | Presets; reproducibility by seed; 100,000 sessions in a worker with progress; custom strategies; comparison; stop rules; exhaustion probability |
| `data.spec.ts` | 7 | Import validation (duplicates, malformed rows, invalid dice); replay; manual observations |
| `pages.spec.ts` | 10 | Navigation and current-page state; **no external network requests**; accessible names on every control; probability tables (50 / 56 positions, 216 outcomes, filters, calculators); sorting; charts; rules page and evidence register; history filters, exports, delete; empty states |
| `security.spec.ts` | 15 | 11 invalid-import cases rejected (bad JSON, wrong shape, unknown position, negative/fractional/absurd amounts, unknown progression, too many steps, empty, oversized name, oversized file); markup in a strategy name stays text; strict CSP present and the app (incl. Web Worker) works under it; no payment/deposit/withdraw controls or card/password fields |
| `responsive-matrix.spec.ts` | 17 | Layout audit at **all 15 required viewports** × every page (overflow, elements past the edge, tiny text, touch targets, covered controls, sticky overlap, dialogs, dice legibility, console/network errors) with real screenshots; audit negative control; on-screen-keyboard lift |
| `responsive-functional.spec.ts` | 39 | At 7 sizes: every position vs the oracle, undo/clear/remove-one-chip (mouse and touch), navigation, Settings, refresh, Lab + charts + exports + cancel, History; rotation without state loss or double settlement; chart re-measure |
| `crossbrowser.spec.ts` | 6 × 5 browsers | Firefox, WebKit, iPhone/iPad (WebKit emulation), Pixel (Chromium emulation): layout audit, container queries, essential flow vs oracle, navigation, touch removal, Lab |
| `storage.spec.ts` | 11 | Storage notice and footer; two visitors never share a wallet or history; session survives reload; direct navigation and refresh on all six routes; lazy pages; works with no live API and no outbound requests |
| `constrained.spec.ts` | 1 | 100,000 sessions with the CPU throttled 6×: completes, no main-thread task ≥ 1 s, 1,000,000-session run can be cancelled |
| `production.spec.ts` | 6 | **Only with `PW_BASE_URL`** (the production server): `/health`, headers/caching/compression, 404/405 and no repository files exposed, clean consoles, Worker simulation, recovery after a server restart (`PW_RESTART_CMD`) |

## Defects found by this phase's testing, and fixed

| Defect | Found by | Fix |
|---|---|---|
| Betting countdown reached zero with chips down but never locked the bets (timer closure held the slip from when the countdown started) | `venue.spec.ts` countdown test | The timer reads the current slip through a ref |
| Probability page overflowed the 1280 px viewport by 33 px (long statistic text could not wrap) | `responsive-matrix.spec.ts` at 1280×800 | `.stat .v` now wraps |
| Result-source dropdown text clipped on the setup card | Screenshot inspection | Wider card, shorter option label |
| A successfully imported strategy was saved but not selected | `security.spec.ts` | Selection set directly after save |
| Strategy import validated only the top-level shape | Security review | Full validation: size, name, allocation count, known positions, integer positive amounts, progression type and steps |
| Session-report chart showed float noise on the round axis (e.g. 0.6000000000000001 for a 1-round session) | Screenshot inspection | Tick values rounded; round/session axes show whole numbers only; regression test in `venue.spec.ts` |
| Strategy Lab carried an outdated note saying the research report "was not supplied"; Lucky Sic Bo profile note repeated itself | Screenshot inspection | Text corrected |
| Production dependency chain had advisories in dev tooling (vitest 2, esbuild, tinypool) | `npm audit` | Upgraded to vitest 4 / vite 7 / plugin-react 5; 0 findings |

## Performance

`npm run bench` (single thread): 1,000,000 sessions × 100 rounds in 2.1 s (five triples), 3.1 s (Big flat), 3.2 s (Martingale); heap ≤ 37 MB. In the app, 100,000 sessions complete in a worker in about 2 s without freezing the page (`lab.spec.ts` asserts progress and a reported execution time). The 1,000,000-session option uses the same code path.

## Security checks

* No network requests at runtime (e2e observes every request; none leave localhost).
* Strict Content-Security-Policy in the production build: `default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; …` (no `unsafe-eval`).
* No `eval`, `innerHTML` or `dangerouslySetInnerHTML` in `src`; React escapes all rendered text (asserted with an injected `<img onerror>` name).
* Source scan for keys, tokens, passwords and network APIs found none outside documentation strings.
* Imported CSV/JSON and strategy files are validated before use.
* No real-money functionality exists (asserted: no deposit/withdraw/payment controls, no card or password inputs).

## Not tested

Firefox and Safari; a full screen-reader audit; the `.docx` report was not opened in Word (no Word/LibreOffice on the build machine); Strategy Lab runs while the network is disabled (the worker script is fetched from the local server when a run starts).
