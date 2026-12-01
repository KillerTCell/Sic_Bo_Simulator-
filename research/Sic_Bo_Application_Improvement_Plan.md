# Sic Bo Application Improvement Plan

Based **exclusively** on the verified research in `Queensland_Sic_Bo_Research_Report.pdf/.docx`, `Sic_Bo_Evidence_Register.csv` and `sicbo_verified_rules.json`. Nothing here depends on an unverified assumption unless it is explicitly labelled and kept configurable.
**The application was not modified by this research.** Audit IDs (A1…A18) are defined in report Section 17; evidence IDs (E0xx) in the register.

## 0. Summary of what the research changes

| Topic | Before | After the research |
|---|---|---|
| Venue table pay table | "Partial" venue verification from one page | **VERIFIED at both venues** by each venue's own guide (E031, E032, E033) |
| Brisbane | "No Sic Bo evidence; unavailable" | Brisbane **publishes** a Sic Bo guide with the full pay table; only *electronic* Brisbane remains unknown (E032, E040) |
| Electronic triples/doubles | 180/11 default, 190/12 alternative | **190/12 is more probable** (Sch 8(a) cl 6 + Star Sydney Aruze rules + Crown Lucky Sic Bo) but still PROVISIONAL (E060, E061) |
| Triple counts as double | "medium" assumption | **CORROBORATED** (E033, E062) |
| Void rounds | interpretation | **CORROBORATED** (E063) |
| Settlement arithmetic | tested | **No arithmetic defect found**; all offered positions agree with evidence |

---

## 1. Critical corrections (do first)

> There is **no critical mathematical (settlement / probability) defect**. The critical items are *data-model and provenance* corrections that change which pay table users see and what the app claims.

| ID | Change | Evidence | Acceptance criteria |
|---|---|---|---|
| **P1** (A1, A15) | **Decide the default electronic pay table.** Recommended: make **190:1 / 12:1** the default for "Electronic / Lucky Sic Bo" and label it **PROVISIONAL**; keep 180/11 as the dealer-table profile. Show the Schedule 8(a) clause-vs-diagram conflict at profile selection. *(The project owner previously chose to keep 180/11; that decision predates the NSW and Crown evidence, so re-confirm.)* | E006, E007, E052, E053, E060, E061 | Unit: default electronic profile has triple 190, double 12; RTP of specific triple = 191/216 = 88.43%; e2e: board shows 190:1/12:1 and a provenance badge; docs updated |
| **P2** (A2) | Add selectable profiles **`star-goldcoast-sic-bo-table`** and **`star-brisbane-sic-bo-table`** (VERIFIED; 180/11; no odd/even/four-number). Correct RESEARCH.md, KNOWN_LIMITATIONS.md, README.md statements that Brisbane has no Sic Bo evidence and that the Gold Coast guide lacks a pay table. | E031, E032, E036 | Unit: both profiles exist, payouts equal the guide text, odd/even absent; e2e: profiles selectable, no "unavailable" notice |
| **P3** (A3) | Re-label `qld-sch8-table` as **statutory only** (Odd/Even and four-number are permitted by Schedule 8 but listed by neither venue); set `venueVerification: none`. | E003, E036 | Rules page shows the caveat; unit asserts label |
| **P4** (A4, A13) | Upgrade evidence for *triple counts as double* and *void returns wagers* to CORROBORATED/high; keep the double-rule toggle only as a labelled sensitivity switch noting that the venue margin statement contradicts the alternative. | E033, E062, E063 | Evidence-block unit test; GAME_RULES.md updated |

## 2. Verified casino-specific configurations to implement

Use `sicbo_verified_rules.json` as the schema source. Each value carries `classification` (VERIFIED / CORROBORATED / PROVISIONAL / UNKNOWN / CONTRADICTED) and evidence IDs.

| Game id | Status | Notes |
|---|---|---|
| `star-goldcoast-sic-bo-table` | **VERIFIED** | 180/31/11, totals 62-31-18-12-8-7-6, combination 6, single 1/2/12, Small/Big 1:1; limits UNKNOWN |
| `star-brisbane-sic-bo-table` | **VERIFIED** | Identical pay table to Gold Coast; evidenced separately |
| `star-goldcoast-lucky-sic-bo` | **PROVISIONAL** | Most probable 190/12; supplier Aruze PROVISIONAL; shooter format verified; limits/bonus UNKNOWN |
| `star-goldcoast-electronic-sic-bo` | **PROVISIONAL / CONTRADICTED** pay table | Offer both candidate sets, flag the conflict |
| `star-brisbane-electronic-sic-bo` | Existence only | No pay table; keep unavailable |
| Reference configs | Statutory / comparator | Never presented as Star Queensland configurations |

Schema additions needed (A14): per-field `classification`, `manufacturer`, `equipment`, `round_timing` (all nullable), `multipliers` (nullable), a `comparator` flag.

## 3. UI improvements (verified requirements first)

| ID | Item | Evidence | Acceptance |
|---|---|---|---|
| U1 (A5) | Display **minimum and maximum wagers** on the play screen (flagged "configurable default; real limits unpublished") | Sch 16 s3(2)(a) (E011, E013) | e2e: limits visible; changes with profile |
| U2 (A6) | Optional **countdown / "time limit"** that locks the slip at zero but never auto-confirms; default **off**; duration configurable and labelled unverified | Sch 16 s5(4) (E012); Diagram 8(a) | e2e with shortened timer: bets lock, balance unchanged |
| U3 (A12) | Show **previous round: amount bet, winning result, amount won** | Sch 16 s3(2)(f)–(h) (E011) | e2e: values equal last round |
| U4 (A8) | Optional **shooter step** for Lucky Sic Bo-style profiles: "Shoot" button, auto-roll after **10 s** | Sch 8(a) s7 (E008, E052) | e2e (fake timers): auto-roll at 10 s |
| U5 (A9) | Optional clearing of **losing wagers** after a brief winner highlight; winnings credited | Sch 16 s7 (E014) | e2e: losing stakes removed |
| U6 (A10) | **Double Bet** button; align **Cancel** wording | Diagram 8(a), NSW Diagram A (E090, E091) | e2e: doubles all wagers within limits |
| U7 (A11) | **Game rules / help** dialog showing the profile's payouts | Sch 16 s3(2)(i) | e2e: dialog lists payouts |
| U8 (A16) | Show "configurable default" label on chips and limits; do not present A$2 as verified | E071, E093 | UI label test |

## 4. API integrations

| Item | Action |
|---|---|
| Live results (Mode A) | **Keep disabled.** No authorised feed exists (E080). |
| Historical results | Only through user-supplied CSV/JSON (Mode C), labelled *unverified provenance*. |
| Future adapter | Server-side only; credentials via `SICBO_API_KEY`, `SICBO_API_BASE_URL`, `SICBO_TABLE_ID` placeholders; route every event through the existing `LiveSettlementGuard`; add **real** integration tests only after written authorisation. |
| Mock tests | Keep, clearly labelled **mocked**. |

## 5. Statistical improvements (A7)

OLGR's RNG standard lists nine tests and a 95% chi-squared criterion on ≥100,000 results (E016). Extend `src/rng/battery.ts` with:

1. **Gap test** (interval between repeats of each result),
2. **Poker test** (patterns in groups of five results, chi-squared),
3. **Coupon-collector test**,
4. **Permutation / dependence test** across consecutive results (extend beyond die 1),
5. **Run test** (runs up/down),
6. **Spectral / visual map** (export a plot; not a pass/fail test),
7. **Sub-sequence tests** (halves and quarters of a long sequence),
8. **Grouped-result tests** — apply the frequency test to every betting group (Big/Small, totals, pairs, singles) because OLGR applies tests to grouped results,
9. **Lower-tail check** — flag results that are *too* uniform (OLGR: "too close to expected" is also non-random),
10. keep the existing equi-distribution, serial-correlation and independence tests.

Acceptance: each test has unit coverage on seeded data; `STATISTICAL_VALIDATION.md` lists every test with its p-value; failure thresholds are documented; the report states clearly that passing does not prove perfection. Also keep: draw dice **only after bets are locked** (OLGR 4.11) — already satisfied.

## 6. Features blocked by missing information

| Feature | Blocked by | Evidence |
|---|---|---|
| Lucky Sic Bo bonuses, jackpot, random multipliers | No published rules or odds | E009, E058, E059 |
| Real betting-window length, tumble time, announcement and settlement delays, round duration | Not published | E070, E073 |
| Real chip denominations and table/terminal limits | Not published | E071, E093 |
| Gold Coast / Brisbane electronic pay table (confirmed) | Needs terminal evidence or OLGR confirmation | E007, E061 |
| Brisbane electronic profile | No venue evidence | E040, E055 |
| Live and historical Star results | No authorised source | E080, E084 |
| Manufacturer/model/software metadata (confirmed) | No public source | E054, E056 |

## 7. Future research requirements

Each item states what would upgrade which finding.

1. **Pay table on the terminal.** A photograph or transcription of the help/paytable screen at a Gold Coast Lucky Sic Bo terminal (and any Brisbane electronic terminal) — resolves E007/E061, upgrades supplier identification (E054) if the manufacturer plate is visible.
2. **OLGR approval record** for the product (via OLGR Technical Unit or an information request) — confirms supplier, version, approved pay table and jackpot parameters.
3. **Written answer from The Star** on limits, chip values and the wagering period.
4. **Timing study (personal observation, where permitted):** record start/stop times over ≥100 rounds for wagering window, tumble, announcement and settle delays; report mean, spread and sample size. Until then keep timings configurable and labelled UNVERIFIED.
5. **Historical data:** ask whether anonymised round results may be released for research (see API file §8).
6. **Re-verify** the venue guides and Casino Gaming Rule periodically; the guides are dated 2025-06.

## 8. Automated testing requirements

| Area | Tests to add |
|---|---|
| Rules data | Schema test: every value has a classification and valid evidence IDs; `comparator: true` configs never selectable as Star profiles |
| Pay tables | Unit: each venue profile payouts equal the text of its guide (parse the guide's "PAYS N TO 1" lines); RTP/edge values equal the independent Python results |
| Triples / doubles | Parametrised tests for 180/11 and 190/12 including the corroborated "triple counts as double" |
| Brisbane/Gold Coast separation | Unit: venue profiles have distinct ids/evidence; docs build fails if Brisbane text claims "no Sic Bo evidence" |
| UI | e2e for min/max display, countdown lock, shooter auto-roll, previous-round fields, double bet, help dialog |
| Statistics | Unit for each new RNG test; regenerate `STATISTICAL_VALIDATION.md` |
| Cross-validation | Keep `research/scripts/sim_crosscheck.ts` + `verify_math.py`; fail CI if any |z| > 4 |
| Live feed | Mocked tests stay mocked; add real tests only with an authorised feed |

## 9. Suggested sequence

1. **P1–P4** (data model and docs) — small, high impact. 
2. **U1, U3** (required terminal displays), then **U2, U4** (timing features, optional).
3. **Statistical battery** (§5).
4. **UI parity** (U5–U8).
5. Revisit blocked features when new evidence arrives (§7).
