# UI/UX overhaul report

Everything is a virtual-money simulation. The redesign changes presentation and flow only; the engine, pay tables and RNG are unchanged (see `ALGORITHM_AND_RNG_VERIFICATION.md`).

## What changed

**Look.** A traditional green-felt Sic Bo layout: felt `#07552E`, deep emerald `#063D24`, background `#071B12`, gold `#C8A44D`, champagne `#E8D39A`, ivory `#F5F0DC`, restrained red `#A52B2B`. Serif (Palatino stack) for casino labels, sans-serif for text and tables, tabular numerals. The reference image was used only as a style guide: it is not a background and the board is not an image.

**Board.** One continuous gold hairline grid built from real buttons (no floating cards): Small upper-left, Big upper-right, the six doubles, the six triples, Any Triple, totals 4–17, the 15 pairs, the six single numbers, and Odd/Even and four-number positions only on the profiles that offer them. Pay labels are read from the active verified profile. Ivory SVG dice sit on the positions; the result dice are translucent red SVG. Every position keeps its accessible name (pay, stake, won/lost). Chips are CSS casino chips; stakes show as small gold chips in the cell corner so they never cover the label.

**Play screen.** HUD with virtual balance, current wager, last round returned and round status; session id, turnover and drawdown are under *Session details*. One Roll button after you place chips (Confirm and Roll are the same step), Undo, Clear, End Session, Repeat last bets, Double bet. Last results are a compact strip of mini dice with the full table under an expander. The dice tumble for about 0.85 s (none with reduced motion) and only display the already-drawn result.

**Navigation.** Five destinations: Play, Strategy Lab, History, Game Guide, Settings. Odds & Probability sits inside Strategy Lab and Results Data inside History. A permanent *Simulation mode · virtual money* marker stays in the header, and on phones in the menu.

**Plain English.** For example *Import Previous Results*, *Enter Dice Results*, *Source not independently verified*. Evidence IDs, versions, regulatory references, classifications, unknowns and limitations are under *Research & Verification* in the Game Guide; the authenticity and limitation disclosures are kept.

**Strategy Lab.** Four steps (choose a scenario, set virtual funds, run, review) with defaults, advanced settings in an expander, key results first (average and median final balance, expected loss, risk of running out), a plain-English reading, and the full statistics under *More statistics and charts*. Experiments stay reproducible (profile, seed, trials). There are no recommendations from streaks.

**Data.** Import Previous Results (drag and drop, CSV or JSON, example template, preview with row-level problems, raw paste under Advanced), Saved Results (name, rounds, source, import date, verification status, actions, empty state), Enter Dice Results (visual 1–6 selectors, optional details expander). Manual, imported, simulated and live data stay visibly separate.

**Game Guide.** How a round works, what each bet pays with illustrated dice, how the profiles differ, how outcomes are generated, then the research section.

## Verification of this pass

| Check | Result |
|---|---|
| `tsc --noEmit` and production build | clean |
| Unit tests (Vitest) | 205 passed (29 new in `tests/verification.test.ts`) |
| Browser tests (Playwright, all projects) | 181 passed, 6 skipped, 0 failed: Edge desktop, 15-viewport responsive matrix and functional suites, Firefox, WebKit, iPhone/Pixel/iPad emulation, production server |
| Required viewports 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, 360×800, 390×844, 430×932, 932×430 | no console errors, no horizontal overflow on Play, Lab, History, Analytics, Data, Game Guide or Settings (screenshots in `screenshots/`) |
| Layout audit at 15 viewports | no overflow, nothing past the edge, text ≥ 11 px, touch targets ≥ 44 px |
| Orientation change | covered by the existing rotation tests (session, wagers and settlement count unchanged) |

The six skips are environment-gated: the production-server suite (needs `PW_BASE_URL`), its restart test (needs `PW_RESTART_CMD`) and the CPU-throttling check on non-Chromium engines. Run separately against `node server/index.mjs` on port 10000, the production and security suites passed (20 passed, 1 skipped for the restart command, which was not set).

## Defects found and fixed in this pass

- The e2e suite targeted the old DOM; 25 tests failed after the redesign because controls moved into expanders and labels were renamed. They were updated, not weakened.
- Header status text was 11.5 px at the smallest root size (audit failure at all viewports); raised.
- Landscape phone chips were 41 px (target 44 px) and two action buttons used 10.5 px text; fixed.
- Stake chips covered labels in narrow cells (visible at 1920 px) and the phone header status was clipped under the Menu button at 360 px; both fixed.
- Settings and the probability page still said *Rules & Sources*; now *Game Guide*.

## Not verified

- No physical devices were used. Phone, tablet and Safari results are Playwright emulation and the WebKit engine.
- No accessibility audit with a screen reader was run; roles, names and focus order are covered by automated checks only.
- Nothing was pushed or deployed.
