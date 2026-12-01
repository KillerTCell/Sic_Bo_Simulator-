#!/usr/bin/env python3
"""
Builds research/report/report_content.json — the single content source for BOTH the PDF and the Word report.
Numbers are read from research/verification/*.json and the evidence register so documents cannot drift apart.

Inline markup supported in text: **bold**, `code`, [label](url).
"""
import json, os, sys, collections
HERE = os.path.dirname(__file__)
sys.path.insert(0, HERE)
from data_model import EVIDENCE, GAMES, REFERENCE_CONFIGS, VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED, build_rules_json

ROOT = os.path.join(HERE, "..")
VER = json.load(open(os.path.join(ROOT, "verification", "math_verification.json"), encoding="utf-8"))
SIM = VER["simulator_crosscheck"]
EV = {e["id"]: e for e in EVIDENCE}

def pct(x, d=2): return f"{x * 100:.{d}f}%"
def eid(*ids): return ", ".join(ids)

B = []   # blocks
def h1(t): B.append({"t": "h1", "text": t})
def h2(t): B.append({"t": "h2", "text": t})
def h3(t): B.append({"t": "h3", "text": t})
def p(t): B.append({"t": "p", "text": t})
def bullets(items): B.append({"t": "bullets", "items": items})
def numbered(items): B.append({"t": "numbered", "items": items})
def table(header, rows, widths=None, caption=None, font=8.5): B.append({"t": "table", "header": header, "rows": rows, "widths": widths, "caption": caption, "font": font})
def figure(path, caption, w=6.3): B.append({"t": "figure", "path": path, "caption": caption, "width_in": w})
def callout(kind, text): B.append({"t": "callout", "kind": kind, "text": text})
def kv(title, rows): B.append({"t": "kv", "title": title, "rows": rows})
def pagebreak(): B.append({"t": "pagebreak"})

SECTIONS = []
def section(n, title):
    SECTIONS.append(f"{n}. {title}")
    h1(f"{n}. {title}")

# =====================================================================================================
cnt = collections.Counter(e["classification"] for e in EVIDENCE)
sch8a = {r["bet"]: r for r in VER["profiles"]["electronic_clause_190_12"]}
tbl = {r["bet"]: r for r in VER["profiles"]["venue_table_guide_180_11"]}
claim = VER["checks"]["venue_house_margin_statement"]
S = VER["strategies"]
five_tbl, six_tbl = S["venue_table_guide_180_11"]["five_specific_triples_A$1"], S["venue_table_guide_180_11"]["six_specific_triples_A$1"]
mix_key = [k for k in S["venue_table_guide_180_11"] if k.startswith("six_mixed")][0]
mix_tbl = S["venue_table_guide_180_11"][mix_key]
any_tbl = S["venue_table_guide_180_11"]["any_triple_A$1"]
five_e, six_e = S["electronic_clause_190_12"]["five_specific_triples_A$1"], S["electronic_clause_190_12"]["six_specific_triples_A$1"]

# ----------------------------------------------------------------------------------- 2 Executive summary
section(2, "Executive summary")
p("This report documents an evidence-based investigation of the Sic Bo games offered by **The Star Gold Coast** and **The Star Brisbane**, performed on **30 November 2026** using public sources only. Its purpose is to make a virtual-money simulator behave as closely as the evidence allows to the real games. No real-money gambling is involved, and no restricted system, credential or private network was accessed.")
h3("Headline findings")
numbered([
    f"**Both venues publish the same Sic Bo pay table for the dealer table.** Each venue's own how-to-play guide (PDFs dated 2025-06, page 2, 'Sic-bo with an automatic tumbler') prints: specific triple 180:1, any triple 31:1, specific double 11:1, totals 62/31/18/12/8/7/6 (symmetric), two-dice combination 6:1, single number 1/2/12:1, Small and Big 1:1. Neither lists Odd/Even or four-number bets. **VERIFIED** (evidence {eid('E031', 'E032', 'E036')}). An earlier phase of this project missed both documents' second pages; this corrects it.",
    f"**The venues' own statement of house margin checks out exactly.** The guides say margins range from 2.8% (Big, Small, two-dice combinations) to 16.2% (specific triple). Exact enumeration gives {pct(claim['computed_edge_big'])} and {pct(claim['computed_edge_triple'])}. The statement also implies a triple **counts** as a win on its double (otherwise a double's edge, {pct(claim['double_edge_if_triple_excluded'])}, would exceed the printed maximum). **VERIFIED / CORROBORATED** ({eid('E033', 'E062')}).",
    f"**Electronic Sic Bo's pay table is contested inside Queensland's own rule.** Schedule 8(a) clause 6 says doubles pay 12:1 and triples 190:1, while the clause's Diagram 8(a) and the venue guide print 11:1 and 180:1. New evidence favours 190:1 / 12:1 for Aruze-type electronic games: The Star's own NSW-approved rules for the Aruze Sic Bo Electronic Table Game (2016) and Crown Melbourne's Lucky Sic Bo rules (2025) both use 190/12. For the Gold Coast's Lucky Sic Bo this is **PROVISIONAL**, not verified ({eid('E006', 'E007', 'E052', 'E053', 'E060', 'E061')}).",
    f"**Lucky Sic Bo is an Aruze Gaming product line, but no document names Aruze at The Star.** Trade press (2017) attributes 'Lucky Sic Bo' and its live shooter button to Aruze; Crown Perth's rules define it as a product of Aruze Gaming Australia Pty Ltd. The Gold Coast page confirms an exclusive shooter-format electronic game. The supplier link is **PROVISIONAL**; hardware model, software version and installation date are **UNKNOWN** ({eid('E037', 'E050', 'E051', 'E054', 'E056')}).",
    f"**No legitimate live or historical results feed exists for either venue.** No official API, licensed provider, manufacturer feed, public dataset or authorised research programme was found; third-party 'live result' sites cover unrelated online live-dealer games. Mode A (live results) should stay disabled; simulation and user-supplied replay remain the honest options ({eid('E080', 'E083', 'E084')}).",
    f"**Round timing is mostly unknown.** Verified: a countdown must be shown, bets lock at 'no more bets', and the shooter has 10 seconds before auto-roll. Unknown: the betting-window length, tumble time, announcement and settlement delays, and round duration ({eid('E008', 'E012', 'E070', 'E073')}).",
    f"**The mathematics is independently verified.** A separate Python implementation enumerates all 216 outcomes with exact fractions; the application's 1,000,000-session Monte Carlo agrees with exact dynamic-programming results on {len(SIM['comparisons'])} comparisons (largest |z| = {SIM['max_abs_z']:.2f}).",
    "**The existing application has 18 audit findings**, none of which affects settlement arithmetic. The most important are the default electronic profile (180/11 vs the more probable 190/12), an outdated Brisbane profile and documentation, an overstated 'venue verified' label on the table profile, and missing Schedule 16 terminal display elements.",
])
figure("figures/fig5_evidence_summary.png", "Figure 1. Classification of the 67 register entries by topic. Unknown items concentrate in timing, equipment identity and live data.", 6.0)
h3("What can and cannot be replicated")
table(["Aspect", "Status", "Basis"], [
    ["Dealer-table betting rules and pay table (both venues)", "Fully verified and implementable", "Venue guides + Sch 8 + exact maths"],
    ["Electronic / Lucky Sic Bo pay table", "Requires further evidence", "Sch 8(a) clause vs diagram conflict; 190/12 more probable"],
    ["Interface element inventory", "Partially verified", "Regulator diagram (Qld) and NSW Aruze diagram; behaviours unknown"],
    ["Round timing", "Requires further evidence", "Only 10 s shooter window verified"],
    ["Actual live / historical Star results", "Currently unavailable", "No authorised feed or dataset"],
    ["Probability, bankroll and strategy simulation", "Fully verified and implementable", "Exact enumeration; Monte Carlo validated"],
], [0.38, 0.24, 0.38], "Table 1. Replication feasibility summary (full matrix in Section 19).")

# ----------------------------------------------------------------------------------- 3 Methodology
section(3, "Research methodology")
p("The investigation followed the brief's standards: multiple independent sources, a recorded evidence trail, and five classification labels. Searching alone was never treated as sufficient: primary documents were retrieved and read, PDFs were rendered and inspected visually where text extraction was unreliable, and every number used in this report was recomputed.")
h3("Steps performed")
numbered([
    "Retrieved the Queensland Casino Gaming Rule (effective 24 Dec 2025) from the official dataset, extracted Schedules 8, 8(a) and 16 and compared the payout table with the rendered page and Diagram 8(a).",
    "Rendered the Gold Coast and Brisbane websites in a real browser (the pages are JavaScript-rendered) and followed links to venue documents, including the Sic Bo how-to-play PDFs on both sites.",
    "Retrieved OLGR's equipment standards (random number generators v1.4.1, fully automated table games v1.1, casino dice v1.5) and the OLGR casino-equipment page.",
    "Searched for the equipment supplier and found Aruze's 'Lucky Sic Bo' (trade press), Crown Perth's product definitions, The Star's NSW rules for the Aruze Sic Bo Electronic Table Game, and Crown Melbourne's Lucky Sic Bo rules; each retrieved and read.",
    "Searched for any API, feed, dataset, video, manual or brochure; tested public URLs and robots.txt; read the robots and terms pages.",
    "Verified the mathematics independently in Python (exact fractions) and cross-checked the application's seeded Monte Carlo against exact dynamic-programming results.",
    "Audited the existing application's source (read-only) against the verified facts.",
    "Ran a quality-control pass over sources, numbers, cross-document consistency and file integrity (Section 15 of the brief; results in Appendix D).",
])
table(["Label", "Meaning", "Count in register"], [
    ["VERIFIED", "Supported by authoritative evidence", str(cnt[VERIFIED])],
    ["CORROBORATED", "Supported by multiple credible sources", str(cnt[CORROBORATED])],
    ["PROVISIONAL", "Plausible but not independently confirmed", str(cnt[PROVISIONAL])],
    ["UNKNOWN", "Insufficient evidence (including 'searched and found nothing')", str(cnt[UNKNOWN])],
    ["CONTRADICTED", "Conflicting evidence exists", str(cnt[CONTRADICTED])],
], [0.2, 0.55, 0.25], "Table 2. Classification scheme and register totals.")
h3("Comparators are not Star Queensland evidence")
p("Documents about The Star Sydney (NSW), Crown Melbourne and Crown Perth are used only to learn how the same product family is configured elsewhere. They are labelled **comparator** throughout, kept in a separate section of the rules file, and never used to upgrade a Queensland fact to VERIFIED. A Queensland-approved rule is likewise treated as what is legally permitted, not as proof of what a given terminal currently pays.")
callout("note", "Corrections to earlier work: (1) both venues' Sic Bo guides have a second page containing the pay table, which an earlier summary overlooked; (2) The Star Brisbane does publish a Sic Bo guide, so the earlier statement that Brisbane showed no Sic Bo evidence was wrong. Both are fixed in the evidence register and flagged as audit findings.")

# ----------------------------------------------------------------------------------- 4 Gold Coast
section(4, "The Star Gold Coast findings")
table(["Finding", "Class", "Evidence", "Detail"], [
    ["Sic Bo listed among dice games", VERIFIED, "E030", "Gold Coast table-games > Dice Games lists Craps and Sic Bo."],
    ["Sic Bo guide with pay table", VERIFIED, "E031", "Page 2 of the 2025-06 guide: 'Sic-bo with an automatic tumbler'; dealer covers and tumbles; layout lights flash; 'no more bets' before the cover is lifted; winning bets illuminated."],
    ["Pay table (table game)", VERIFIED, "E031, E033", "180/31/11, totals 62-31-18-12-8-7-6, combination 6, single number 1/2/12, Small/Big 1:1. House margin statement verified by arithmetic."],
    ["No Odd/Even or four-number bet", VERIFIED, "E036", "Not listed in the guide's bet table."],
    ["Electronic terminal play exists", VERIFIED, "E035", "'Sic Bo is able to be played on an Electronic Terminal'; the terminal's help menu has instructions. No terminal pay table printed."],
    ["Lucky Sic Bo", VERIFIED, "E037", "Exclusive to The Star Gold Coast; players take turns hitting the shooter button; opposite Atrium Bar on the Main Gaming Floor."],
    ["Lucky Sic Bo pay table, limits, bonuses", UNKNOWN, "E039, E058", "Not published anywhere found."],
    ["Physical vs virtual dice for Lucky Sic Bo", PROVISIONAL, "E038", "Page wording ambiguous; the Aruze design uses a physical sealed tumbler with sensors."],
    ["Betting limits", UNKNOWN, "E034, E071", "Guide refers to table signage. Aggregator sites quote AUD 5–1,000 for sic bo tables but are undated and unverified."],
    ["Equipment model / software / install date", UNKNOWN, "E056", "No public source."],
], [0.24, 0.17, 0.11, 0.48], "Table 3. Gold Coast findings.")
p("**Interpretation.** Two distinct Sic Bo experiences are documented: the dealer table (pay table verified) and electronic play, including the exclusive Lucky Sic Bo shooter game (existence verified; pay table inferred, see Section 9). The Casino Gaming Rule link on the venue site points to the official Queensland dataset, so there is no venue-hosted copy that could be out of date (E042).")

# ----------------------------------------------------------------------------------- 5 Brisbane
section(5, "The Star Brisbane findings")
p("Brisbane was investigated independently and not assumed to mirror the Gold Coast.")
table(["Finding", "Class", "Evidence", "Detail"], [
    ["Sic Bo guide with pay table", VERIFIED, "E032", "'TSB - Sic Bo.pdf' (2025-06) on the Brisbane how-to-play page; text identical to the Gold Coast guide apart from branding and guest-support contacts."],
    ["Pay table (table game)", VERIFIED, "E032, E033", "Identical to Gold Coast: 180/31/11, totals 62…6, combination 6, single number 1/2/12, Small/Big 1:1."],
    ["No Odd/Even or four-number bet", VERIFIED, "E036", "Not listed in the guide."],
    ["Electronic terminal play", VERIFIED, "E035", "Same one-sentence statement and help-menu note as the Gold Coast guide."],
    ["Lucky Sic Bo at Brisbane", UNKNOWN, "E040", "No mention on the casino, new-games, guides-and-rules or guides pages."],
    ["Manufacturer / model / version", UNKNOWN, "E055", "No public source."],
    ["Brisbane 'New Games' page", VERIFIED, "E041", "Lists LNW slot titles only; not evidence about table products."],
    ["Opening", "context", "—", "The Star Brisbane's main gaming floor opened on 29 Aug 2024 (secondary reports); the venue is at Queen's Wharf."],
], [0.24, 0.17, 0.11, 0.48], "Table 4. Brisbane findings.")
callout("finding", "Do not assume the venues use identical machines. The two guides are textually identical because they come from one operator template; this verifies the dealer-table pay table at each venue but says nothing about equipment suppliers, software versions or terminal configuration at either.")

# ----------------------------------------------------------------------------------- 6 Equipment
section(6, "Game manufacturer and equipment identification")
table(["Question", "Gold Coast", "Brisbane", "Evidence"], [
    ["Commercial product name", "'Lucky Sic Bo' (VERIFIED, E037); table game 'Sic Bo'", "'Sic Bo' table guide; electronic product name UNKNOWN", "E037, E032"],
    ["Manufacturer of Lucky Sic Bo", "Aruze Gaming — PROVISIONAL (E054)", "UNKNOWN", "E050–E054"],
    ["Equipment supplier / distributor", "UNKNOWN (Aruze Gaming Australia Pty Ltd is the Australian entity named by Crown Perth)", "UNKNOWN", "E051"],
    ["Hardware model / software version", "UNKNOWN", "UNKNOWN", "E056, E055"],
    ["Installation date", "UNKNOWN (page undated)", "UNKNOWN", "E056"],
    ["Gaming platform / terminal type", "Player terminals with a shooter button; table-game layout", "UNKNOWN", "E037"],
    ["Physical or virtual dice", "PROVISIONAL: physical dice in a sealed automated tumbler read by sensors (E038, E052, E053)", "Dealer table uses an automatic tumbler (VERIFIED, E032)", "E018"],
    ["Terminals share one outcome?", "CORROBORATED: one tumbler serves all terminals; nominated shooter (E074)", "UNKNOWN", "E074"],
    ["Random payout multipliers?", "UNKNOWN (E058)", "UNKNOWN", "E057, E058"],
    ["Results generated centrally or independently?", "PROVISIONAL: result physical, read by sensors; displayed on all terminals", "UNKNOWN", "E075"],
    ["Operational status", "Page live on 2026-11-30", "Guide live on 2026-11-30", "E037, E032"],
], [0.22, 0.34, 0.26, 0.18], "Table 5. Equipment identification matrix (UNKNOWN = no public evidence).")
h3("Why Aruze is a candidate, and why it is not confirmed")
bullets([
    "**Trade press:** Inside Asian Gaming (28 Aug 2017) describes Dragon Sic Bo as 'the next step up from Aruze's Lucky Sic Bo – keeping the live shooter button that set Lucky Sic Bo apart' (E050).",
    "**Regulator documents elsewhere:** Crown Perth's FATG rules define 'Lucky Sic Bo' as the named product developed by Aruze Gaming Australia Pty Ltd, alongside a separate 'Fusion Sic Bo' from SG Gaming ANZ Pty Ltd (E051). Crown Melbourne's rules define Lucky Sic Bo with a shooter button and dice recognition system (E053).",
    "**Same operator group:** The Star Pty Limited in NSW has approved rules for the 'Aruze Sic Bo Electronic Table Game' (2016) (E052).",
    "**Against confirmation:** no Queensland document, OLGR register or venue page names Aruze or any other manufacturer for either Queensland venue; Light & Wonder, Interblock, LT Game and Novomatic were investigated only as the brief required and no evidence ties them to either venue. Crown Perth's list shows at least two different suppliers' Sic Bo products exist in Australia, so the Gold Coast product could differ.",
])
p("**To upgrade the identification:** an OLGR approval record or notice for the product, a supplier manual, or a photograph of the terminal's manufacturer plate. OLGR states equipment is submitted to its Technical Unit; no public register of approved electronic table games was found (E019).")

# ----------------------------------------------------------------------------------- 7 Regulatory
section(7, "Queensland regulatory framework")
table(["Instrument", "Current version", "What it establishes", "Evidence"], [
    ["Casino Gaming Rule (OLGR dataset)", "Made 23 Dec 2025; effective 24 Dec 2025", "Schedule 8 Sic-bo (table); Schedule 8(a) Electronic Sic Bo; Schedule 16 Electronic Table Games; Schedule 17 additional wagers", "E001–E015"],
    ["Random number generators minimum technical requirements", "v1.4.1", "Independence, uniformity, unpredictability; nine statistical tests at 95% chi-squared; ≥100,000 results; dice are 'Mechanical RNGs'; results must not be generated until bets are closed", "E016"],
    ["Minimum technical requirements for fully automated table games", "v1.1 (incept 18 Feb 2025)", "FATG appearance and rules must comply with the Casino Gaming Rule; central monitoring; non-electronic RNGs require prior OLGR consultation", "E017"],
    ["Casino dice minimum technical requirements", "v1.5 (24 Jun 2024)", "Sic Bo dice: rounded corners, 15.70–16.10 mm or 24.00–24.13 mm, transparent cellulose, ±0.01524 mm, sets of three", "E018"],
    ["OLGR casino equipment page", "Updated 10 Sep 2025", "Lists 11 requirement documents; equipment submitted to the Technical Unit; no public approvals register", "E019"],
], [0.24, 0.17, 0.49, 0.10], "Table 6. Queensland instruments reviewed (current versions only).")
h3("Can casinos choose between approved payout configurations?")
p("The rule contains **two** operative pay tables that differ for electronic play (Schedule 8 s12 for the table; Schedule 8(a) s6 overriding doubles and triples for electronic terminals), plus a diagram that disagrees with the override. Schedule 16 s8 lets the operator set minimum and maximum wagers per terminal. Nothing in the public text lets an operator pick between alternative pay tables for the same game, but the existence of the conflict means the approved configuration of each terminal can only be confirmed with OLGR (E006, E007, E013).")
h3("Legally permitted versus actually used")
table(["Item", "Legally permitted (Queensland rule)", "Evidence for what the Star venues use"], [
    ["Odd / Even bets", "Permitted on the table (Sch 8 s5); not offered electronically (Sch 8(a) s4)", "Not listed in either venue's guide (VERIFIED absent from the guides)"],
    ["Four-number combination", "Permitted on the table; not offered electronically", "Not listed in either guide"],
    ["Specific triple", "180:1 (table); 190:1 (electronic clause); diagram shows 180:1", "180:1 in both guides (table); electronic unknown, 190:1 PROVISIONAL"],
    ["Specific double", "11:1 (table); 12:1 (electronic clause); diagram 11:1", "11:1 in both guides (table); electronic unknown"],
    ["Jackpot wager", "Optional on electronic; RNG-decided (Sch 8(a) s8)", "No prize amounts, odds or availability published for the Star"],
    ["Wagering period", "Countdown required; length not stated", "UNKNOWN"],
], [0.22, 0.40, 0.38], "Table 7. Permitted versus evidenced.")
h3("Randomness requirements that apply")
p("Queensland's RNG standard treats dice as a **mechanical RNG**: it must have no taint, bias or pattern, be monitored for wear, and may be required to be run on an auto-play rig to record results (E016). For any software-generated result, results must be independent, uniform and unpredictable, pass tests including equi-distribution, gap, poker, coupon-collector, permutation, run, spectral, serial-correlation and sub-sequence tests at a 95% chi-squared interval on at least 100,000 results, and must not be generated until all bets are made (clause 4.11). The simulator draws its dice only after bets are locked, in line with 4.11.")

# ----------------------------------------------------------------------------------- 8 Betting mechanics
section(8, "Verified betting mechanics")
table(["Position", "Wins when", "Loses when / exceptions", "Class", "Evidence"], [
    ["Small", "Total 4–10", "Any triple (even 2-2-2 = 6, 3-3-3 = 9); total ≥ 11", VERIFIED, "E004, E031"],
    ["Big", "Total 11–17", "Any triple (even 4-4-4 = 12, 5-5-5 = 15); total ≤ 10", VERIFIED, "E004, E031"],
    ["Specific triple (1–6)", "All three dice show that number", "Anything else", VERIFIED, "E003, E031"],
    ["Any triple", "Any of the six triples", "Anything else", VERIFIED, "E031"],
    ["Specific double (1–6)", "At least two dice show the number; a triple of that number also wins, paid once", "Fewer than two dice show it", CORROBORATED, "E033, E062"],
    ["Dice total 4–17", "Sum equals the total — triples included (2-2-2→6, 3-3-3→9, 4-4-4→12, 5-5-5→15)", "Any other sum", VERIFIED, "E004"],
    ["Two-dice combination (15)", "Both numbers appear among the three dice; pays once", "Either number absent", VERIFIED, "E005, E031"],
    ["Single number (6)", "Number appears on 1 / 2 / 3 dice → pays 1 / 2 / 12 to 1", "Number absent", VERIFIED, "E031"],
    ["Odd / Even", "Total odd / even, not a triple — on the Queensland table schedule only", "Triple", "UNKNOWN at venues", "E003, E036"],
    ["Four-number combination", "Three distinct dice all within one of {1234, 2345, 2356, 3456}; 7:1 — Queensland table schedule only", "—", "UNKNOWN at venues", "E005, E036"],
], [0.16, 0.30, 0.24, 0.17, 0.13], "Table 8. Exact winning and losing conditions.")
h3("Rules common to all positions")
bullets([
    "**Odds are net-profit odds.** 'Pays 180 to 1' returns the stake plus 180 times the stake (A$181 on A$1). Five A$1 specific-triple bets with one winner net A$180 − A$4 = **A$176**; six bets net **A$175** (checked exactly).",
    "**Positions are independent wagers**; several can win on one roll and all are paid.",
    "**No wager may be placed, changed or withdrawn after 'no more bets'** (Sch 8 s8; Sch 16 s3(3), s5(2)).",
    "**Void / no spin:** if a die is not flat or the tumbler malfunctions, the round is void and wagers are returned (corroborated across Queensland, NSW and Crown documents; Queensland text omits the refund wording) (E010, E052, E053, E063).",
    "**Minimum and maximum wagers** are set per table or terminal by the operator and shown on signage or the terminal; **not published** (E013, E034, E071).",
])
kv("Questions the brief asked that remain UNKNOWN", [
    ["Maximum total round wager", "UNKNOWN (E071)"], ["Bonus eligibility / special payout restrictions", "UNKNOWN; jackpot wager exists in the rule (E009) but terms unpublished"],
    ["Lucky Sic Bo bonuses and dynamic multipliers", "UNKNOWN (E058)"], ["Chip denominations at Star terminals", "UNKNOWN (E093)"],
])

# ----------------------------------------------------------------------------------- 9 Payout tables
section(9, "Complete payout tables")
p("Net odds (N to 1). Columns separate what is verified for each venue's **dealer table** from the contested **electronic** configuration. 'Electronic (probable)' uses Schedule 8(a) clause 6.")
table(["Bet", "Gold Coast table", "Brisbane table", "Sch 8 s12 (statute)", "Sch 8(a) clause 6", "Diagram 8(a)", "Star Sydney Aruze ETG (comparator)", "Crown Melb. Lucky Sic Bo (comparator)"], [
    ["Small / Big", "1", "1", "1", "1", "1", "1", "1"],
    ["Specific triple", "180", "180", "180", "**190**", "180", "**190**", "**190**"],
    ["Specific double", "11", "11", "11", "**12**", "11", "**12**", "**12**"],
    ["Any triple", "31", "31", "31", "31", "31", "31", "31"],
    ["Total 4 / 17", "62", "62", "62", "62", "62", "62", "62"],
    ["Total 5 / 16", "31", "31", "31", "31", "31", "31", "31"],
    ["Total 6 / 15", "18", "18", "18", "18", "18", "18", "18"],
    ["Total 7 / 14", "12", "12", "12", "12", "12", "12", "12"],
    ["Total 8 / 13", "8", "8", "8", "8", "8", "8", "8"],
    ["Total 9 / 12", "7", "7", "7", "7", "7", "7", "7"],
    ["Total 10 / 11", "6", "6", "6", "6", "6", "6", "6"],
    ["Two-dice combination", "6", "6", "6", "6", "6", "6", "6"],
    ["Single number 1 / 2 / 3 dice", "1 / 2 / 12", "1 / 2 / 12", "1 / 2 / 12", "1 / 2 / 12", "1 / 2 / 12", "1 / 2 / 12", "1 / 2 / 12"],
    ["Odd / Even", "not listed", "not listed", "1 / 1", "not offered", "not shown", "not listed", "not listed"],
    ["Four-number", "not listed", "not listed", "7", "not offered", "not shown", "not listed", "not listed"],
], [0.16, 0.10, 0.10, 0.11, 0.11, 0.10, 0.16, 0.16], "Table 9. Pay tables by source (bold = differs from the table guides).", font=7.5)
p("The pay tables differ **only** in specific triples and specific doubles. Everything else is identical across all seven sources (evidence E005, E006, E007, E031, E032, E052, E053).")
h3("Resolving the conflict")
bullets([
    "**What favours 190:1 / 12:1 for electronic play:** it is the operative clause of Queensland's own Schedule 8(a) (E006); it is the pay table in the Star's NSW-approved Aruze rules (E052) and Crown Melbourne's 2025 Lucky Sic Bo rules (E053). Three independent regulator-approved documents agree (E060).",
    "**What favours 180:1 / 11:1:** Diagram 8(a) in the same schedule (a layout 'substantially as shown') and the venue guides, which describe the dealer table, not terminals (E007, E031).",
    "**Most probable reading (PROVISIONAL):** terminals follow the clause (190/12) and the diagram is a legacy illustration. This is an inference; it is not verified for either Queensland venue (E061).",
    "**What would resolve it:** the on-terminal help screen or paytable photographed at the venue; the OLGR approval record for the product; or written confirmation from The Star or OLGR.",
])
figure("figures/fig3_house_edge.png", "Figure 2. House edge by bet under the two candidate pay tables. Only specific triples (16.2% vs 11.6%) and specific doubles (11.1% vs 3.7%) differ.", 6.2)

# ----------------------------------------------------------------------------------- 10 Probability
section(10, "Probability calculations")
p("All 216 ordered outcomes of three dice were enumerated with exact fractions in Python (independent of the application code). Totals 3…18 occur in 1, 3, 6, 10, 15, 21, 25, 27, 27, 25, 21, 15, 10, 6, 3, 1 ways. **EV/RTP/edge below are per unit staked and exact.**")
def row(name, b, tb):
    r = tb[b]; fo = f"{r['fair_odds']:.2f}:1" if r["fair_odds"] is not None else "–"
    return [name, f"{r['win_outcomes']}/216", pct(float(eval(r['p_win'].replace('/', '/')) if '/' in r['p_win'] else r['p_win']), 3), f"{r['odds']}:1" if r['odds'] != '1/2/12' else '1/2/12:1', fo, pct(r['rtp']), pct(r['house_edge'])]
rows = [row("Small / Big", "small", tbl), row("Any triple", "any_triple", tbl), row("Specific triple @180", "triple_1", tbl), row("Specific triple @190", "triple_1", sch8a),
        row("Specific double @11", "double_1", tbl), row("Specific double @12", "double_1", sch8a)]
for t in (4, 5, 6, 7, 8, 9, 10): rows.append(row(f"Total {t} / {21 - t}", f"total_{t}", tbl))
rows += [row("Two-dice combination", "pair_12", tbl), row("Single number (1/2/12)", "single_1", tbl)]
table(["Bet", "Winning outcomes", "P(win)", "Pays", "Fair odds", "RTP", "House edge"], rows, [0.24, 0.14, 0.12, 0.12, 0.12, 0.12, 0.14], "Table 10. Exact probability, RTP and house edge (A$100 wagered loses on average: edge × 100).")
h3("Cross-check of the venues' printed claim")
table(["Check", "Computed", "Printed in guides"], [
    ["Big / Small house edge", pct(claim["computed_edge_big"]), "2.8%"], ["Two-dice combination edge", pct(claim["computed_edge_pair"]), "2.8%"],
    ["Specific triple @180 edge", pct(claim["computed_edge_triple"]), "16.2%"],
    ["Specific double edge, triple counts", pct(claim["double_edge_if_triple_counts"]), "(within range)"],
    ["Specific double edge, triple excluded", pct(claim["double_edge_if_triple_excluded"]), "would exceed the 16.2% maximum"],
], [0.45, 0.2, 0.35], "Table 11. The venue statement is arithmetically correct and implies a triple counts as a double.")
h3("Useful closed forms")
cf = VER["checks"]["any_triple_closed_forms"]["p_at_least_one_triple"]
table(["Rounds n", "10", "36", "50", "100", "200", "500"], [["P(at least one triple) = 1 − (35/36)^n"] + [pct(cf[k], 1) for k in ("10", "36", "50", "100", "200", "500")]], [0.3] + [0.1167] * 6, "Table 12. At least one triple within n rounds (independent rounds).")
p("The chance of seeing a particular result is the same on every roll whatever happened before: after ten losing Bigs the next roll still has exactly 105/216 chance of a Big. **Frequency tables of past results do not predict the next roll** and nothing in this research supports using them that way.")

# ----------------------------------------------------------------------------------- 11 Live API
section(11, "Live API investigation")
p("This was the most important investigation. The conclusion is negative and is stated plainly: **no legitimate source of live Star Gold Coast or Star Brisbane Sic Bo results was found.**")
table(["Avenue searched", "Method", "Result", "Evidence"], [
    ["Official public casino API", "Venue sites (rendered), robots.txt, developer-portal search", "None. robots.txt is the Drupal default (Crawl-delay 10); no API links on casino, guides, rule or new-games pages", "E080, E081"],
    ["Regulator data (Queensland)", "OLGR dataset list, casino-equipment page, registers search", "Rules and technical standards only; no results data; no public ETG approvals register", "E019"],
    ["Manufacturer data feeds (Aruze and others)", "Vendor sites and trade press", "Marketing pages only; no developer docs or result-distribution protocol", "E085"],
    ["Authorised third-party data providers / licensed services", "Searches for casino table-game result APIs", "Only sports-odds APIs (unrelated)", "E080"],
    ["Public WebSocket / SSE feeds", "Searches; page network inspection of venue pages", "None found", "E080"],
    ["Public mobile apps", "Venue pages mention The Star App (offers, statements)", "No evidence it exposes table results", "E080"],
    ["Live streams that display results", "Searches", "None located", "E094"],
    ["Historical result databases / datasets", "Searches for CSV/JSON datasets", "None for land-based Sic Bo", "E084"],
    ["Authorised research access programmes", "Venue and OLGR pages", "None advertised", "E080"],
], [0.24, 0.26, 0.38, 0.12], "Table 13. Live-feed investigation summary.")
h3("Tests actually performed")
p("Only ordinary public page requests were made (no API probing, no authentication, no credentials). Results recorded 2026-11-30: venue pages **HTTP 200** (Gold Coast table-games, casino-gaming-rule, guides; Brisbane new-games, guides-and-rules, casino-gaming-rule, guides); guessed paths for 'electronic-table-games' pages on both venues **HTTP 404**; guide PDFs **HTTP 200**; `robots.txt` **HTTP 200**. The Inside Asian Gaming article returned HTTP 403 to the automated fetch tool but loaded in a normal browser. None of these is a data endpoint.")
callout("warning", "Do not connect an online live-dealer Sic Bo tracker (for example casino.org Casinoscores 'Super Sic Bo') and label it as The Star. It is a different game from a different operator (E083).")
p("Conclusion for the application: **Mode A (Verified Live Results) must remain disabled.** The safety layer already in the application (bet lock before result, duplicate/stale/wrong-table rejection) should be kept for a future authorised feed.")

# ----------------------------------------------------------------------------------- 12 Alternative sources
section(12, "Alternative result sources")
table(["Source type", "Exists?", "Accuracy / provenance", "Venue identity verifiable?", "Automated collection", "Suitability for virtual replay"], [
    ["Official public result display on the venue sites", "No", "–", "–", "–", "Not applicable"],
    ["Manufacturer demo platforms", "Marketing only", "Demonstration play, not real rounds", "No", "No terms found", "Not suitable"],
    ["Public historical result pages for The Star", "None found", "–", "–", "–", "Not applicable"],
    ["Official video broadcasts of results", "None found", "–", "–", "–", "Not applicable"],
    ["Downloadable / research datasets (land-based)", "None found", "–", "–", "–", "Not applicable"],
    ["Third-party online live-dealer trackers", "Yes (unrelated games)", "Accurate for the studio game; wrong game and operator", "**No — not The Star**", "Site terms must be checked", "**Unsuitable** as Star data; usable only if clearly labelled as a different game"],
    ["User-recorded observations", "User-supplied", "Unverified provenance", "Only by the user's own attestation", "N/A (manual)", "Suitable via Mode C/D with honest labelling"],
], [0.20, 0.11, 0.18, 0.15, 0.13, 0.23], "Table 14. Alternative result sources assessed against the brief's criteria.", font=7.5)
p("**Recommendation.** If no authorised data exists, the strongest evidence-based alternative is (1) the mathematical simulation, which reproduces the game's outcome distribution exactly if the dice are fair, and (2) user-supplied observations replayed retrospectively and labelled as such. Possible legitimate routes to real data, none done by this research: ask The Star's regulatory team or OLGR whether anonymised historical results can be released for research, or log rolls personally at the venue where the venue's terms permit it. Automated scraping of any venue system is not recommended; The Star's terms were only keyword-scanned (E082) and robots.txt does not grant access.")

# ----------------------------------------------------------------------------------- 13 API technical documentation
section(13, "API technical documentation")
p("The brief asks for full technical documentation of every legitimate API discovered. **None was discovered**, so there are no endpoints, request/response schemas, sample responses, error codes, rate limits, latency or licence terms to document, and no integration code is provided. This is deliberate: documenting or sample-coding an interface that does not exist would be fabrication.")
table(["Requested field", "Finding"], [
    ["Provider / official site / documentation URL", "None for Star Queensland results"],
    ["API base URL, endpoints, methods, WebSocket URL", "None publicly documented"],
    ["Authentication, key registration, eligibility, cost", "Not applicable"],
    ["Rate limits, schema, errors, latency, history", "Not applicable"],
    ["Usage restrictions / licensing", "robots.txt: Crawl-delay 10 and standard Drupal disallow rules; Terms of Use keyword-scanned, no explicit automation clause found (provisional). No licence to collect results exists."],
    ["Suitability for the application", "Not suitable — nothing to integrate"],
], [0.35, 0.65], "Table 15. API documentation fields and findings.")
p("For a future authorised interface, the integration should read credentials only from server-side environment variables with these placeholder names, never from front-end code or documents:")
B.append({"t": "code", "text": "SICBO_API_KEY=\nSICBO_API_BASE_URL=\nSICBO_TABLE_ID="})
p("A compliant adapter would need written confirmation of: venue and table identity, provider, authentication and licence, unique round identifiers and sequence numbers, timestamps (betting-open, betting-closed, result), latency and rate limits, and reliability terms. The detailed per-source log is in `Sic_Bo_API_Investigation.md`.")

# ----------------------------------------------------------------------------------- 14 Interface
section(14, "Interface reference materials")
p("Reference material is limited to regulatory diagrams. No official photographs, manufacturer videos, brochures or user manuals for the Star terminals were found (E094). The wireframe below is an **original drawing** that records which elements are evidenced; it does not copy any casino or vendor artwork.")
figure("figures/fig2_interface.png", "Figure 3. Annotated functional layout (original drawing). V = in Queensland Diagram 8(a); N = in the NSW Aruze Diagram A only; I = inferred; U = not published.", 6.4)
table(["Interface item", "Status", "Evidence", "Notes"], [
    ["Betting board arrangement: Small | doubles | triples | any triple | doubles | Big; totals 4–17; 15 two-dice combinations; six single numbers", VERIFIED, "E090", "Qld Diagram 8(a); payouts printed on the spots"],
    ["Payout display on each position", VERIFIED, "E090, E091", "e.g. '1 wins 62'; singles '1 to 1 on one die … 12 to 1 on three die'"],
    ["Win meter, bet meter, credit meter, denomination indicator, time limit", VERIFIED, "E090, E091", "Time limit corresponds to the required countdown (E012)"],
    ["Results (history) table", VERIFIED, "E090, E091", "Format not specified"],
    ["Live view of the dice tumbler", CORROBORATED, "E090, E091", "Diagram 8(a) 'live feed of field area'; NSW diagram 'LIVE window'"],
    ["Chips, repeat bet, double bet, cancel, game rules, language", VERIFIED, "E090, E091", "Chip values UNKNOWN (E093)"],
    ["Jackpot bet button, jackpot bet cancel, round-bonus window", CORROBORATED, "E090, E091, E059", "Parameters unknown; presence at Star Queensland unconfirmed"],
    ["Winning positions illuminated; losing wagers cleared; winnings added to credits", VERIFIED, "E014, E092", "Sch 16 s7"],
    ["Wagers changeable until 'no more bets'", VERIFIED, "E012", "Sch 16 s5(2)"],
    ["Message board (e.g. 'bet placed')", CORROBORATED, "E091", "NSW Diagram A"],
    ["Settlement animations, round transitions, error/cancel presentation, Lucky Sic Bo bonus presentation", UNKNOWN, "E094", "No public reference"],
    ["Repeat-bet and undo behaviour details", UNKNOWN, "E094", "Only buttons are evidenced"],
], [0.38, 0.17, 0.14, 0.31], "Table 16. Interface features and their evidence status.", font=7.8)

# ----------------------------------------------------------------------------------- 15 Lifecycle
section(15, "Game lifecycle diagrams")
figure("figures/fig1_lifecycle.png", "Figure 4. Round lifecycle for the shooter-format electronic game. Colour shows evidence status of each step.", 6.4)
table(["Timing item", "Value", "Class", "Evidence"], [
    ["Countdown displayed during wagering", "Required", VERIFIED, "E012"],
    ["Wagering-period length", "Not published (Crown Melbourne default 30 s, comparator)", UNKNOWN, "E070, E072"],
    ["Betting cutoff", "At 'no more bets': no place/change/withdraw", VERIFIED, "E012"],
    ["Shooter selection", "Clockwise among terminals with a wager, or highest wager (NSW)", VERIFIED, "E008, E052"],
    ["Shooter button window", "10 seconds, then automatic roll", VERIFIED, "E008, E052"],
    ["Dice tumble duration; result announcement; payout settlement; delay to next round; average round length", "Not published", UNKNOWN, "E073"],
    ["Terminal synchronisation", "One tumbler/outcome shared by terminals; each terminal's wagers locked at its own 'no more bets' display", CORROBORATED, "E074"],
    ["Invalid roll", "Round void; wagers returned; dice re-tumbled", CORROBORATED, "E010, E052, E053"],
    ["Technical interruption", "Operator recalculates on actual outcome or voids wagers it cannot confirm; pre-expiry wagers voided (Crown)", VERIFIED, "E015, E052, E053"],
    ["Bonus multiplier timing (before/after betting closes)", "Not applicable / unknown: no evidence of multipliers at the Star", UNKNOWN, "E058"],
], [0.29, 0.37, 0.17, 0.17], "Table 17. Timing values and verification.")
p("**Implication:** the lifecycle is implementable as a state machine with configurable, clearly flagged timings. Any numeric duration other than the 10-second shooter window would be an assumption, not a verified value.")

# ----------------------------------------------------------------------------------- 16 Simulation methodology
section(16, "Mathematical simulation methodology")
p("Without a live feed, a simulator can reproduce the **outcome distribution and settlement** of the game exactly if the physical dice are fair and independent. It cannot reproduce timing, interface behaviour or any dynamic mechanic whose parameters are unpublished.")
table(["Aspect", "Replicable mathematically?", "Notes"], [
    ["Independent dice, uniform over 216 outcomes", "Yes", "Rejection-sampled CSPRNG for play; seeded xoshiro128** for reproducible research"],
    ["Physical dice vs software outcomes", "Partly", "Physical dice may have wear or bias; OLGR requires bias monitoring (E016, E018). Fairness is an assumption."],
    ["Statistical independence of rounds", "Yes (assumed by design)", "Tested with serial-correlation and independence tests; cross-stream independence only partly tested"],
    ["Payout distribution, EV, variance, RTP", "Yes", "Exact (Section 10)"],
    ["Bankroll simulation", "Yes", "Integer-cent accounting; Monte Carlo validated against exact DP"],
    ["Dynamic multipliers / jackpot", "No", "Distributions unpublished (E058); would require manufacturer or casino data"],
    ["Real timing and UI behaviour", "No", "Section 15"],
], [0.32, 0.20, 0.48], "Table 18. What a simulator can and cannot reproduce.")
h3("Independent verification of the earlier strategy research")
p("An A$100 virtual bankroll, flat A$1-per-position stakes and a session rule matching the simulator's ('a round is played only if the whole stake can be funded') were solved **exactly** by dynamic programming over the per-round distribution. 'Exhausted' means the next stake could not be funded; 'profitable' means ending above A$100. This validates the simulator; it is not a claim that any plan makes money.")
def srow(name, t, n, rounds):
    s = t[f"rounds_{rounds}"]
    return [name, f"A${t['stake_per_round']}", f"A${t['ev_per_round']:.3f}", pct(t["expected_loss_pct_of_stake"], 1), str(rounds), f"A${s['mean_ending']:.2f}", pct(s["p_any_winning_round"], 1), pct(s["p_profitable"], 1), pct(s["p_cannot_fund"], 1)]
rows = []
for nm, t in (("Five specific triples, A$1 each", five_tbl), ("Six specific triples, A$1 each", six_tbl), ("Six mixed positions, A$6", mix_tbl), ("Any Triple, A$1", any_tbl)):
    for r in (20, 100): rows.append(srow(nm if r == 20 else "", t, None, r))
table(["Strategy (180:1 table)", "Stake/round", "EV/round", "Loss % of stake", "Rounds", "Mean ending", "P(≥1 winning round)", "P(profitable)", "P(exhausted)"], rows, [0.22, 0.08, 0.08, 0.09, 0.07, 0.10, 0.13, 0.11, 0.12], "Table 19. Exact results, A$100 start.", font=7.5)
p(f"**Reading the table.** The expected loss per round is the house edge times the stake: five triples lose A${-five_tbl['ev_per_round']:.2f} per A$5 round; six triples A${-six_tbl['ev_per_round']:.2f} per A$6 round. After 100 rounds a five-triple plan has an {pct(five_tbl['rounds_100']['p_cannot_fund'], 1)} chance of having run out of money, yet a {pct(five_tbl['rounds_100']['p_any_winning_round'], 1)} chance of having won at least one round. **Winning at least one round is not the same as finishing in profit:** after 100 rounds only {pct(five_tbl['rounds_100']['p_profitable'], 1)} of five-triple sessions end above A$100.")
figure("figures/fig4_exhaustion.png", "Figure 5. Exact probability of bankroll exhaustion by rounds played (A$100, 180:1 pay table). Steps occur because a single win funds roughly 35 more rounds.", 6.1)
p(f"Under the 190:1 pay table the five-triple plan's expected loss falls to A${-five_e['ev_per_round']:.2f} per round ({pct(five_e['expected_loss_pct_of_stake'], 1)} of stake) and the six-triple plan to A${-six_e['ev_per_round']:.2f}; exhaustion probabilities at 100 rounds change little because the number of wins, not their size, drives exhaustion.")
h3("Simulator validated against the exact results")
n = len(SIM["comparisons"])
p(f"The application's Monte Carlo (seed `research-crosscheck-1`, 1,000,000 sessions, 100 rounds, A$100) was compared with the exact dynamic-programming results on {n} metrics across five strategies and two pay tables. The largest |z| was **{SIM['max_abs_z']:.2f}**; no comparison exceeded 3 standard errors (expected by chance only for a defect-free simulator at this sample size). Full table: `research/verification/math_verification.md` §5.")

# ----------------------------------------------------------------------------------- 17 Audit
section(17, "Existing application audit")
p("The application source at `C:\\dev\\sic_bo_simulator` was inspected **read-only**. No application file was changed by this research. Settlement arithmetic, triple exceptions, single-number tiers, void rounds, integer-cent accounting and 'draw after lock' were all found consistent with the verified evidence. The findings below are differences between the application and the evidence; severity reflects effect on fidelity, not on code quality.")
AUDIT = [
    ("A1", "High", "Default electronic profile pays 180:1 / 11:1",
     "`qld-sch8a-electronic-diagram` (default) pays 180/11 and is labelled partially venue-verified using a table guide.",
     "Operative Schedule 8(a) s6 says 190/12; The Star's NSW Aruze rules and Crown Melbourne Lucky Sic Bo use 190/12; 180/11 is verified for the dealer table only.", "E006, E007, E052, E053, E060, E061",
     "Make 190/12 the default electronic/Lucky Sic Bo profile, marked PROVISIONAL; keep 180/11 as the dealer-table profile; show the conflict when choosing. This reverses an earlier user decision to keep 180/11, taken before the NSW and Crown evidence existed, so it is the owner's call.",
     "src/rules/*.json; src/rules/index.ts (DEFAULT_PROFILE_ID); RulesPage.tsx; docs", "Unit test: default electronic profile triple = 190, double = 12; e2e: board shows 190:1; RTP triple 88.43%."),
    ("A2", "High", "Brisbane profile and documentation say no Sic Bo evidence exists",
     "`star-brisbane-electronic` is 'unavailable'; RESEARCH.md / KNOWN_LIMITATIONS.md say Brisbane pages show no Sic Bo content.",
     "Brisbane publishes a Sic Bo guide with the full pay table; Gold Coast's guide also has a pay-table page 2 that the docs missed.", "E031, E032",
     "Add selectable venue profiles `star-goldcoast-sic-bo-table` and `star-brisbane-sic-bo-table` (VERIFIED, no odd/even/four-number); correct the documents; keep electronic Brisbane as unavailable.",
     "src/rules (new JSON), star-brisbane-electronic.json, RESEARCH.md, KNOWN_LIMITATIONS.md, README.md", "Unit test: both profiles exist, payouts equal guide, odd/even absent; e2e: profile selectable."),
    ("A3", "Medium", "Table profile offers Odd/Even and four-number bets and is labelled partially venue-verified",
     "`qld-sch8-table` includes odd, even and four-number with venueVerification 'partial'.",
     "Neither venue guide lists those bets; they are legally permitted only.", "E003, E036",
     "Relabel as 'statutory only, not offered by either venue per guides'; set venueVerification 'none'.", "src/rules/qld-sch8-table.json; RulesPage.tsx", "Unit test on the label/flag; rules page shows the caveat."),
    ("A4", "Medium", "Triple-wins-double assumption recorded as medium confidence",
     "`doubleRule.tripleCountsAsDouble` evidence is 'medium' with a toggle that models the opposite reading.",
     "NSW rule 3.9.4 states it explicitly and the venue's 2.8–16.2% margin statement is arithmetically inconsistent with the alternative.", "E033, E062",
     "Upgrade to CORROBORATED/high; keep the toggle only as a labelled sensitivity switch.", "src/rules/*.json evidence blocks; GAME_RULES.md", "Doc and evidence-block test; sensitivity tests unchanged."),
    ("A5", "Medium", "Minimum and maximum wagers not displayed during play",
     "Limits appear only in error messages and on the Rules page.", "Schedule 16 s3(2)(a) requires terminals to display minimum and maximum permissible wagers.", "E011, E013",
     "Show the per-position limits on the Play screen (flagged 'configurable default — real limits not published').", "src/ui/PlayPage.tsx; Board.tsx", "e2e: limits text present on Play screen."),
    ("A6", "Medium", "No betting countdown / 'time limit'",
     "Betting stays open until Confirm; no timer.", "Terminals must show a countdown and close at 'no more bets'; Diagram 8(a) has a TIME LIMIT element. Duration unknown.", "E012, E070, E090",
     "Add an optional countdown (default off to avoid urgency; configurable length, flagged unverified) that locks the slip at zero without auto-confirming.", "src/ui/PlayPage.tsx; store settings", "e2e with reduced timers: bets lock at 0; no wager placed automatically."),
    ("A7", "Medium", "RNG test battery covers only part of OLGR's list",
     "Tests: equi-distribution (joint, faces, per-die, sums), triple z-test, a one-lag independence test and lag-1 autocorrelation.", "OLGR names nine tests: equi-distribution, gap, poker, coupon collector, permutation, run, spectral, serial correlation, sub-sequences; also grouped-result testing and flagging results that are 'too uniform'.", "E016",
     "Add gap, poker (groups of 5 results), coupon-collector, run, sub-sequence and grouped-bet-category tests, and a lower-tail check; run on ≥100,000 results.", "src/rng/battery.ts; tests/rng.test.ts; docs", "New unit tests; report lists each test and p-value."),
    ("A8", "Low", "No shooter mechanic", "Single player rolls on Confirm.", "Shooter-format games: nominated shooter presses a button within 10 s, else auto-roll.", "E008, E052",
     "Optional 'Shoot' step for Lucky Sic Bo-style profiles with a 10 s auto-roll.", "src/ui/PlayPage.tsx", "e2e: auto-roll after 10 s (fake timers)."),
    ("A9", "Low", "Losing wagers remain on the layout after settlement", "Losing chips shown dimmed until the next chip.", "Terminals clear losing wagers and credit winnings.", "E014",
     "Option to clear losing chips after a short highlight of winners.", "src/ui/Board.tsx; PlayPage.tsx", "e2e: losing stakes removed after settlement when enabled."),
    ("A10", "Low", "No Double Bet button; Cancel vs Undo/Clear naming", "Undo, Clear, Repeat only.", "Diagram 8(a) and NSW Diagram A show Repeat Bet, Double Bet, Cancel.", "E090, E091",
     "Add Double Bet; rename Clear to Cancel (keep Undo).", "src/ui/PlayPage.tsx", "e2e: Double Bet doubles every wager within limits."),
    ("A11", "Low", "No in-terminal help or language control", "Rules are on a separate page.", "Terminals provide a help button (Sch 16 s3(2)(i)); game-rules and language buttons in the diagrams.", "E011, E090",
     "Add a 'Game rules' dialog showing the profile's payouts and a locale control stub only if translations exist.", "src/ui/PlayPage.tsx", "e2e: dialog lists payouts."),
    ("A12", "Low", "Previous-round amount bet not shown", "Shows previous round net only.", "Terminals show credits bet, winning result and credits won for the previous round.", "E011",
     "Add 'Previous bet' and 'Previous win' fields.", "src/ui/PlayPage.tsx", "e2e: fields match last round."),
    ("A13", "Low", "Void-round confidence understated", "Evidence 'medium'.", "Crown Perth defines Void as returning all wagers; NSW and Crown Melbourne agree.", "E063",
     "Upgrade to CORROBORATED; add 're-tumble' wording.", "src/rules/*.json; GAME_RULES.md", "Doc check."),
    ("A14", "Medium", "Rules schema lacks supplier, equipment and 5-level classification", "Evidence has source/ref/confidence only; no manufacturer fields.", "Brief requires classification, manufacturer and timing metadata per game.", "E050–E056",
     "Add classification (VERIFIED/CORROBORATED/PROVISIONAL/UNKNOWN/CONTRADICTED), manufacturer and timing blocks; adopt `sicbo_verified_rules.json`.", "src/engine/types.ts; src/rules/", "Schema validation test; every value has a classification."),
    ("A15", "Low", "Profile naming overstates venue linkage", "Default profile venue field says 'The Star Gold Coast (indicative)'.", "No document ties a terminal pay table to the Gold Coast.", "E061",
     "Rename to reflect provenance (e.g. 'Electronic — statutory diagram reading').", "src/rules/qld-sch8a-electronic-diagram.json", "Rules-page snapshot."),
    ("A16", "Low", "Chip values and limits are defaults", "A$1…A$100 chips, A$1–A$5,000 limits.", "Real values unpublished; NSW diagram suggests 1, 5, 10, 25, 100 (low-res).", "E071, E093",
     "Keep as defaults but show the label on the Play screen; avoid presenting A$2 as verified.", "src/rules/*.json; PlayPage.tsx", "UI label test."),
    ("A17", "Info", "Jackpot wager and round bonus not modelled", "Absent.", "Present in the rule/diagrams; parameters unpublished.", "E009, E059",
     "Blocked by missing data; keep unavailable and documented.", "—", "N/A until data exists."),
    ("A18", "Info", "Live-feed guard has only mocked tests", "Guard unit-tested with mock events.", "No feed exists.", "E080",
     "Keep disabled; add real integration tests only when an authorised feed exists.", "src/providers/live.ts", "N/A."),
]
sev = collections.Counter(a[1] for a in AUDIT)
p(f"**Severity summary:** High {sev['High']}, Medium {sev['Medium']}, Low {sev['Low']}, Info {sev['Info']}.")
for a in AUDIT:
    kv(f"{a[0]} — {a[2]}  [{a[1]}]", [["Existing behaviour", a[3]], ["Verified real-world behaviour", a[4]], ["Supporting source (evidence IDs)", a[5]], ["Severity", a[1]], ["Recommended correction", a[6]], ["Affected files / components", a[7]], ["Acceptance testing", a[8]]])
h3("Confirmed correct (no action)")
bullets(["All offered positions settle exactly as the verified rules require across all 216 outcomes (independent oracle tests).", "Big/Small lose on triples; totals win on 6/9/12/15 triples; single numbers pay 1/2/12; two-dice combination pays 6.", "No-spin rounds return stakes; no negative balance; integer cents; dice are drawn only after bets are locked (OLGR RNG clause 4.11).", "Pay-table arithmetic, RTP and house-edge figures match the independent Python results."])

# ----------------------------------------------------------------------------------- 18 Recommendations
section(18, "Recommended development changes")
p("Prioritised from the evidence only. The full roadmap with acceptance criteria is in `Sic_Bo_Application_Improvement_Plan.md`.")
table(["Priority", "Change", "Why (evidence)", "Audit refs"], [
    ["1 — Critical", "Reassess the default electronic pay table (190/12 vs 180/11) and show provenance/conflict in the UI", "E006, E007, E052, E053, E060", "A1, A15"],
    ["1 — Critical", "Add verified Gold Coast and Brisbane dealer-table profiles; fix Brisbane/Gold Coast documentation errors", "E031, E032, E033", "A2, A3"],
    ["2 — High", "Adopt the five-level classification and equipment/timing metadata in the rules schema", "Brief; E050–E056", "A14, A4, A13"],
    ["2 — High", "Show min/max wagers, previous-round fields, optional countdown; optional shooter step", "Sch 16 s3, s5; E008, E012", "A5, A6, A8, A12"],
    ["3 — Medium", "Extend the RNG statistical battery to OLGR's nine tests", "E016", "A7"],
    ["3 — Medium", "UI parity items: Double Bet, Cancel, help dialog, clearing losing wagers", "E090, E091, E014", "A9, A10, A11"],
    ["Blocked", "Lucky Sic Bo bonuses/multipliers/jackpot; real timings; chip values; live results; Brisbane electronic profile", "E058, E070, E073, E093, E080, E055", "A16–A18"],
], [0.13, 0.43, 0.28, 0.16], "Table 20. Recommended changes (condensed).")

# ----------------------------------------------------------------------------------- 19 Limitations + feasibility
section(19, "Research limitations and final feasibility assessment")
h3("Limitations")
bullets([
    "Search tooling was limited: results were sparse for niche topics, and many pages are JavaScript-rendered; primary documents were found by following links, not by search ranking.",
    "No access to videos, photographs of the terminals, manufacturer manuals, OLGR approval records or on-site observation; hence interface behaviour, timings and chip values remain UNKNOWN.",
    "Comparators (Sydney, Crown Melbourne, Crown Perth) show how the product family is configured elsewhere; they do not prove Queensland terminals match.",
    "The venue guides are marketing/how-to documents dated 2025-06 and describe dealer tables; the Casino Gaming Rule governs in a dispute.",
    "Physical dice may deviate from perfect fairness; this was not and cannot be tested from public data.",
    "Web content may change after 30 Nov 2026; re-verify before relying on any entry.",
])
h3("Feasibility matrix")
rj = build_rules_json()
def leaf_counts(game):
    c = collections.Counter()
    def walk(o):
        if isinstance(o, dict):
            if "classification" in o and "value" in o: c[o["classification"]] += 1
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk({k: v for k, v in game.items() if k in ("payouts", "settlement_rules", "betting_restrictions", "round_timing", "void_rules", "manufacturer", "equipment", "multipliers")})
    return c
cov = []
for g in rj["games"]:
    c = leaf_counts(g); tot = sum(c.values())
    firm = c[VERIFIED] + c[CORROBORATED]
    cov.append([g["id"], str(tot), str(c[VERIFIED]), str(c[CORROBORATED]), str(c[PROVISIONAL]), str(c[UNKNOWN]), str(c[CONTRADICTED]), pct(firm / tot, 0)])
table(["Capability", "Feasibility", "Basis and conditions"], [
    ["Exact betting rules", "Partially verified", "Dealer-table rules fully verified at both venues; electronic and Lucky Sic Bo rules verified only at statute level"],
    ["Exact payout multipliers — dealer table", "Fully verified and implementable", "Both venue guides, Sch 8, exact maths (E031, E032, E033)"],
    ["Exact payout multipliers — electronic / Lucky Sic Bo", "Requires further evidence", "Triples/doubles contested; 190/12 provisional (E060, E061)"],
    ["Exact game interface behaviour", "Partially verified", "Element inventory verified; chip values, animations, transitions unknown (E090–E094)"],
    ["Exact round timing", "Requires further evidence", "Only the 10 s shooter window verified (E008, E070, E073)"],
    ["Actual live casino outcomes", "Currently unavailable", "No authorised feed exists (E080)"],
    ["Historical casino outcomes", "Requires authorised external access", "No public dataset; would need release by The Star/OLGR (E084)"],
    ["Virtual bankroll management", "Fully verified and implementable", "Own accounting; reconciled in tests"],
    ["Mathematical probability accuracy", "Fully verified and implementable", "Exact enumeration; Monte Carlo agrees (E100, E101)"],
    ["Casino-specific rule configurations", "Partially verified", "Dealer tables verified per venue; electronic/Lucky Sic Bo provisional; Brisbane electronic unknown"],
    ["Strategy simulation", "Fully verified and implementable", "Validated against exact DP (E101)"],
], [0.30, 0.25, 0.45], "Table 21. Final feasibility matrix.")
p("**Coverage metric (defined, not an accuracy score).** For each game configuration in `sicbo_verified_rules.json`, count its leaf values (payouts, settlement rules, restrictions, timing, void rules, manufacturer, equipment, multipliers). 'Firm coverage' = (VERIFIED + CORROBORATED) ÷ all leaf values. It measures how much of the configuration is evidenced, **not** how similar the simulator would be to the real game.")
table(["Game configuration", "Fields", "Verif.", "Corrob.", "Prov.", "Unkn.", "Contra.", "Firm %"], cov, [0.38, 0.08, 0.09, 0.1, 0.09, 0.09, 0.1, 0.07], "Table 22. Evidence coverage by game configuration (computed from the rules file).", font=7.8)

# ----------------------------------------------------------------------------------- 20 References and appendices
section(20, "Complete references and appendices")
h2("References (all accessed 30 November 2026)")
REFS = [
    ("Queensland Casino Gaming Rule (OLGR dataset page)", "https://www.publications.qld.gov.au/dataset/gaming-rules"),
    ("Queensland Casino Gaming Rule — document (made 23 Dec 2025; effective 24 Dec 2025)", "https://www.publications.qld.gov.au/dataset/a2d5b837-0ec3-4bd9-84f1-b429db4ad2c0/resource/b3bf8085-db9e-404f-b468-0216027d00e8/download/casino-gaming-rule-qld-24-december-2025.pdf"),
    ("OLGR Random number generators minimum technical requirements v1.4.1", "https://www.publications.qld.gov.au/dataset/2117b434-a133-48ab-acef-96a3feb2f905/resource/8cef84d5-10cb-421a-beee-064eb60196ae/download/randomnumbergeneratorsminimumtechnicalrequirementsv141.pdf"),
    ("OLGR Minimum technical requirements for fully automated table games v1.1", "https://publications.qld.gov.au/dataset/17843c90-7d26-4014-b67e-1128472334ad/resource/958dcd63-18b5-48a1-8362-3642b00e202a/download/minimum-technical-requirements-fully-automated-table-games-v1.1.pdf"),
    ("OLGR Casino dice minimum technical requirements v1.5", "https://publications.qld.gov.au/dataset/0ec34325-923d-4ab1-ac66-81e37db0da57/resource/1d11690a-155c-40c5-9ee4-62b0eb55aeaf/download/casino-dice-minimum-requirements-v1.5.pdf"),
    ("OLGR Casino equipment technical requirements (page)", "https://business.qld.gov.au/industries/hospitality-tourism-sport/liquor-gaming/gaming/technical-services/casino-equipment"),
    ("The Star Gold Coast — How To Play: Sic Bo (PDF, 2025-06)", "https://www.star.com.au/sites/default/files/2025-06/TSG%20-%20GAM1962%20Sic%20Bo%20297x210_Proof%2003.pdf"),
    ("The Star Gold Coast — Table Games | How To Play Guides", "https://www.star.com.au/goldcoast/casino/guides"),
    ("The Star Gold Coast — Dice Games", "https://www.star.com.au/goldcoast/casino/table-games/dice-games"),
    ("The Star Gold Coast — Lucky Sic Bo", "https://www.star.com.au/goldcoast/casino/luckysicbo"),
    ("The Star Brisbane — How To Play: Sic Bo (PDF, 2025-06)", "https://www.star.com.au/sites/default/files/2025-06/TSB%20-%20Sic%20Bo.pdf"),
    ("The Star Brisbane — Table Games | How To Play Guides", "https://www.star.com.au/brisbane/casino/guides"),
    ("The Star Brisbane — New Games", "https://www.star.com.au/brisbane/casino/new-games"),
    ("The Star Brisbane — Casino Guides and Rules", "https://www.star.com.au/brisbane/casino/guides-and-rules"),
    ("The Star — robots.txt", "https://www.star.com.au/robots.txt"),
    ("The Star — Terms of Use", "https://www.star.com.au/terms-of-use"),
    ("Inside Asian Gaming: 'Aruze rolls the dice' (28 Aug 2017)", "https://asgam.com/2017/08/28/aruze-rolls-the-dice/"),
    ("Casino Control Act 1992 (NSW) Order — Aruze Sic Bo Electronic Table Game rules (effective 2 Jun 2016), published by The Star Sydney", "https://www.star.com.au/sites/default/files/2024-08/nc_SYD-Aruze%20Sic%20Bo%20Electronic%20Table%20Game.pdf"),
    ("Crown Perth — 2015 Rules of Authorised Games, FATG (amended 20 Feb 2024)", "https://www.crownperth.com.au/getmedia/76c2bf72-0c0b-41dd-a933-a74bd76fcad6/crown-perth-casino-etg-all-games-rules.pdf"),
    ("Crown Melbourne — Semi-Automated Table Games Rules v18.0 (VGCCC approved 10 Jun 2025)", "https://www.crownmelbourne.com.au/getsydmedia/c76d72ec-b112-4cef-a425-86d6f3d12da6/crown-melbourne-gaming-semi-automated-table-games-rules.pdf?ext=.pdf"),
    ("casino.org — Super Sic Bo live tracker (online live-dealer; unrelated)", "https://www.casino.org/casinoscores/super-sic-bo/"),
    ("GGRAsia — Aruze Gaming products in tune with times (2016, search summary only)", "https://www.ggrasia.com/aruze-gaming-products-in-tune-with-times-executive"),
]
numbered([f"{t} — [{u}]({u})" for t, u in REFS])
pagebreak()
h2("Appendix A — Evidence register (condensed; full CSV in Sic_Bo_Evidence_Register.csv)")
def short(s, n=150): return s if len(s) <= n else s[: n - 1].rstrip() + "…"
table(["ID", "Claim (abridged)", "Casino", "Class", "Conf."], [[e["id"], short(e["claim"]), e["casino"].replace(" — comparator", " (comp.)").replace("Queensland (statewide rule)", "Queensland"), e["classification"], e["confidence"]] for e in EVIDENCE], [0.07, 0.52, 0.17, 0.16, 0.08], font=7)
pagebreak()
h2("Appendix B — Exact per-bet results for both candidate pay tables")
for pname, label in (("venue_table_guide_180_11", "Table guides / Diagram 8(a): triples 180:1, doubles 11:1"), ("electronic_clause_190_12", "Schedule 8(a) clause 6 / Aruze comparators: triples 190:1, doubles 12:1")):
    rows = []
    for r in VER["profiles"][pname]:
        if r["bet"].startswith(("triple_", "double_", "single_", "pair_")) and not r["bet"].endswith(("_1", "_12")): continue
        fo = f"{r['fair_odds']:.2f}:1" if r["fair_odds"] is not None else "–"
        rows.append([r["bet"], f"{r['win_outcomes']}/216", f"{r['odds']}:1" if r["odds"] != "1/2/12" else "1/2/12:1", fo, pct(r["rtp"]), pct(r["house_edge"])])
    table(["Bet", "Winning outcomes", "Pays", "Fair odds", "RTP", "House edge"], rows, [0.24, 0.16, 0.14, 0.16, 0.14, 0.16], label, font=7.8)
h2("Appendix C — Simulator vs exact (selected rows)")
sel = [r for r in SIM["comparisons"] if r["strategy"] in ("five-triples", "six-mixed-a6") and r["profile"].endswith("diagram")]
table(["Strategy", "Metric", "Exact", "Simulated", "z"], [[r["strategy"], r["metric"], f"{r['exact']:.4f}" if "A$" in r["metric"] else pct(r["exact"], 3), f"{r['simulated']:.4f}" if "A$" in r["metric"] else pct(r["simulated"], 3), f"{r['z']:+.2f}"] for r in sel], [0.22, 0.28, 0.18, 0.18, 0.14], "Selected comparisons; all 35 in research/verification/math_verification.md.", font=7.8)
h2("Appendix D — Quality-control results")
QC = []  # filled by qc step at build time
B.append({"t": "qc_placeholder"})
h2("Appendix E — Glossary")
table(["Term", "Meaning"], [
    ["Net odds N:1", "Profit of N times the stake; the stake is also returned."],
    ["RTP / house edge", "Long-run share of amount wagered returned / kept."],
    ["Exhausted", "The bankroll cannot fund the next required stake (simulator definition)."],
    ["FATG / ETG", "Fully automated table game / electronic table game (Queensland and NSW usage)."],
    ["Shooter", "The player who presses the button that activates the dice tumbler."],
    ["Comparator", "A document about another venue or jurisdiction used only for comparison."],
], [0.25, 0.75], font=8.5)

# ----------------------------------------------------------------------------------- output
meta = {"title": "Queensland Sic Bo Research Report", "subtitle": "The Star Gold Coast and The Star Brisbane — games, rules, payouts, results availability and application audit",
        "date": "30 November 2026", "status": "Research findings — public sources only; virtual-money application support",
        "sections": SECTIONS, "audit_ids": [a[0] for a in AUDIT], "evidence_count": len(EVIDENCE),
        "disclaimer": "This report is educational research for a virtual-money simulator. It is not legal advice, gambling advice or an endorsement of gambling. It contains no credentials. Not affiliated with The Star or any casino operator."}
os.makedirs(os.path.join(ROOT, "report"), exist_ok=True)
json.dump({"meta": meta, "blocks": B, "audit": AUDIT}, open(os.path.join(ROOT, "report", "report_content.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print("blocks:", len(B), "sections:", len(SECTIONS), "audit findings:", len(AUDIT), dict(sev))



