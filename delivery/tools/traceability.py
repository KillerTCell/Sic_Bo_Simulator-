#!/usr/bin/env python3
"""
Research-to-implementation traceability matrix -> delivery/RESEARCH_TRACEABILITY_MATRIX.csv
Statuses are the only thing edited as work completes (STATUS dict at the bottom). Allowed values:
  Implemented and tested | Implemented with limitations | Not applicable |
  Blocked by unavailable evidence | Blocked by unavailable authorised access | Failed or incomplete | Planned
"""
import csv, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
R, J, P, CSVF = "Research report", "sicbo_verified_rules.json", "Improvement plan", "Evidence register"

# id, finding, evidence IDs, source documents, existing behaviour (baseline v1), required behaviour, affected files, priority, testing,
ROWS = [
 ("T01", "Dealer-table pay table is VERIFIED at both venues by each venue's own guide", "E031, E032, E033", f"{R} §4,5,9; {J}; {P} P2", "No venue table profile; default profile labelled 'partial' venue verification", "Selectable profiles star-goldcoast-sic-bo-table and star-brisbane-sic-bo-table generated from the verified JSON (180/11/31, totals 62…6, combo 6, single 1/2/12)", "src/rules/*, src/engine/types.ts", "Critical", "Exhaustive 216-outcome settlement per profile; guide-text parse test; e2e profile selection"),
 ("T02", "Brisbane DOES publish a Sic Bo guide; earlier docs said it did not", "E032, E040", f"{R} §3,5; {P} P2/A2", "star-brisbane-electronic 'unavailable: no Sic Bo evidence'; RESEARCH.md/KNOWN_LIMITATIONS.md/README.md repeat the error", "Correct statements everywhere; Brisbane table profile selectable; Brisbane electronic stays unavailable with accurate reason", "RESEARCH.md, KNOWN_LIMITATIONS.md, README.md, src/rules", "Critical", "Docs grep test; e2e Brisbane selection"),
 ("T03", "Gold Coast guide page 2 holds the pay table (previously missed)", "E031", f"{R} §4", "Docs say guide shows layout only", "Evidence recorded per profile; docs corrected", "RESEARCH.md, GAME_RULES.md", "High", "Docs grep test"),
 ("T04", "Neither venue lists Odd/Even or four-number bets", "E036", f"{R} §8,9; {P} P3", "qld-sch8-table offered odd/even/four with 'partial' venue verification", "Relabel as Queensland statutory simulation; no venue profile offers them", "src/rules", "High", "Profile unit test: venue profiles lack odd/even/four"),
 ("T05", "Sch 8(a) clause 6 (190/12) conflicts with Diagram 8(a) and guides (180/11)", "E006, E007", f"{R} §7,9; {J}", "Clause and diagram profiles existed; no conflict display", "Both readings available as labelled Queensland simulation profiles; conflict shown at selection", "src/rules, src/ui/PlayPage.tsx, RulesPage.tsx", "Critical", "Unit: payouts per reading; e2e: conflict banner"),
 ("T06", "190/12 corroborated by Star Sydney (NSW) and Crown Lucky Sic Bo", "E052, E053, E060, E061", f"{R} §9; {P} P1", "Default electronic profile 180/11", "Electronic/Lucky Sic Bo venue profiles use 190/12 labelled PROVISIONAL; dealer table keeps verified 180/11", "src/rules", "Critical", "Unit: triple 190, double 12, RTP 88.43%/96.30%; e2e badge"),
 ("T07", "Lucky Sic Bo exists at Gold Coast (shooter format)", "E037", f"{R} §4; {J}", "Listed as unavailable", "Playable provisional profile with shooter step and clear provenance", "src/rules, PlayPage.tsx", "High", "e2e shooter flow"),
 ("T08", "Lucky Sic Bo supplier Aruze is PROVISIONAL", "E050, E051, E052, E054", f"{R} §6; {J}", "No manufacturer metadata", "manufacturer field with classification shown in UI", "src/engine/types.ts, src/rules, RulesPage.tsx", "Medium", "Schema test: manufacturer never VERIFIED for Star venues"),
 ("T09", "Hardware model / software version / install date UNKNOWN", "E055, E056", f"{R} §6", "Not represented", "Fields present as null with UNKNOWN classification", "src/rules", "Medium", "Schema test: unknown values are null"),
 ("T10", "A triple counts as a win on its specific double (corroborated)", "E033, E062", f"{R} §8; {P} P4", "Evidence 'medium'; toggle modelled opposite reading", "Fixed true for all profiles; evidence CORROBORATED; no UI toggle", "src/rules, src/engine/core.ts", "Medium", "Exhaustive oracle tests (16 outcomes)"),
 ("T11", "Void/no-spin round returns wagers", "E010, E063", f"{R} §8; {P} P4", "Implemented; confidence 'medium'", "Keep; evidence CORROBORATED; re-tumble wording", "src/game/session.ts, rules", "Low", "Unit + e2e void test"),
 ("T12", "Big/Small lose on any triple; totals win on triples", "E004", f"{R} §8", "Implemented", "Preserve", "src/engine/core.ts", "Critical", "Exhaustive oracle tests"),
 ("T13", "Single number pays 1/2/12 on 1/2/3 dice", "E031", f"{R} §8", "Implemented", "Preserve", "src/engine/core.ts", "Critical", "Exhaustive oracle tests"),
 ("T14", "Odds are net-profit odds (A$1 at 180:1 returns A$181)", "E005, E031", f"{R} §8", "Implemented", "Preserve; explicit tests for verified profiles; 190 variants labelled", "tests/engine.test.ts", "Critical", "Unit: A$181 gross; five triples A$176; six A$175"),
 ("T15", "Terminals must display min/max wagers", "E011, E013", f"{R} §17 A5; {P} U1", "Limits only in error messages", "Visible limits line flagged 'configurable default — real limits unpublished'", "src/ui/PlayPage.tsx", "High", "e2e: limits visible per profile"),
 ("T16", "Countdown required on terminals; duration unknown", "E012, E070, E072", f"{R} §15; {P} U2", "No countdown", "Optional countdown (default off); at zero bets lock and the round plays; length configurable, labelled unverified", "src/ui/PlayPage.tsx, store.tsx", "Medium", "e2e with fake clock"),
 ("T17", "Shooter has 10 s then auto-roll", "E008, E052", f"{R} §15; {P} U4", "No shooter step", "Shoot step for shooter-format profiles; auto-roll after 10 s", "src/ui/PlayPage.tsx", "Medium", "e2e: Shoot button; auto-roll via fake clock"),
 ("T18", "Terminal shows previous round bet, result, win", "E011", f"{R} §17 A12; {P} U3", "Previous P/L only", "Meters: previous bet, previous result, previous win", "src/ui/PlayPage.tsx", "Medium", "e2e: values equal last round"),
 ("T19", "Losing wagers cleared; winnings credited", "E014", f"{R} §17 A9; {P} U5", "Losing chips remain, dimmed", "After settlement losing wagers cleared (setting to keep)", "src/ui/Board.tsx, PlayPage.tsx", "Low", "e2e"),
 ("T20", "Repeat Bet, Double Bet, Cancel on terminals", "E090, E091", f"{R} §14; {P} U6", "Undo/Clear/Repeat only", "Add Double Bet; keep Undo and Clear Bets", "src/ui/PlayPage.tsx", "Low", "e2e: double within limits/balance"),
 ("T21", "Terminal help / game rules button", "E011, E090", f"{R} §17 A11; {P} U7", "Rules on a separate page", "Game Rules dialog with the active profile's payouts and provenance", "src/ui/PlayPage.tsx", "Low", "e2e dialog lists payouts"),
 ("T22", "Terminal element inventory (meters, results table, tumbler window, message board)", "E090, E091", f"{R} §14", "Generic status tiles", "Meter strip, message board, results table, dice window arranged like the verified layout (original artwork)", "src/ui/*, styles.css", "High", "e2e + screenshot inspection"),
 ("T23", "Winning positions illuminated", "E092", f"{R} §14", "Implemented", "Preserve", "src/ui/Board.tsx", "High", "e2e highlights match oracle"),
 ("T24", "No wager change after 'no more bets'", "E012", f"{R} §15", "Implemented (locked flag)", "Preserve + countdown lock", "src/ui/PlayPage.tsx", "Critical", "e2e: board disabled when locked"),
 ("T25", "Chip values and limits are unpublished", "E071, E093", f"{R} §8; {P} U8", "Defaults not labelled on Play", "Defaults labelled everywhere; A$2 chip not presented as verified", "rules, PlayPage.tsx", "Medium", "e2e label present"),
 ("T26", "Jackpot wager / bonus parameters unpublished", "E009, E058, E059", f"{R} §8; {P} §6", "Not modelled", "Not modelled; shown as 'not modelled — parameters unpublished'; no fabricated multipliers", "src/rules, RulesPage.tsx", "Info", "Schema test: multipliers null"),
 ("T27", "Round timing largely UNKNOWN", "E070, E073", f"{R} §15", "Fixed animation delay", "Timing block with nulls; configurable timings labelled unverified", "src/rules, PlayPage.tsx", "Medium", "Schema test"),
 ("T28", "No authorised live feed exists", "E080, E085", "Sic_Bo_API_Investigation.md", "Live mode disabled; guard tested with mocks", "Live mode disabled with explanation and status panel; no fabricated feed; API_INTEGRATION_STATUS.md", "src/providers/live.ts, PlayPage.tsx", "Critical", "e2e: live disabled; no external requests"),
 ("T29", "No public historical dataset", "E084", "Sic_Bo_API_Investigation.md §8", "Mode C for user data", "Mode C labelled user-supplied; documented", "src/providers/historical.ts", "High", "Existing e2e + labels"),
 ("T30", "Third-party online trackers are not Star data", "E083", "Sic_Bo_API_Investigation.md §3.1", "Not used", "Never used; test that no external requests occur", "e2e/pages.spec.ts", "High", "e2e no external network"),
 ("T31", "RNG must not generate results until bets closed", "E016", f"{R} §7", "Implemented", "Preserve", "src/ui/PlayPage.tsx", "High", "e2e: dice hidden before lock"),
 ("T32", "RNG standard lists nine statistical tests", "E016", f"{P} §5; {R} §17 A7", "3 of 9 tests", "Add gap, poker, coupon-collector, run, sub-sequence, grouped and permutation tests with lower-tail check; spectral not implemented", "src/rng/battery.ts, tests/rng.test.ts", "Medium", "Unit tests per test; validation report"),
 ("T33", "Physical dice are mechanical RNGs; bias monitoring", "E016, E018", f"{R} §7", "Not stated in app", "Limitation documented: simulator assumes fair dice", "KNOWN_LIMITATIONS.md", "Low", "Doc check"),
 ("T34", "All 216 outcomes enumerated; probabilities exact", "E100", f"{R} §10; verification/", "Implemented", "Preserve; add variance, per-profile exhaustive tests, equality with research JSON", "src/engine/*, tests/*", "Critical", "Unit"),
 ("T35", "Monte Carlo agrees with exact dynamic programming", "E101", f"{R} §16", "Python-only DP", "TypeScript exact session calculator; shown beside Monte Carlo for flat plans; unit-tested against Python constants", "src/engine/exact.ts, LabPage.tsx", "High", "Unit vs Python values; e2e panel"),
 ("T36", "Rules schema needs classification, manufacturer, timing, multipliers", "E050–E056", f"{P} §2; {R} §17 A14", "Evidence confidence only", "Profiles built from sicbo_verified_rules.json with these fields", "src/rules/*, types.ts", "High", "Schema validation test"),
 ("T37", "Profile naming overstated venue linkage", "E061", f"{R} §17 A15", "'The Star Gold Coast (indicative)' on diagram profile", "Casino/variant/provenance naming", "src/rules", "Low", "Rules page test"),
 ("T38", "Comparator documents must not be Star profiles", "E052, E053", f"{J} reference_configs", "n/a", "Reference configs never selectable as Star profiles", "src/rules/index.ts", "High", "Unit"),
 ("T39", "Per-position variance and gross/net figures required", "E100", "Task brief §6", "No variance", "Variance/SD, gross return and net profit per unit in probability tables and exports", "src/engine/probability.ts, AnalyticsPage.tsx", "Medium", "Unit vs closed forms"),
 ("T40", "Observed vs expected analytics by data source", "E016", "Task brief §11", "Frequency check on datasets only", "Observed vs expected panel per source (simulated, historical, manual, live), chi-square, CIs, no-prediction notice", "src/ui/AnalyticsPage.tsx", "Medium", "e2e"),
 ("T41", "Brisbane electronic: no venue evidence", "E040, E055", f"{R} §5; {J}", "Unavailable", "Unavailable with accurate reason; Queensland simulation profiles offered", "src/rules", "Medium", "e2e"),
 ("T42", "FATG/ETG rules must follow the Casino Gaming Rule", "E017", f"{R} §7", "Followed", "Preserve", "src/rules", "Low", "n/a"),
 ("T43", "Terminals share one tumbler outcome (shooter format)", "E074", f"{R} §15", "Single player", "Explained in game rules dialog; no multi-terminal simulation (single virtual terminal)", "PlayPage.tsx", "Low", "Doc"),
 ("T44", "Responsive layouts at 1920/1440/1280/768/390", "—", "Task brief §13", "Checked at 3 sizes", "Inspected and tested at 5 sizes", "styles.css, e2e", "High", "Playwright overflow + screenshots"),
 ("T45", "No credentials / secrets / real-money features", "—", "Task brief §14", "None", "Preserve; CSP; npm audit; secret scan", "index.html, scripts", "Critical", "Secret scan test; npm audit"),
 ("T46", "One-click startup", "—", "Task brief §16", "npm commands", "START_SICBO.bat", "START_SICBO.bat", "Medium", "Run script"),
]
HEADER = ["ID", "Research finding", "Evidence ID", "Source document", "Existing application behaviour (baseline v1)", "Required behaviour", "Affected files", "Implementation priority", "Testing requirements", "Completion status", "Status notes"]

IT, IL, NA, BE, BA = ("Implemented and tested", "Implemented with limitations", "Not applicable",
                      "Blocked by unavailable evidence", "Blocked by unavailable authorised access")
STATUS = {      # id -> (status, notes); each note names the test that proves it
 "T01": (IT, "Profiles star-goldcoast-sic-bo-table and star-brisbane-sic-bo-table, classification VERIFIED. tests/profiles.test.ts (payouts equal the figures printed in each venue's own guide); e2e/venue.spec.ts."),
 "T02": (IT, "Brisbane dealer table is a separate selectable profile with its own evidence IDs; stale statements corrected in README/RESEARCH/KNOWN_LIMITATIONS/GAME_RULES. tests/profiles.test.ts; e2e/venue.spec.ts."),
 "T03": (IT, "Evidence E031 cited by the profile and shown on the Rules page. e2e/pages.spec.ts (rules page)."),
 "T04": (IT, "Neither venue profile offers Odd/Even or four-number positions (50 positions at the venues; 56 only in the statutory simulation profile). tests/profiles.test.ts; e2e/venue.spec.ts; e2e/pages.spec.ts."),
 "T05": (IT, "Conflict shown to the user (profile warning, rules page, Game Rules dialog). Both readings playable: qld-sch8a-electronic-clause (190/12) and qld-sch8-table (180/11). e2e/venue.spec.ts."),
 "T06": (IL, "Gold Coast Lucky Sic Bo and electronic profiles use 190:1 / 12:1 and are labelled PROVISIONAL (inferred from corroboration, not printed by the venue). Cannot be upgraded without venue evidence."),
 "T07": (IL, "Playable PROVISIONAL profile with shooter step (Shoot button, 10 s auto-roll). e2e/venue.spec.ts (shooter, fake-clock auto-roll). Pay table is inferred, not venue-verified."),
 "T08": (IL, "Manufacturer 'Aruze' shown with PROVISIONAL badge; not stated as fact. tests/profiles.test.ts; e2e/pages.spec.ts."),
 "T09": (BE, "Hardware model, software version and install date are stored as null/UNKNOWN. No public source exists."),
 "T10": (IT, "A triple wins on its specific double in every profile. tests/engine.test.ts (all 216 outcomes x every position x every profile vs independent oracle)."),
 "T11": (IT, "Void round returns every wager. tests/session.test.ts; e2e/play.spec.ts (manual mode void)."),
 "T12": (IT, "tests/engine.test.ts exhaustive oracle; e2e/play.spec.ts (every position vs oracle)."),
 "T13": (IT, "Single number pays 1/2/12 on 1/2/3 dice. tests/engine.test.ts; e2e/play.spec.ts."),
 "T14": (IT, "Net-profit odds; gross return = stake x (odds+1). tests/engine.test.ts; docs/PAYOUT_VERIFICATION.md (A$181, five triples A$176, six triples A$175 examples)."),
 "T15": (IL, "Min/max wager shown on the play screen and enforced. Real limits are unpublished (E071, E093): defaults are labelled 'configurable defaults'. e2e/venue.spec.ts."),
 "T16": (IL, "Optional countdown (off by default, length user-set, locks bets at zero, auto-plays when chips are down, restarts with notice when none). The venue duration is UNKNOWN. e2e/venue.spec.ts (fake clock). A stale-closure defect found by this test was fixed."),
 "T17": (IT, "Shooter window 10 s then auto-roll. e2e/venue.spec.ts."),
 "T18": (IT, "Previous-round meters (bet, result, won) equal the settled round. e2e/venue.spec.ts."),
 "T19": (IT, "Losing wagers cleared after settlement (option to keep them visible). e2e/venue.spec.ts."),
 "T20": (IT, "Confirm, Undo, Clear, Repeat Previous (with confirmation), Double Bet (balance-checked). e2e/play.spec.ts; e2e/venue.spec.ts."),
 "T21": (IT, "Game Rules dialog with provenance, pay table and what is NOT modelled. e2e/venue.spec.ts."),
 "T22": (IL, "Meters (round, time limit, credit, bet, available, win, total wagered, previous round), message board, results table, dice window, chips, bet summary. Original assets; the real terminal's exact layout is only partly documented (E090, E091), so it is an approximation, not a replica."),
 "T23": (IT, "Winning positions highlighted for every position and outcome. e2e/play.spec.ts (every position vs oracle)."),
 "T24": (IT, "After Confirm, placing, removing, undoing, clearing, repeating and ending are disabled. e2e/venue.spec.ts (betting cutoff)."),
 "T25": (IL, "Default chips A$1-A$100 and limits A$1-A$5,000 are configurable defaults, labelled as not published."),
 "T26": (BE, "Jackpot/bonus multipliers are not published (E009, E058, E059). Not modelled; the UI says so. No multipliers invented."),
 "T27": (IL, "Wagering period and shooter window: only shooter 10 s is sourced. Others are UNKNOWN and user-configurable."),
 "T28": (BA, "No authorised live Sic Bo feed exists (E080, E085). Verified Live Results mode is listed, disabled and explained; never substituted silently. e2e/venue.spec.ts; API_INTEGRATION_STATUS.md."),
 "T29": (BE, "No public historical dataset (E084). Historical Replay accepts only user-supplied files, labelled as such. e2e/data.spec.ts."),
 "T30": (IT, "No third-party data is used; the app makes no external requests. e2e/pages.spec.ts (no external requests); e2e/venue.spec.ts (offline)."),
 "T31": (IT, "Dice are drawn only after bets lock; shooter dice stay hidden until Shoot. e2e/venue.spec.ts."),
 "T32": (IL, "Battery implemented: joint, faces, per-position, sums, triples, independence, autocorrelation, poker, gap, runs, coupon collector, grouped, sub-sequence, two-tailed, with negative controls (tests/rng.test.ts, docs/STATISTICAL_VALIDATION.md). Spectral test and NIST/Dieharder suites are NOT implemented."),
 "T33": (NA, "Physical dice are outside the simulator's scope. Only the mathematical model is simulated."),
 "T34": (IT, "tests/engine.test.ts: all 216 outcomes, every position, every profile; exact fractions."),
 "T35": (IT, "tests/exact.test.ts (DP vs Monte Carlo within 4 SE; TS DP vs independent Python constants); e2e/analytics.spec.ts."),
 "T36": (IT, "Schema with five-level classification, manufacturer, timing, multipliers, evidence IDs; validated at load. tests/profiles.test.ts."),
 "T37": (IT, "Comparators (Star Sydney, Crown) are not selectable profiles; 'Queensland rules simulation' is labelled as not a casino claim. tests/profiles.test.ts; e2e/venue.spec.ts."),
 "T38": (IT, "Same as T37."),
 "T39": (IT, "Variance, SD, net/gross if win, fair odds, RTP, house edge per position. tests/engine.test.ts; e2e/pages.spec.ts."),
 "T40": (IT, "Observed vs expected by data source, never mixed; sample size; chi-square; CSV/JSON export; no predictions. e2e/analytics.spec.ts."),
 "T41": (IT, "Brisbane electronic profile listed but unavailable, with reason; Queensland simulation offered. e2e/venue.spec.ts."),
 "T42": (IT, "Followed; unchanged."),
 "T43": (IL, "Explained in the Game Rules dialog. Only one virtual terminal exists; shared-tumbler multi-terminal play is not simulated."),
 "T44": (IT, "Overflow checks and real screenshots at 1920x1080, 1440x900, 1280x800, 768x1024, 390x844 (e2e/responsive.spec.ts; delivery/screenshots/). One overflow defect (long stat values) found and fixed."),
 "T45": (IT, "No credentials, network calls or real-money features in src; strict CSP on the production build; npm audit 0 findings; no eval/innerHTML; imports validated. e2e/pages.spec.ts (no external requests)."),
 "T46": (IT, "START_SICBO.bat (install, build, serve, open browser)."),
}
NOTES_DEFAULT = "Planned"

def write(path=None):
    path = path or os.path.join(ROOT, "RESEARCH_TRACEABILITY_MATRIX.csv")
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f); w.writerow(HEADER)
        for r in ROWS:
            st, nt = STATUS.get(r[0], ("Planned", ""))
            w.writerow(list(r) + [st, nt])
    return path

if __name__ == "__main__":
    print(write(), len(ROWS), "rows")
