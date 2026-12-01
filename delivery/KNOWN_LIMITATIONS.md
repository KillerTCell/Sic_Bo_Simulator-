# Known limitations

Nothing here is hidden in the app: each item is also shown where it applies (badges, warnings, the Game Rules dialog and the Rules & Sources page). Statuses use the same vocabulary as [RESEARCH_TRACEABILITY_MATRIX.csv](RESEARCH_TRACEABILITY_MATRIX.csv).

## Not identical to the casino

The application **must not be described as identical to any Star terminal**. Material differences:

| Area | Limitation | Why |
|---|---|---|
| Lucky Sic Bo / electronic pay table | **PROVISIONAL.** 190:1 / 12:1 is inferred (Schedule 8(a) clause 6; The Star's NSW Aruze rules; Crown's Lucky Sic Bo). The Gold Coast and Brisbane documents print 180:1 / 11:1 for the dealer table only. No document says which pay table a given Star terminal uses. | Blocked by unavailable evidence |
| Supplier "Aruze" | PROVISIONAL, shown with a badge. | Not stated by the venue |
| Hardware model, software version, install date | UNKNOWN (stored as null). | No public source |
| Brisbane electronic Sic Bo | Listed but not playable; the Brisbane guide says Sic Bo can be played on an electronic terminal, but nothing identifies the product or its rules. Use a *Queensland rules simulation* profile instead. | No venue evidence |
| Chip values and betting limits | A$1–A$100 chips and A$1–A$5,000 per position are **configurable defaults**, labelled as unpublished. | Not published (E071, E093) |
| Betting-window length | The countdown is optional (off by default) and its length is the user's choice. Only the shooter window (10 s then automatic roll) is sourced. | Not published (E070) |
| Jackpot and bonus multipliers | **Not modelled.** No multipliers or bonus rules were invented. | Not published (E009, E058, E059) |
| Terminal screen | The layout follows the documented elements (meters, message board, results strip, tumbler window, chips, history, Confirm/Undo/Clear/Repeat/Double, Game Rules, highlighting). All artwork is original; the real terminal's exact arrangement is only partly documented, so this is an approximation, not a replica. | Partial evidence (E090–E093) |
| Shared tumbler | Real terminals share one tumbler outcome; the app simulates a single virtual terminal. | Out of scope |
| Odd/Even and four-number bets | Neither venue lists them, so venue profiles omit them. They exist only in the statutory *Queensland rules simulation* profile. | Evidence E036 |

## Data

| Area | Limitation |
|---|---|
| **Verified Live Results** | Unavailable. No authorised public, licensed or partner feed exists. See [API_INTEGRATION_STATUS.md](API_INTEGRATION_STATUS.md). *Blocked by unavailable authorised access.* |
| Historical data | There is no public Star historical dataset. Historical Replay works only with files you supply and labels them *user-supplied, provenance unverified*. |
| Observed analytics | Only your own simulated/manual/imported data is available. Small samples deviate from expectation by chance; the app says so and never predicts. |

## Randomness

| Area | Limitation |
|---|---|
| RNG tests | A battery of 13 statistical checks plus negative controls (see `docs/STATISTICAL_VALIDATION.md`). A **spectral (DFT) test and the NIST SP 800-22 / Dieharder suites are not implemented.** Passing tests cannot prove randomness. |
| Cross-stream independence | Per-trial streams are independent by construction (seeded hash of `seed#trial`); cross-stream correlation was not tested separately beyond the engine-vs-reference equality tests. |
| Scope | The tests validate the simulator's mathematical dice model, not any casino's physical dice, tumbler or RNG. |

## Software

| Area | Limitation |
|---|---|
| Offline use | The app needs no internet, but it is served by a web server. Pages other than Play (and the Lab's Web Worker script) are downloaded the first time they are opened, so they cannot be opened for the first time while offline. There is no service worker or installable offline bundle. |
| Hosting | Verified on Linux in a container, **not yet deployed to Render** (see `PRODUCTION_TEST_REPORT.md`). Free Render web services spin down after 15 minutes idle (about a minute to wake); the recommended Static Site does not. Data is stored only in each visitor's browser — there is no server-side persistence. |
| Exact calculator | Solves flat plans (no progression, no stop rules) up to a state-space cap of 600,000; larger requests return an error instead of freezing. Progressions and stop rules use the Monte Carlo only. |
| Browsers and devices | Tested in Microsoft Edge at 15 viewport sizes and in Firefox and WebKit (Playwright builds). **Phones and tablets were tested by emulation only — no physical device was used**, and Safari itself, real on-screen keyboards and touch latency were not tested. |
| Node version | Vite 7 declares Node ≥ 20.19; the project was built and fully tested on Node 20.18.0. |
| Persistence | Data lives in the browser's IndexedDB. Clearing site data deletes it; if IndexedDB is blocked the app shows a banner and keeps working in memory. |
| Word report | `FINAL_PRODUCT_REPORT.docx` was generated programmatically and structurally checked, but there is no Word or LibreOffice on the build machine, so it could not be rendered here. The PDF was rendered and inspected. |
| Accessibility | Every control has an accessible name (tested) and the board is keyboard-operable; a full screen-reader audit was not performed. |
