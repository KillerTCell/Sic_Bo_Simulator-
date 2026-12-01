# Algorithm and RNG verification (UI overhaul QA pass)

Scope: the settlement engine, the pay tables and the random number generators, checked again independently of the redesign.
Everything here is a virtual-money simulation. No claim below is about a casino's proprietary software, which this project has never seen.

## 1. Three things that must not be confused

| Layer | Dealer table (Gold Coast, Brisbane) | Lucky Sic Bo (Gold Coast) | Electronic terminals | What the simulator does |
|---|---|---|---|---|
| **How the dice outcome is produced** | Three physical dice shaken in an automatic tumbler (VERIFIED; E031, E032, E018). The Gold Coast and Brisbane tables share the same tumbler type (CORROBORATED; E074). | Physical dice, read by sensors (PROVISIONAL; E038, E052, E053, E075). | Existence only (E035). Nothing published about how they generate a result. | **Electronic RNG**, three independent fair six-sided dice. This is *mathematically equivalent* to a fair physical tumbler under the fair-dice assumption. It is not a reproduction of the physical process, and the original generator is unverifiable. |
| **Bet and pay table** | Printed in each venue's guide (VERIFIED). Gold Coast and Brisbane are separate profiles; they are not assumed identical (they happen to print the same numbers). | 190:1 / 12:1 reading is PROVISIONAL. | Contested; kept as an honestly unavailable profile. | One compiled pay table per profile, shared by settlement, probability tables, the exact calculator and Monte Carlo. |
| **Settlement** | Win = stake kept plus N:1; loss = stake cleared; any triple loses Small, Big, Odd and Even. | same | same | `settleRound`, integer cents, the only place money moves. |

The simulator does not claim a proprietary RNG, a certified RNG or a casino-equivalent RNG. The regulatory RNG standard in the evidence (E016) treats dice as *mechanical* RNGs, which is a different thing from the electronic generator used here, and this is stated in the Game Guide under Research & Verification.

## 2. Independent verification of the maths

New file `tests/verification.test.ts` (29 tests). Expected values come from the separate Python implementation (`research/verification/math_verification.json`, exact fractions) or from a naive evaluator written from the rules text, never from the code under test.

| Check | Result |
|---|---|
| Every position of 5 verified pay tables (50 or 56 positions each): winning outcomes /216, P(win), RTP, house edge equal the Python figures to 1e-12 | pass |
| The two Queensland readings (190:1 / 12:1 and 180:1 / 11:1) differ only in doubles and triples | pass |
| Naive evaluator vs engine for every position × all 216 outcomes × 3 profiles, including net and gross | pass (an early mismatch was a wrong expectation in the new test, 60:1 instead of the guide's 62:1 for totals 4 and 17 and 5:1 instead of 6:1 for pairs; the engine was right and matched the venue guide) |
| Single number pays 1:1 / 2:1 / 12:1 and returns the stake with the win | pass |
| A triple loses Small, Big, Odd and Even for all six triples | pass |
| Cancelled round: every stake returned, net 0, no winners | pass |
| Simultaneous winners: net = Σ per-bet net; gross − stake = net; merged duplicate bets give exactly double | pass for all 216 outcomes |
| Exact expected value of a multi-position slip over the 216 outcomes equals the RTP-implied value | pass |
| Monte Carlo replay: for 5 plans (flat, Any Triple, mixed, Martingale at A$100 and at A$10,000) every trial's final balance equals a hand replay using `settleRound` and the documented dice stream | pass (200 trials) |

Together with the existing suites (216-outcome oracle, fast-check properties on gross/net/bankroll reconciliation, exact dynamic programme vs Python, Monte Carlo vs exact within 4 standard errors) the unit run is 205 tests, all passing.

## 3. RNG audit

| Requirement | Evidence |
|---|---|
| Interactive play uses a secure RNG | `CryptoRng` (Web Crypto `getRandomValues`), rejection sampling so that `uniformInt(6)` has no modulo bias (`limit % 6 === 0` is asserted). |
| Research uses a documented seeded RNG | `SeededRng` (xoshiro128**, seeded by a cyrb128 hash). Trial *i* draws from the stream `seed#i`, so results do not depend on how many workers ran. |
| Outcomes are independent of bankroll, wagers, previous results, streaks, behaviour and session length | Structural: `dice()` and `die()` take no arguments and the generator holds no player state (asserted). Differential: the Monte Carlo engine's results equal a replay that regenerates the dice from the seed alone and ignores the plan. Statistical (new): uniform over the 216 outcomes, no dependence of the next round on the previous total class (contingency test) and no streak effect (Big frequency after 3+ Bigs equals the unconditional 105/216) for two seeded streams and the real CSPRNG. |
| The test can fail | The existing battery has negative controls (a biased generator, a correlated generator and a "too uniform" cycling generator are all detected). |
| Live feed | Still not available; the live mode is disabled and says so. |

Limits: statistical tests can only show that no defect was found at their power; they do not prove randomness, and they say nothing about any casino's generator.

## 4. Display accuracy

All pay labels on the board are read from the active verified profile, so switching profile changes the labels (Small/Big, doubles 11 or 12, triples 180 or 190, totals, pairs, singles, and Odd/Even and four-number only where the profile offers them). The dice animation is presentation only: the dice are drawn after the wagers are locked (`PlayPage.roll`), the roughly 0.85 s tumble (skipped under reduced motion) merely delays showing them, and settlement uses the drawn values. Nothing from the animation, the click timing or the layout reaches the generator.
