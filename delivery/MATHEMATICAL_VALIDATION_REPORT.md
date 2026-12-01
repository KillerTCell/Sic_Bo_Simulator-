# Mathematical validation report

Everything below is checked by automated tests that currently pass (`npm test`: 176 passed; `npm run test:e2e`: 99 passed (+ 6 production-only specs)). Nothing here is an estimate of "accuracy": each check either holds exactly or is a stated statistical tolerance.

## 1. Three independent statements of the same maths

| Implementation | Where | Role |
|---|---|---|
| Production engine | `src/engine/*.ts` | Compiles each rules profile into one `Int16Array[position × 216 + outcome]` of **net multipliers**; used by settlement, probability tables, the exact session solver and the Monte Carlo |
| Test oracle | `tests/engine.test.ts` (`oracleOdds`, written separately from the engine) and `e2e/helpers.ts` | Re-states every payout rule in plain `switch` code |
| Python reference | `research/scripts/verify_math.py` → `research/verification/math_verification.json` | Independent exact-fraction implementation (written during the research phase) |

## 2. Exhaustive settlement: every outcome × every position × every profile

`tests/engine.test.ts` loops over **all 216 ordered dice outcomes** for **every offered position** of **every playable profile** (7 profiles: 50 positions for the six venue/electronic/clause/diagram profiles, 56 for the statutory table) and compares `settleRound` with the oracle. The generated `docs/PAYOUT_VERIFICATION.md` records, per profile, `positions × 216` settlements re-derived through `settleRound` and **0 EV mismatches** against the probability module. The browser test `e2e/play.spec.ts` repeats the check through the real UI: every position can take a chip, and settlement and the winning-position highlight match the oracle.

Also asserted: 216 distinct outcomes with index round-trip; sum distribution 1, 3, 6, 10, 15, 21, 25, 27, 27, 25, 21, 15, 10, 6, 3, 1; exactly 6 triples; a triple loses Big/Small, wins Any Triple and its specific triple, and wins its specific double; totals win on triples; single numbers pay 1 / 2 / 12 on one / two / three matching dice; void rounds return all wagers; wagers beyond the available balance, below the minimum, above the maximum, or above the optional round cap are rejected.

## 3. Closed forms the tests reproduce (all exact fractions of 216)

For a position that wins `w` of 216 outcomes with net odds `n`:
P = w/216, fair odds = (216 − w)/w, RTP = w(n + 1)/216, house edge = 1 − RTP, gross return on a win = stake × (n + 1), net on a win = stake × n. For a two-outcome position the mean is μ = P·n − (1 − P) and the variance is **P(1 − P)(n + 1)²**; the single-number bet has three payouts, so its variance is computed as E[X²] − μ² over the 216 outcomes. SD = √variance (e.g. Big: 1.000; specific triple at 180:1: 12.29).

| Position | w | Net odds | House edge |
|---|---:|---:|---:|
| Small / Big | 105 | 1:1 | 2.78 % |
| Any Triple | 6 | 31:1 | 11.11 % |
| Specific triple | 1 | 180:1 (venue tables) / 190:1 (provisional) | 16.20 % / 11.57 % |
| Specific double | 16 | 11:1 / 12:1 | 11.11 % / 3.70 % |
| Total 4 or 17 | 3 | 62:1 | 12.50 % |
| Total 5 or 16 | 6 | 31:1 | 11.11 % |
| Total 6 or 15 | 10 | 18:1 | 12.04 % |
| Total 7 or 14 | 15 | 12:1 | 9.72 % |
| Total 8 or 13 | 21 | 8:1 | 12.50 % |
| Total 9 or 12 | 25 | 7:1 | 7.41 % |
| Total 10 or 11 | 27 | 6:1 | 12.50 % |
| Two-dice combination | 30 | 6:1 | 2.78 % |
| Single number (1/2/12) | 75 + 15 + 1 | 1:1 / 2:1 / 12:1 | 3.70 % |

These agree with the research file's own statement that venue house margins range from 2.8 % to 16.2 % on the dealer table.

## 4. Worked payout examples (asserted only for verified-payout profiles)

| Example | Result |
|---|---|
| A$1 on a specific triple at 180:1 wins | **A$181** returned (A$180 profit + stake) |
| Five A$1 specific triples, one hits | net **A$176** (181 − 5) |
| Six A$1 specific triples, one hits | net **A$175** (181 − 6) |

These are tested in `tests/engine.test.ts` on the VERIFIED 180:1 profiles. They are deliberately **not** asserted for the PROVISIONAL 190:1 profiles, where the same plays return A$191 / A$186 / A$185.

## 5. Exact session maths (new) and independent cross-checks

`src/engine/exact.ts` solves flat plans exactly by dynamic programming over the bankroll (the same session rule as the simulator: a session ends when the next required stake cannot be funded). For five specific A$1 triples, Gold Coast dealer table, A$100, 100 rounds:

| Quantity | Exact |
|---|---:|
| Mean ending bankroll | A$64.49 |
| P(finish profitably) | 18.707 % |
| P(bankroll exhausted) | 81.293 % |

* `tests/exact.test.ts` asserts the TypeScript solver equals the Python solver's published constants.
* The same tests assert the **Monte Carlo** (same engine as interactive play) agrees with the exact result within 4 standard errors for each verified profile.
* `e2e/analytics.spec.ts` asserts the browser shows the Python constants, and that the Lab's 10,000-session run agrees with the exact calculation with |z| < 4 on all four metrics.
* The research file records its own simulator cross-check (`simulator_crosscheck`, e.g. mean ending A$64.49 exact vs A$64.39 simulated, z = −0.66).
* Round-distribution probabilities sum to exactly 1 and the distribution's mean equals the sum of the per-position EVs.

Throughput (`npm run bench`, single thread, this machine): 1,000,000 sessions × 100 rounds in 2.1–3.2 s, heap ≤ 37 MB. In the app the Lab runs in Web Workers and reports progress.

## 6. Randomness

* **Interactive play:** Web Crypto (`crypto.getRandomValues`) with rejection sampling, so each die is exactly uniform on 1–6. Dice are drawn only after bets lock (OLGR RNG standard clause 4.11).
* **Backtests:** seeded xoshiro128** with per-trial streams `(seed, trial)`, so results do not depend on worker count.
* **Battery** (`tests/rng.test.ts`, `docs/STATISTICAL_VALIDATION.md`): joint χ² on 216 outcomes; faces; per-die position; sums; triples; independence of consecutive rounds; lag-1 autocorrelation; **poker, gap, runs, coupon-collector, grouped-result, sub-sequence**; and a **two-tailed** check, so a generator that is *too uniform* is flagged as well as one that is too lumpy.
* **Negative controls** prove the tests can fail: a generator giving six 18 % of the time, one that repeats the previous round 10 % of the time, and one cycling all 216 outcomes in order are all rejected (p-values of 1e-225 to 0, and p = 1.0000 on the joint test for the too-uniform generator).
* Fixed seeds make the unit tests deterministic; the CSPRNG is tested non-deterministically at a very strict threshold (1e-5 per check).
* **Not implemented:** spectral (DFT) test, NIST SP 800-22 and Dieharder. Passing statistical tests is absence of evidence of a defect, not proof of randomness, and says nothing about any casino's physical dice or RNG.

## 7. What is not mathematically validated

* Which pay table a particular Star electronic terminal uses (unknown; see KNOWN_LIMITATIONS.md).
* Jackpot/bonus mechanics (unpublished, not modelled).
* Observed casino results (none exist for this project; observed analytics describe only user data and make no predictions).
