#!/usr/bin/env python3
"""
Single source of truth for the research deliverables: evidence register + verified rules.
Outputs (when run directly):
  research/Sic_Bo_Evidence_Register.csv
  research/sicbo_verified_rules.json
The report builders import EVIDENCE / GAMES from here, so every document uses identical findings.
"""
import csv, json, os, sys
from datetime import date

ROOT = os.path.join(os.path.dirname(__file__), "..")
ACCESSED = "2026-11-30"

# classification vocabulary requested by the brief
VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED = "VERIFIED", "CORROBORATED", "PROVISIONAL", "UNKNOWN", "CONTRADICTED"

U_CGR_SET = "https://www.publications.qld.gov.au/dataset/gaming-rules"
U_CGR_RES = "https://www.publications.qld.gov.au/dataset/gaming-rules/resource/b3bf8085-db9e-404f-b468-0216027d00e8"
U_CGR_PDF = "https://www.publications.qld.gov.au/dataset/a2d5b837-0ec3-4bd9-84f1-b429db4ad2c0/resource/b3bf8085-db9e-404f-b468-0216027d00e8/download/casino-gaming-rule-qld-24-december-2025.pdf"
U_GC_GUIDE = "https://www.star.com.au/sites/default/files/2025-06/TSG%20-%20GAM1962%20Sic%20Bo%20297x210_Proof%2003.pdf"
U_BNE_GUIDE = "https://www.star.com.au/sites/default/files/2025-06/TSB%20-%20Sic%20Bo.pdf"
U_GC_GUIDES = "https://www.star.com.au/goldcoast/casino/guides"
U_BNE_GUIDES = "https://www.star.com.au/brisbane/casino/guides"
U_GC_DICE = "https://www.star.com.au/goldcoast/casino/table-games/dice-games"
U_GC_LUCKY = "https://www.star.com.au/goldcoast/casino/luckysicbo"
U_BNE_NEW = "https://www.star.com.au/brisbane/casino/new-games"
U_BNE_GR = "https://www.star.com.au/brisbane/casino/guides-and-rules"
U_BNE_RULE = "https://www.star.com.au/brisbane/casino/casino-gaming-rule"
U_GC_RULE = "https://www.star.com.au/goldcoast/casino/casino-gaming-rule"
U_ASGAM = "https://asgam.com/2017/08/28/aruze-rolls-the-dice/"
U_SYD = "https://www.star.com.au/sites/default/files/2024-08/nc_SYD-Aruze%20Sic%20Bo%20Electronic%20Table%20Game.pdf"
U_CROWN_P = "https://www.crownperth.com.au/getmedia/76c2bf72-0c0b-41dd-a933-a74bd76fcad6/crown-perth-casino-etg-all-games-rules.pdf"
U_CROWN_M = "https://www.crownmelbourne.com.au/getsydmedia/c76d72ec-b112-4cef-a425-86d6f3d12da6/crown-melbourne-gaming-semi-automated-table-games-rules.pdf?ext=.pdf"
U_RNG = "https://www.publications.qld.gov.au/dataset/2117b434-a133-48ab-acef-96a3feb2f905/resource/8cef84d5-10cb-421a-beee-064eb60196ae/download/randomnumbergeneratorsminimumtechnicalrequirementsv141.pdf"
U_FATG = "https://publications.qld.gov.au/dataset/17843c90-7d26-4014-b67e-1128472334ad/resource/958dcd63-18b5-48a1-8362-3642b00e202a/download/minimum-technical-requirements-fully-automated-table-games-v1.1.pdf"
U_DICE = "https://publications.qld.gov.au/dataset/0ec34325-923d-4ab1-ac66-81e37db0da57/resource/1d11690a-155c-40c5-9ee4-62b0eb55aeaf/download/casino-dice-minimum-requirements-v1.5.pdf"
U_OLGR_EQ = "https://business.qld.gov.au/industries/hospitality-tourism-sport/liquor-gaming/gaming/technical-services/casino-equipment"
U_ROBOTS = "https://www.star.com.au/robots.txt"
U_TERMS = "https://www.star.com.au/terms-of-use"
U_CASINOSCORES = "https://www.casino.org/casinoscores/super-sic-bo/"
U_GGRASIA = "https://www.ggrasia.com/aruze-gaming-products-in-tune-with-times-executive"
U_RWS = "https://www.gra.gov.sg/docs/default-source/game-rules/rws/semi-automated-etg-games/rws-game-rules---sic-bo-(electronic-table-game)-v7-(1).pdf"
U_G08 = "https://www.business.qld.gov.au/industries/hospitality-tourism-sport/liquor-gaming/gaming/guidelines/approvals-machines-systems"

# (id, claim, casino, game_variant, url, publication_date, section, classification, confidence, notes)
E = []
def ev(i, claim, casino, game, url, pub, section, cls, conf, notes=""):
    E.append(dict(id=i, claim=claim, casino=casino, game=game, url=url, published=pub, accessed=ACCESSED,
                  section=section, classification=cls, confidence=conf, notes=notes))

QLD = "Queensland (statewide rule)"
GC, BNE = "The Star Gold Coast", "The Star Brisbane"
SYD, CM, CP = "The Star Sydney (NSW) — comparator", "Crown Melbourne (Vic) — comparator", "Crown Perth (WA) — comparator"

# ---- A. Queensland regulatory framework -------------------------------------------------
ev("E001", "The current Queensland Casino Gaming Rule was made 23 Dec 2025 and is effective 24 Dec 2025; the OLGR dataset resource was last updated 24 Dec 2025 (CC BY 4.0).", QLD, "All", U_CGR_RES, "2025-12-24", "Dataset resource page; PDF front matter", VERIFIED, "High", "Page footers read 'CGR 2023 v1' — an internal template label, not the effective date.")
ev("E002", "Schedule 8 'Sic-bo' regulates a dealer table with a dice tumbler holding 3 identical sealed dice and an entry terminal; Schedule 8(a) 'Electronic Sic Bo' regulates play on a player terminal.", QLD, "Table; Electronic", U_CGR_PDF, "2025-12-24", "Sch 8 s2–3; Sch 8(a) s1–3", VERIFIED, "High", "Sch 8 s2(4) also contemplates a table 'used solely for determining the result displayed on a player terminal'.")
ev("E003", "Permissible wagers (Sch 8 s5): totals 4–17, any triple, big, small, odd, even, dice combinations, doubles, triples, individual die face values, four-number combinations.", QLD, "Table", U_CGR_PDF, "2025-12-24", "Sch 8 s5", VERIFIED, "High", "Legally PERMITTED list — not proof a venue offers each bet.")
ev("E004", "Big, Small, Odd and Even lose on any triple; Dice Totals win whenever the total appears 'in any combination' (so triples 2-2-2, 3-3-3, 4-4-4, 5-5-5 win totals 6, 9, 12, 15).", QLD, "Table; Electronic", U_CGR_PDF, "2025-12-24", "Sch 8 s5 definitions", VERIFIED, "High")
ev("E005", "Schedule 8 s12 pay table: small/big 1:1; specific triple 180:1; specific double 11:1; any triple 31:1; totals 4/17 62, 5/16 31, 6/15 18, 7/14 12, 8/13 8, 9/12 7, 10/11 6; dice combination 6:1; single number 1/2/12:1 (one/two/three dice); odd/even 1:1; four-number 7:1.", QLD, "Table", U_CGR_PDF, "2025-12-24", "Sch 8 s12 (PDF text layer column-scrambled; read visually and cross-checked with Diagram 8(a))", VERIFIED, "High", "Four-number 7:1 recovered from scrambled text layer only: treat as Medium.")
ev("E006", "Schedule 8(a) s4 and s6: on electronic Sic Bo, Odd/Even and Four-number combination are 'not offered'; Doubles pay 12 to 1; Triples pay 190 to 1 (other payouts as Sch 8 s12).", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 8(a) s4, s6", VERIFIED, "High", "Operative legal text for electronic Sic Bo.")
ev("E007", "Diagram 8(a) (player-terminal layout, 'substantially as shown') prints 'each double 1 wins 11' and 'triple 1 wins 180' — conflicting with Sch 8(a) s6 (12 and 190) in the same instrument.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Diagram 8(a), rule page 207", CONTRADICTED, "High", "The conflict is inside the regulator's own document. Evidence image saved in docs/evidence/. Resolution requires OLGR confirmation of the pay table of each approved terminal.")
ev("E008", "Electronic Sic Bo: a nominated player presses the shoot button, chosen clockwise among terminals with a wager; the dice auto-activate after 10 seconds.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 8(a) s7", VERIFIED, "High")
ev("E009", "Electronic Sic Bo may offer an optional jackpot wager decided by an approved RNG; no prize amounts, odds or contribution rates are published.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 8(a) s2, s8, s9", VERIFIED, "High", "Existence is verified; all parameters are UNKNOWN.")
ev("E010", "A 'no spin' is announced if a die is not flat or the tumbler malfunctions (Sch 8 s17). Refund mechanics are not spelled out in the Queensland text.", QLD, "Table; Electronic", U_CGR_PDF, "2025-12-24", "Sch 8 s17; Sch 16 s10", VERIFIED, "High", "See E063 for corroboration that a void returns wagers.")
ev("E011", "Schedule 16 s3: a player terminal must display minimum and maximum wagers, when bets may be placed, 'no more bets', credits available, credits bet/won and the winning result for the previous round, and a help button.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 16 s3(2)", VERIFIED, "High")
ev("E012", "Schedule 16 s5: wagers may be made, changed or withdrawn until 'no more bets'; a countdown of the remaining time must be displayed. The wagering-period length is not stated.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 16 s5(2),(4)", VERIFIED, "High", "Countdown REQUIRED; duration UNKNOWN (see E070).")
ev("E013", "Minimum and maximum wagers are set by the casino operator and may differ between player terminals.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 16 s8", VERIFIED, "High")
ev("E014", "After the result, losing wagers are cleared from the terminal layout, winnings and returned winning wagers are added to the credit total.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 16 s7", VERIFIED, "High")
ev("E015", "A mis-displayed or incorrectly entered result is recalculated on the actual outcome; operator may refuse amounts credited through malfunction.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Sch 16 s10", VERIFIED, "High")
ev("E016", "OLGR RNG standard v1.4.1: results must be statistically independent, uniformly distributed and unpredictable; classes dice as 'Mechanical RNGs'; lists nine statistical tests at a 95% chi-squared confidence level on ≥100,000 results for PRNG/hardware RNGs; random numbers must not be generated until bets are closed (4.11).", QLD, "All RNG", U_RNG, "v1.4.1 (undated in text)", "Sections 2.2, 4.1–4.3, 4.11, 6", VERIFIED, "High")
ev("E017", "OLGR minimum technical requirements for fully automated table games v1.1 (incept 18 Feb 2025): FATG appearance and rules must comply with the Casino Gaming Rule; must be centrally monitored; non-electronic RNGs require prior consultation with OLGR; submission via a casino operator; defaults to English after 60 s idle.", QLD, "FATG / ETG", U_FATG, "2025-02-18", "Sections 1.1, 2.1–2.7", VERIFIED, "High", "Scope of 'FATG' vs 'ETG' for Lucky Sic Bo is not stated.")
ev("E018", "OLGR casino dice requirements v1.5 (2024): Sic Bo dice have rounded corners, 15.70–16.10 mm or 24.00–24.13 mm, transparent cellulose, faces 1–6 with opposites summing to 7, tolerance ±0.01524 mm, supplied in sets of three with casino name and set identifier.", QLD, "Table; physical-dice terminals", U_DICE, "2024-06-24", "Sections 5.1–5.15", VERIFIED, "High")
ev("E019", "OLGR's casino-equipment page lists 11 technical requirement documents and says equipment must be submitted to the Gaming Services Branch Technical Unit; no public register of approved electronic table games or suppliers is linked.", QLD, "All", U_OLGR_EQ, "2025-09-10", "Whole page", VERIFIED, "High", "Absence of a public approvals register is itself a finding.")
ev("E020", "Search-result summary of OLGR guidance: non-QCOM fully automated table games approved in other Australian jurisdictions may be considered for the Queensland casino market.", QLD, "FATG", "https://www.business.qld.gov.au/industries/hospitality-tourism-sport/liquor-gaming/gaming/technical-services/approvals-non-qcom", "unknown", "Not read in full", PROVISIONAL, "Low", "Only a search snippet was read; confirm on the page before relying on it.")

# ---- B. Venue-level evidence ------------------------------------------------------------
ev("E030", "The Star Gold Coast lists Sic Bo as a dice game on its table-games pages.", GC, "Table", U_GC_DICE, "undated", "Dice Games > Sic Bo", VERIFIED, "High")
ev("E031", "The Star Gold Coast's Sic Bo how-to-play guide (page 2, 'SIC-BO WITH AN AUTOMATIC TUMBLER') prints: specific triple 180:1, any triple 31:1, specific double 11:1, totals 62/31/18/12/8/7/6 (symmetric), two dice combinations 6:1, small/big 1:1, specific number 1/2/12:1.", GC, "Table (automatic tumbler)", U_GC_GUIDE, "2025-06", "PDF page 2 (text layer)", VERIFIED, "High", "Page 1 is an image of the layout; page 2 has the text. An earlier project report missed page 2.")
ev("E032", "The Star Brisbane publishes an identical Sic Bo guide (TSB - Sic Bo.pdf) with the same pay table; only the venue branding and guest-support contact differ.", BNE, "Table (automatic tumbler)", U_BNE_GUIDE, "2025-06", "PDF page 2 (text layer)", VERIFIED, "High", "Corrects the earlier conclusion that Brisbane's Sic Bo offering was unverified.")
ev("E033", "Both guides state house margins 'vary from 2.8% (big, small or combinations of two dice) to 16.2% for a specific triple'. Exact enumeration reproduces both numbers at 180:1, and implies a triple COUNTS as a double (otherwise a double's edge, 16.67%, would exceed the stated maximum).", "Gold Coast and Brisbane", "Table", U_BNE_GUIDE, "2025-06", "PDF page 2, 'The odds of winning'; research/verification/math_verification.md §2", VERIFIED, "High", "Venue claim verified by independent arithmetic.")
ev("E034", "Both guides direct players to 'the sign displaying the minimum and maximum bets at the table'; no limits are published.", "Gold Coast and Brisbane", "Table", U_GC_GUIDE, "2025-06", "PDF page 2", VERIFIED, "High", "Limits UNKNOWN (E071).")
ev("E035", "Both guides state Sic Bo 'is able to be played on an Electronic Terminal' whose help menu shows instructions; neither prints a terminal pay table.", "Gold Coast and Brisbane", "Electronic terminal", U_BNE_GUIDE, "2025-06", "PDF page 1", VERIFIED, "High", "Corroborates that electronic Sic Bo exists at both venues in some form; says nothing about pay table or supplier.")
ev("E036", "The guides' bet lists contain no Odd, Even or Four-number combination bet (venue tables as documented).", "Gold Coast and Brisbane", "Table", U_BNE_GUIDE, "2025-06", "PDF page 2, bet list", VERIFIED, "High", "Sch 8 permits those bets; the venue documents do not list them.")
ev("E037", "The Star Gold Coast's Lucky Sic Bo page: exclusive to The Star Gold Coast; 'puts you in the shooter's seat', players take turns pressing the shooter button; located opposite Atrium Bar on the Main Gaming Floor.", GC, "Lucky Sic Bo", U_GC_LUCKY, "undated", "Page body (rendered text)", VERIFIED, "High")
ev("E038", "Whether Lucky Sic Bo at The Star Gold Coast uses physical dice launched by a tumbler (vs software-generated dice).", GC, "Lucky Sic Bo", U_GC_LUCKY, "undated", "'launch the dice into the air'", PROVISIONAL, "Medium", "Wording is ambiguous; physical automated tumbler is the design of the comparable Aruze product (E052, E053).")
ev("E039", "No pay table, betting limits, chip values, jackpot or bonus details are published for Lucky Sic Bo at The Star Gold Coast.", GC, "Lucky Sic Bo", U_GC_LUCKY, "undated", "Whole page", UNKNOWN, "High", "Confidence is in the absence after reading the page and the guides.")
ev("E040", "Whether The Star Brisbane offers Lucky Sic Bo: no mention found on its casino, new-games, guides-and-rules or guides pages.", BNE, "Lucky Sic Bo", U_BNE_GR, "undated", "Pages read 2026-11-30", UNKNOWN, "Medium", "Absence of evidence only.")
ev("E041", "The Star Brisbane 'New Games' page lists LNW slot titles only; it is not evidence about electronic table games or Light & Wonder table products.", BNE, "n/a", U_BNE_NEW, "undated", "Page body", VERIFIED, "High", "Guards against over-reading the LNW mention.")
ev("E042", "Both venues' 'Casino Gaming Rule' buttons link to the official Queensland dataset; there is no separate venue copy that could be outdated.", "Gold Coast and Brisbane", "All", U_BNE_RULE, "undated", "Link href", VERIFIED, "High")

# ---- C. Equipment / supplier -------------------------------------------------------------
ev("E050", "'Lucky Sic Bo' is an Aruze Gaming Inc product; Inside Asian Gaming (28 Aug 2017) calls Dragon Sic Bo 'the next step up from Aruze's Lucky Sic Bo – keeping the live shooter button that set Lucky Sic Bo apart'.", "Industry", "Lucky Sic Bo", U_ASGAM, "2017-08-28", "Article body", VERIFIED, "High", "Trade-press attribution of the product name; says nothing about The Star.")
ev("E051", "Crown Perth's FATG rules (amended 20 Feb 2024) define 'Lucky Sic Bo' as the named FATG product developed by Aruze Gaming Australia Pty Ltd and 'Fusion Sic Bo' as a product of SG Gaming ANZ Pty Ltd — two different suppliers' Sic Bo products exist in Australian casinos.", CP, "Lucky Sic Bo; Fusion Sic Bo", U_CROWN_P, "2024-02-20", "Definitions", VERIFIED, "High", "Comparator: Perth, not Queensland.")
ev("E052", "The Star Pty Limited (Sydney) has NSW-approved rules (order 2 Jun 2016) for the 'Aruze Sic Bo Electronic Table Game': an automated dice tumbler with 3 sealed dice read by electronic sensors; shooter has 10 s; cocked dice void the round; pay table 190:1 triples, 12:1 doubles; a triple wins a specific double 'once only'.", SYD, "Aruze Sic Bo ETG", U_SYD, "2016-06-02", "Rules 1–3, 7; table at 3.9.10", VERIFIED, "High", "Same operator group and product family; NOT Queensland.")
ev("E053", "Crown Melbourne's Semi-Automated Table Game rules v18.0 (VGCCC approved 10 Jun 2025, effective 16 Jun 2025) define Lucky Sic Bo with a dice tumbler, shooter button and dice recognition system that records the result automatically; jackpot wager; pay table 190:1 triples, 12:1 doubles; default wagering period 30 s where not determined; a no-spin is Void and the tumbler reactivates.", CM, "Lucky Sic Bo", U_CROWN_M, "2025-06-10", "Rules 6.1, 15", VERIFIED, "High", "Comparator: Victoria, not Queensland.")
ev("E054", "Whether The Star Gold Coast's Lucky Sic Bo is the Aruze product: same trade name, same shooter-button play, Aruze's ETG approved for The Star in NSW; but no document names Aruze at the Gold Coast.", GC, "Lucky Sic Bo", U_ASGAM, "2017-08-28", "Inference from E037, E050–E053", PROVISIONAL, "Medium", "To upgrade: OLGR approval record, supplier invoice/manual, or a terminal photo showing the manufacturer plate.")
ev("E055", "Manufacturer, hardware model, software version and installation date of any Sic Bo equipment at The Star Brisbane.", BNE, "All", U_BNE_GR, "n/a", "No source", UNKNOWN, "High", "No public document found.")
ev("E056", "Hardware model, software version, installation date and gaming platform of Lucky Sic Bo or any Sic Bo terminal at The Star Gold Coast.", GC, "All", U_GC_LUCKY, "n/a", "No source", UNKNOWN, "High")
ev("E057", "Aruze's Dragon Sic Bo (Macau, 2017) adds multipliers 2x/3x/5x/8x or random choice and a Jackpot Chance side game; base specific triple 150:1.", "Industry (Macau)", "Dragon Sic Bo", U_ASGAM, "2017-08-28", "Article body", VERIFIED, "High", "Macau product; no evidence it operates at any Star venue.")
ev("E058", "Whether The Star Gold Coast's Lucky Sic Bo offers random multipliers or other dynamic payout mechanics (and their distribution).", GC, "Lucky Sic Bo", U_GC_LUCKY, "n/a", "No source", UNKNOWN, "High", "Crown Melbourne's Lucky Sic Bo has a jackpot wager but no multiplier; Aruze's Dragon Sic Bo has multipliers; which applies at the Star is unknown.")
ev("E059", "The NSW-approved Aruze terminal layout includes an 'Extra Bet Jackpot' button and a 'Round Bonus' window — jackpot/bonus features exist in the Star-Aruze design.", SYD, "Aruze Sic Bo ETG", U_SYD, "2016-06-02", "Diagram A", CORROBORATED, "Medium", "Layout labels only; rules text covers progressive jackpot contributions without amounts.")

# ---- D. Pay-table cross-jurisdiction ----------------------------------------------------------
ev("E060", "The 190:1 triple / 12:1 double pay table appears in three independent regulator-approved documents for Aruze-type electronic Sic Bo: Qld Sch 8(a) s6 (2025), Star Sydney NSW rules (2016) and Crown Melbourne's Lucky Sic Bo (2025).", "Electronic (multi-jurisdiction)", "Electronic / Lucky Sic Bo", U_SYD, "2016–2025", "E006, E052, E053", CORROBORATED, "High", "Corroborates that 190/12 is a genuine in-use electronic configuration.")
ev("E061", "Whether The Star Gold Coast's Lucky Sic Bo (or any Queensland Star terminal) pays 190:1 / 12:1 rather than 180:1 / 11:1.", GC, "Lucky Sic Bo / Electronic", U_CGR_PDF, "2025-12-24", "Inference from E006, E052, E053, E060", PROVISIONAL, "Medium", "Most probable configuration given Sch 8(a) s6 is the operative law; the guides and Diagram 8(a) show 180/11 for the table.")
ev("E062", "A triple counts as a win on the matching specific double (pays once).", "Star Sydney; Gold Coast and Brisbane (arithmetic)", "All", U_SYD, "2016-06-02", "NSW rule 3.9.4; E033", CORROBORATED, "High", "Explicit in NSW rules; consistent with venue house-margin statement; Qld Sch 8 s5 wording is not explicit.")
ev("E063", "A Void round invalidates the round and returns all wagers (Crown Perth definition; Crown Melbourne no-spin = Void; NSW cocked dice = void).", "Comparators", "All", U_CROWN_P, "2024-02-20", "Definitions 'Void'", CORROBORATED, "Medium", "Queensland text does not state refund mechanics; comparators agree.")
ev("E064", "Pay tables differ between products and jurisdictions: Aruze's Macau Dragon Sic Bo lists a specific triple at 150 to 1 before multipliers (vs 180 or 190 to 1 in Queensland documents), so a pay table must never be assumed universal.", "Industry (Macau)", "Dragon Sic Bo", U_ASGAM, "2017-08-28", "Article body", VERIFIED, "High", "Macau product; used only as a caution against assuming a universal pay table. An earlier Singapore example was dropped because its source could not be opened.")

# ---- E. Timing / lifecycle ------------------------------------------------------------------------
ev("E070", "Duration of the wagering (betting) window at The Star Gold Coast or Brisbane electronic Sic Bo.", "Gold Coast and Brisbane", "Electronic", U_CGR_PDF, "2025-12-24", "Sch 16 s5(4) requires a countdown but no duration", UNKNOWN, "High", "Comparator: Crown Melbourne default is 30 s (E072).")
ev("E071", "Minimum/maximum wagers, maximum total round wager and chip denominations at Star Queensland terminals and tables.", "Gold Coast and Brisbane", "All", U_GC_GUIDE, "2025-06", "Guides refer to table signage", UNKNOWN, "High", "Third-party aggregator values (e.g. AUD 5–1,000 for GC sic bo tables) were found but are undated and unverified.")
ev("E072", "Crown Melbourne semi-automated games: default wagering period 30 seconds where the operator has not determined otherwise.", CM, "Semi-automated games", U_CROWN_M, "2025-06-10", "Rule 6.1.2", VERIFIED, "High", "Comparator only.")
ev("E073", "Dice tumble duration, result-announcement delay, settlement delay, delay before the next round, and average round duration at The Star Queensland venues.", "Gold Coast and Brisbane", "Electronic", U_GC_LUCKY, "n/a", "No source", UNKNOWN, "High")
ev("E074", "Multiple player terminals share one physical tumbler/outcome per round (nominated shooter presses the button; 'player terminals' are served by a table used solely to determine the result).", "Queensland; Star Sydney", "Electronic", U_CGR_PDF, "2025-12-24", "Sch 8 s2(4); Sch 8(a) s7; NSW 3.10", CORROBORATED, "High", "Applies to the shooter-format game family; not confirmed for every Queensland terminal.")
ev("E075", "Whether results at Queensland Star electronic Sic Bo are generated by physical dice read by sensors (vs a software RNG).", "Gold Coast and Brisbane", "Electronic", U_SYD, "2016-06-02", "Inference from E052, E053, E018", PROVISIONAL, "Medium", "Sch 8(a) says 'dice tumbler'; E017 treats 'non-electronic RNG' as a recognised case.")

# ---- F. Live data / result sources ----------------------------------------------------------------------
ev("E080", "No official public API, WebSocket/SSE feed, licensed data service, official dataset or authorised research programme providing live or historical Sic Bo results for The Star Gold Coast or Brisbane was found.", "Gold Coast and Brisbane", "All", U_GC_GUIDES, "n/a", "Searches on venue, regulator and manufacturer sites; 2026-11-30", UNKNOWN, "Medium", "Absence after a broad but public-only search. See Sic_Bo_API_Investigation.md.")
ev("E081", "star.com.au robots.txt returns HTTP 200 and is the Drupal default with 'Crawl-delay: 10'; it does not authorise or describe any data feed.", "The Star (web)", "n/a", U_ROBOTS, "undated", "robots.txt", VERIFIED, "High", "Tested by HTTP GET from the browser.")
ev("E082", "The Star's Terms of Use (13.9k characters) contain no explicit statement on automated access in a keyword scan (automat*, scrap*, robot, crawl*, harvest, extract, systematic).", "The Star (web)", "n/a", U_TERMS, "undated", "Keyword scan only", PROVISIONAL, "Low", "Not legal advice; do not automate collection without written permission.")
ev("E083", "Public 'live result' sites such as casino.org Casinoscores track online live-dealer Sic Bo (Evolution 'Super Sic Bo'), not land-based games at The Star.", "Third party", "Online live dealer", U_CASINOSCORES, "live", "Page", VERIFIED, "High", "Unrelated to The Star; must never be presented as Star results.")
ev("E084", "No downloadable dataset of land-based Sic Bo results (CSV/JSON) was found from any Australian casino, regulator or research group.", "Industry", "n/a", "https://www.publications.qld.gov.au/dataset/gaming-rules", "n/a", "Searches 2026-11-30", UNKNOWN, "Medium")
ev("E085", "Aruze Gaming and related vendor product pages are marketing pages; no public developer documentation or result-distribution protocol was found for Lucky Sic Bo.", "Industry", "Lucky Sic Bo", U_GGRASIA, "2016", "Product/interview pages", UNKNOWN, "Medium")

# ---- G. Interface ------------------------------------------------------------------------------------
ev("E090", "Diagram 8(a) shows the electronic player-terminal layout: jackpot values, time limit, win meter, bet meter, denomination, credit meter, results table, live feed of field area, Small | doubles | triples | any triple | doubles | Big, totals 4–17 with payouts, 15 two-dice combinations ('on each 2 die combination 1 wins 6'), single numbers ('1 to 1 on one die … 12 to 1 on three die'), chips, game rules, language, repeat bet, double bet, cancel, jackpot bet and jackpot bet cancel.", QLD, "Electronic", U_CGR_PDF, "2025-12-24", "Diagram 8(a), rule page 207", VERIFIED, "High", "Image saved: docs/evidence/cgr-diagram-8a-player-terminal.png.")
ev("E091", "The NSW Diagram A for the Aruze terminal shows a live window onto the dice tumbler, results (history) window, extra-bet jackpot button, round-bonus window, bet-time indicator, win meter, bet meter, denomination indicator, credit meter, message board, chips, game rules, double bet, repeat bet, cancel and jackpot bet cancel.", SYD, "Aruze Sic Bo ETG", U_SYD, "2016-06-02", "Diagram A (PDF page 15)", VERIFIED, "High", "Different venue; same product family.")
ev("E092", "Winning positions are illuminated (table: Sch 8 s3(2); guides: 'winning bets are illuminated on the table').", "Queensland; Gold Coast; Brisbane", "Table", U_BNE_GUIDE, "2025-06", "Guide page 2; Sch 8 s3", VERIFIED, "High")
ev("E093", "Chip denominations on Star Queensland terminals.", "Gold Coast and Brisbane", "Electronic", U_CGR_PDF, "n/a", "Diagram 8(a) shows a 'CHIPS' bar without values", UNKNOWN, "High", "NSW Diagram A shows chips that appear to read 1, 5, 10, 25, 100 (image is low-resolution): PROVISIONAL for NSW only.")
ev("E094", "Settlement animations, round transitions, error/cancel presentation and Lucky Sic Bo bonus presentation: no official photographs, manufacturer videos, brochures or user manuals were found beyond the regulatory diagrams.", "Gold Coast and Brisbane", "Electronic", U_GC_LUCKY, "n/a", "No source", UNKNOWN, "Medium", "Videos cannot be reliably interpreted without viewing; none located.")

# ---- H. Own verification ----------------------------------------------------------------------------------
ev("E100", "Exhaustive enumeration of all 216 ordered outcomes (exact fractions, Python) reproduces every probability, RTP and house-edge figure in the report; sum distribution 1,3,6,10,15,21,25,27,27,25,21,15,10,6,3,1.", "n/a", "All", "research/verification/math_verification.md", "2026-11-30", "§1", VERIFIED, "High", "Independent of the application code.")
ev("E101", "The application's Monte Carlo (1,000,000 sessions × 7 cases, fixed seed) agrees with exact dynamic-programming results on 35 comparisons (largest |z| = 1.10).", "n/a", "All", "research/verification/math_verification.md", "2026-11-30", "§5", VERIFIED, "High")

EVIDENCE = E

# ------------------------------------------------------------------------------------------------------
def bet(value, cls, evidence, note=None):
    d = {"value": value, "classification": cls, "evidence": evidence}
    if note: d["note"] = note
    return d

def table_payouts(cls_main, evs):
    return {
        "small": bet(1, cls_main, evs), "big": bet(1, cls_main, evs),
        "specific_triple": bet(180, cls_main, evs), "any_triple": bet(31, cls_main, evs), "specific_double": bet(11, cls_main, evs),
        "totals": {str(t): bet(o, cls_main, evs) for t, o in {4: 62, 5: 31, 6: 18, 7: 12, 8: 8, 9: 7, 10: 6, 11: 6, 12: 7, 13: 8, 14: 12, 15: 18, 16: 31, 17: 62}.items()},
        "two_dice_combination": bet(6, cls_main, evs),
        "single_number": {"one_die": bet(1, cls_main, evs), "two_dice": bet(2, cls_main, evs), "three_dice": bet(12, cls_main, evs)},
        "odd": bet(None, UNKNOWN, ["E036"], "Not listed in the venue guide."), "even": bet(None, UNKNOWN, ["E036"], "Not listed in the venue guide."),
        "four_number_combination": bet(None, UNKNOWN, ["E036"], "Not listed in the venue guide."),
    }

def electronic_payouts(triple, double, cls_td, evs_td):
    p = table_payouts(PROVISIONAL, ["E060", "E061"])
    p["specific_triple"] = bet(triple, cls_td, evs_td); p["specific_double"] = bet(double, cls_td, evs_td)
    p["odd"] = bet(None, VERIFIED, ["E006"], "Not offered on electronic Sic Bo (Sch 8(a) s4).")
    p["even"] = bet(None, VERIFIED, ["E006"], "Not offered on electronic Sic Bo (Sch 8(a) s4).")
    p["four_number_combination"] = bet(None, VERIFIED, ["E006"], "Not offered on electronic Sic Bo (Sch 8(a) s4).")
    return p

def common_rules(triple_double_cls, triple_double_ev):
    return {
        "triples_lose": {"big": bet(True, VERIFIED, ["E004"]), "small": bet(True, VERIFIED, ["E004"])},
        "totals_win_on_triples": bet(True, VERIFIED, ["E004"]),
        "triple_wins_specific_double": bet(True, triple_double_cls, triple_double_ev),
        "two_dice_combination_wins": bet("both numbers appear on the dice (pays once)", CORROBORATED, ["E005", "E052"]),
        "payouts_are_net_profit_odds": bet(True, VERIFIED, ["E005", "E031"], "'Pays N to 1' = N units profit plus the stake returned."),
    }

def timing_block(shooter=False):
    t = {
        "wagering_period_seconds": bet(None, UNKNOWN, ["E070"]), "countdown_displayed": bet(True, VERIFIED, ["E012"]) if shooter else bet(None, UNKNOWN, ["E012"]),
        "betting_cutoff_rule": bet("no wager placed, changed or withdrawn after 'no more bets'", VERIFIED, ["E012"]),
        "shooter_window_seconds": bet(10, VERIFIED, ["E008", "E052"]) if shooter else bet(None, UNKNOWN, ["E008"]),
        "dice_tumble_seconds": bet(None, UNKNOWN, ["E073"]), "result_announcement_delay_seconds": bet(None, UNKNOWN, ["E073"]),
        "settlement_delay_seconds": bet(None, UNKNOWN, ["E073"]), "delay_before_next_round_seconds": bet(None, UNKNOWN, ["E073"]),
        "average_round_duration_seconds": bet(None, UNKNOWN, ["E073"]),
    }
    return t

def restrictions():
    return {
        "minimum_wager_per_position": bet(None, UNKNOWN, ["E071", "E013"], "Set per table/terminal by the operator and shown on signage/terminal."),
        "maximum_wager_per_position": bet(None, UNKNOWN, ["E071", "E013"]),
        "maximum_total_round_wager": bet(None, UNKNOWN, ["E071"]),
        "chip_denominations": bet(None, UNKNOWN, ["E093"]),
    }

def void_rules():
    return {"no_spin_or_cocked_dice": bet("round void; wagers returned; dice re-tumbled", CORROBORATED, ["E010", "E052", "E053", "E063"]),
            "malfunction": bet("operator recalculates on the actual outcome, or voids wagers it cannot confirm", VERIFIED, ["E015", "E052"])}

GAMES = [
    {
        "id": "star-goldcoast-sic-bo-table", "version": "1.0 (guide dated 2025-06)", "verified_on": ACCESSED,
        "casino": GC, "variant": "Sic-bo with an automatic tumbler (dealer table)", "kind": "venue_verified_table",
        "overall_classification": VERIFIED, "confidence": "High",
        "manufacturer": {"value": None, "classification": UNKNOWN, "evidence": ["E056"]},
        "equipment": {"dice": bet("3 physical dice in an automatic tumbler", VERIFIED, ["E031", "E018"]), "terminals": bet("table may also be played on an Electronic Terminal (separate game)", VERIFIED, ["E035"])},
        "sources": ["E031", "E033", "E034", "E036"],
        "positions_offered": ["small", "big", "specific_triple", "any_triple", "specific_double", "totals_4_to_17", "two_dice_combination", "single_number"],
        "positions_not_listed": ["odd", "even", "four_number_combination"],
        "payouts": table_payouts(VERIFIED, ["E031", "E033"]),
        "settlement_rules": common_rules(CORROBORATED, ["E033", "E062"]),
        "multipliers": bet(None, UNKNOWN, ["E058"], "No multiplier mechanic appears in the guide."),
        "betting_restrictions": restrictions(), "round_timing": timing_block(), "void_rules": void_rules(),
        "known_limits_of_evidence": ["Applies to the dealer table described in the guide, not to electronic terminals.", "Guide is a marketing/how-to document dated 2025-06; the Casino Gaming Rule governs in a dispute."],
    },
    {
        "id": "star-brisbane-sic-bo-table", "version": "1.0 (guide dated 2025-06)", "verified_on": ACCESSED,
        "casino": BNE, "variant": "Sic-bo with an automatic tumbler (dealer table)", "kind": "venue_verified_table",
        "overall_classification": VERIFIED, "confidence": "High",
        "manufacturer": {"value": None, "classification": UNKNOWN, "evidence": ["E055"]},
        "equipment": {"dice": bet("3 physical dice in an automatic tumbler", VERIFIED, ["E032", "E018"]), "terminals": bet("table may also be played on an Electronic Terminal (separate game)", VERIFIED, ["E035"])},
        "sources": ["E032", "E033", "E034", "E036"],
        "positions_offered": ["small", "big", "specific_triple", "any_triple", "specific_double", "totals_4_to_17", "two_dice_combination", "single_number"],
        "positions_not_listed": ["odd", "even", "four_number_combination"],
        "payouts": table_payouts(VERIFIED, ["E032", "E033"]),
        "settlement_rules": common_rules(CORROBORATED, ["E033", "E062"]),
        "multipliers": bet(None, UNKNOWN, ["E058"]),
        "betting_restrictions": restrictions(), "round_timing": timing_block(), "void_rules": void_rules(),
        "known_limits_of_evidence": ["Brisbane's guide is textually identical to Gold Coast's apart from branding; pay-table identity at both venues is verified by each venue's own document."],
    },
    {
        "id": "star-goldcoast-lucky-sic-bo", "version": "0.1 (provisional)", "verified_on": ACCESSED,
        "casino": GC, "variant": "Lucky Sic Bo (electronic table game, shooter format)", "kind": "venue_electronic",
        "overall_classification": PROVISIONAL, "confidence": "Medium",
        "manufacturer": {"value": "Aruze Gaming (Aruze Gaming Australia Pty Ltd)", "classification": PROVISIONAL, "evidence": ["E050", "E051", "E052", "E054"], "note": "Trade name and shooter-button feature match the Aruze product; no document names Aruze at The Star Gold Coast."},
        "equipment": {"dice": bet("physical dice in an automated tumbler read by sensors (Aruze design)", PROVISIONAL, ["E038", "E052", "E053", "E075"]),
                      "terminals_share_one_result": bet(True, CORROBORATED, ["E074"]),
                      "shooter": bet("players take turns pressing the shooter button", VERIFIED, ["E037", "E008"]),
                      "hardware_model": {"value": None, "classification": UNKNOWN, "evidence": ["E056"]}, "software_version": {"value": None, "classification": UNKNOWN, "evidence": ["E056"]},
                      "installation_date": {"value": None, "classification": UNKNOWN, "evidence": ["E056"]}},
        "sources": ["E037", "E006", "E052", "E053", "E060", "E061"],
        "positions_offered": ["small", "big", "specific_triple", "any_triple", "specific_double", "totals_4_to_17", "two_dice_combination", "single_number"],
        "positions_not_listed": ["odd", "even", "four_number_combination"],
        "payouts": electronic_payouts(190, 12, PROVISIONAL, ["E006", "E052", "E053", "E060", "E061"]),
        "payout_alternative": {"note": "If the terminal follows the Schedule 8(a) diagram or the table guide instead", "specific_triple": 180, "specific_double": 11, "classification": CONTRADICTED, "evidence": ["E007", "E031"]},
        "settlement_rules": common_rules(CORROBORATED, ["E052", "E062"]),
        "multipliers": bet(None, UNKNOWN, ["E058"], "Random multipliers are not documented for Lucky Sic Bo; they exist in Aruze's Dragon Sic Bo (Macau) only."),
        "jackpot_or_bonus": bet("optional jackpot wager / round bonus may exist; parameters unknown", PROVISIONAL, ["E009", "E059"]),
        "betting_restrictions": restrictions(), "round_timing": timing_block(shooter=True), "void_rules": void_rules(),
        "known_limits_of_evidence": ["Pay table is inferred from the operative Queensland rule and three comparators; no Gold Coast document prints it.", "Supplier identification is inferential."],
    },
    {
        "id": "star-goldcoast-electronic-sic-bo", "version": "0.1 (pay table contested)", "verified_on": ACCESSED,
        "casino": GC, "variant": "Electronic Sic Bo (player terminal, Schedule 8(a))", "kind": "venue_electronic",
        "overall_classification": PROVISIONAL, "confidence": "Low",
        "manufacturer": {"value": None, "classification": UNKNOWN, "evidence": ["E056"]},
        "equipment": {"existence": bet("Sic Bo can be played on an electronic terminal", VERIFIED, ["E035"])},
        "sources": ["E035", "E006", "E007"],
        "positions_offered": ["small", "big", "specific_triple", "any_triple", "specific_double", "totals_4_to_17", "two_dice_combination", "single_number"],
        "positions_not_listed": ["odd", "even", "four_number_combination"],
        "payouts": electronic_payouts(190, 12, CONTRADICTED, ["E006", "E007"]),
        "payout_alternative": {"note": "Schedule 8(a) Diagram 8(a) and the Gold Coast guide print 180/11", "specific_triple": 180, "specific_double": 11, "classification": CONTRADICTED, "evidence": ["E007"]},
        "settlement_rules": common_rules(CORROBORATED, ["E062"]),
        "multipliers": bet(None, UNKNOWN, ["E058"]),
        "betting_restrictions": restrictions(), "round_timing": timing_block(), "void_rules": void_rules(),
        "known_limits_of_evidence": ["Existence at the venue is verified only by the guide's one sentence; terminal identity, pay table and limits are unknown."],
    },
    {
        "id": "star-brisbane-electronic-sic-bo", "version": "0.1 (existence only)", "verified_on": ACCESSED,
        "casino": BNE, "variant": "Electronic Sic Bo (player terminal)", "kind": "venue_electronic",
        "overall_classification": PROVISIONAL, "confidence": "Low",
        "manufacturer": {"value": None, "classification": UNKNOWN, "evidence": ["E055"]},
        "equipment": {"existence": bet("Sic Bo can be played on an electronic terminal", VERIFIED, ["E035"])},
        "sources": ["E035", "E006", "E007"],
        "positions_offered": [], "positions_not_listed": [],
        "payouts": None,
        "payout_alternative": {"note": "Same contested Schedule 8(a) alternatives as the Gold Coast terminal", "classification": CONTRADICTED, "evidence": ["E006", "E007"]},
        "multipliers": bet(None, UNKNOWN, ["E058"]),
        "betting_restrictions": restrictions(), "round_timing": timing_block(), "void_rules": void_rules(),
        "known_limits_of_evidence": ["Not enough venue-specific evidence to publish a pay table."],
    },
]

REFERENCE_CONFIGS = [
    {"id": "qld-sch8-table-statutory", "role": "Queensland-approved (legally permitted), not venue-verified", "source": ["E001", "E003", "E005"], "classification": VERIFIED,
     "payouts": {"specific_triple": 180, "specific_double": 11, "any_triple": 31, "odd": 1, "even": 1, "four_number_combination": 7}, "positions_extra": ["odd", "even", "four_number_combination"]},
    {"id": "qld-sch8a-electronic-statutory-clause", "role": "Queensland-approved (legally permitted), operative text", "source": ["E006"], "classification": VERIFIED,
     "payouts": {"specific_triple": 190, "specific_double": 12, "any_triple": 31}, "positions_extra": []},
    {"id": "qld-sch8a-diagram-8a", "role": "Queensland regulator's own diagram — conflicts with its clause", "source": ["E007"], "classification": CONTRADICTED,
     "payouts": {"specific_triple": 180, "specific_double": 11, "any_triple": 31}, "positions_extra": []},
    {"id": "star-sydney-aruze-sic-bo-etg-2016", "role": "COMPARATOR — NSW, same operator group; NOT a Queensland configuration", "source": ["E052"], "classification": VERIFIED,
     "payouts": {"specific_triple": 190, "specific_double": 12, "any_triple": 31}, "positions_extra": []},
    {"id": "crown-melbourne-lucky-sic-bo-2025", "role": "COMPARATOR — Victoria; NOT a Queensland configuration", "source": ["E053"], "classification": VERIFIED,
     "payouts": {"specific_triple": 190, "specific_double": 12, "any_triple": 31}, "positions_extra": []},
]

def build_rules_json():
    return {
        "schema_version": "1.0.0", "generated": ACCESSED, "documentation": "See Queensland_Sic_Bo_Research_Report.pdf and Sic_Bo_Evidence_Register.csv",
        "conventions": {"payout_units": "net-profit odds N:1 (stake returned in addition)", "currency": "AUD", "unknown_values": "null with classification UNKNOWN — never invented",
                        "classification_legend": {VERIFIED: "supported by authoritative evidence", CORROBORATED: "supported by multiple credible sources", PROVISIONAL: "plausible, not independently confirmed", UNKNOWN: "insufficient evidence", CONTRADICTED: "conflicting evidence exists"},
                        "separation": "games[] are venue-specific; reference_configs[] are statutory or other-venue comparators and MUST NOT be treated as Star Queensland configurations"},
        "games": GAMES, "reference_configs": REFERENCE_CONFIGS,
        "evidence_ids_resolve_to": "Sic_Bo_Evidence_Register.csv (column Evidence ID)",
    }

def write_outputs():
    with open(os.path.join(ROOT, "Sic_Bo_Evidence_Register.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Evidence ID", "Claim", "Casino", "Game variant", "Source URL", "Publication date", "Access date", "Relevant section", "Evidence classification", "Confidence", "Notes"])
        for e in EVIDENCE:
            w.writerow([e["id"], e["claim"], e["casino"], e["game"], e["url"], e["published"], e["accessed"], e["section"], e["classification"], e["confidence"], e["notes"]])
    with open(os.path.join(ROOT, "sicbo_verified_rules.json"), "w", encoding="utf-8") as f:
        json.dump(build_rules_json(), f, indent=2, ensure_ascii=False)
    ids = {e["id"] for e in EVIDENCE}
    # integrity: every evidence id referenced in rules exists
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "evidence" or k == "sources" or k == "source":
                    for x in (v if isinstance(v, list) else [v]):
                        if isinstance(x, str) and x.startswith("E") and x not in ids: raise SystemExit(f"dangling evidence id {x}")
                walk(v)
        elif isinstance(o, list):
            for x in o: walk(x)
    walk(build_rules_json())
    print(f"evidence entries: {len(EVIDENCE)}; games: {len(GAMES)}; reference configs: {len(REFERENCE_CONFIGS)}")

if __name__ == "__main__":
    write_outputs()

