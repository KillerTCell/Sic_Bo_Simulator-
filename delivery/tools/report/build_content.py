#!/usr/bin/env python3
"""Builds final_report_content.json (shared by the PDF and DOCX builders). Facts come from the delivery files and test runs."""
import csv, json, os, collections
HERE = os.path.dirname(os.path.abspath(__file__)); DELIVERY = os.path.join(HERE, "..", "..")
rows = list(csv.reader(open(os.path.join(DELIVERY, "RESEARCH_TRACEABILITY_MATRIX.csv"), encoding="utf-8-sig")))
hdr, body = rows[0], rows[1:]
status_count = collections.Counter(r[-2] for r in body)
SC = {"Implemented and tested": "Impl. + tested", "Implemented with limitations": "Impl. w/ limits", "Not applicable": "N/A",
      "Blocked by unavailable evidence": "Blocked: evidence", "Blocked by unavailable authorised access": "Blocked: access", "Failed or incomplete": "Failed", "Planned": "Planned"}

B = []
def h1(t): B.append({"t": "h1", "text": t})
def h2(t): B.append({"t": "h2", "text": t})
def h3(t): B.append({"t": "h3", "text": t})
def p(t): B.append({"t": "p", "text": t})
def bl(*i): B.append({"t": "bullets", "items": list(i)})
def tb(header, rws, widths=None, cap=None, font=8.5):
    d = {"t": "table", "header": header, "rows": rws, "font": font}
    if widths: d["widths"] = widths
    if cap: d["caption"] = cap
    B.append(d)
def fig(path, cap, w=6.3): B.append({"t": "figure", "path": path, "caption": cap, "width_in": w})
def co(kind, t): B.append({"t": "callout", "kind": kind, "text": t})
def kv(title, r): B.append({"t": "kv", "title": title, "rows": r})

h1("1. Executive summary")
p("This report documents the final, research-based edition of the **Sic Bo Simulator**: a local web application that simulates Sic Bo with **virtual money only**, using the rules and pay tables of The Star Gold Coast and The Star Brisbane **as far as public evidence allows**. It was produced by auditing the earlier application against six research deliverables, implementing the differences, and testing the result.")
kv("Result at a glance", [
    ("Build", "Type-check clean; production build succeeds (JS 371 kB / 107 kB gzip, worker 44 kB)."),
    ("Unit tests", "165 passed, 0 failed (6 files)."),
    ("Browser tests", "87 passed, 0 failed, 0 flaky (Playwright, Microsoft Edge; five viewport sizes)."),
    ("Exhaustive maths", "Every offered position × all 216 outcomes × every playable profile (7) checked against an independent oracle."),
    ("Dependencies", "npm audit: 0 vulnerabilities. No network requests at runtime. Strict Content-Security-Policy."),
    ("Real money", "None. No deposits, withdrawals, payments, accounts or cash-out exist."),
    ("Research traceability", f"46 findings: {status_count['Implemented and tested']} implemented and tested, {status_count['Implemented with limitations']} implemented with limitations, {status_count['Blocked by unavailable evidence']} blocked by unavailable evidence, {status_count['Blocked by unavailable authorised access']} blocked by unavailable authorised access, {status_count['Not applicable']} not applicable, 0 failed or incomplete."),
])
co("warning", "**The application is not identical to any casino terminal and no accuracy percentage is claimed.** The two dealer-table pay tables are VERIFIED from each venue's own guide. The electronic Lucky Sic Bo pay table is PROVISIONAL (inferred, not printed by the venue). Chip values, betting limits, the betting-window length, jackpot/bonus mechanics and the terminal's exact screen layout are unpublished. Verified live results are unavailable because no authorised feed exists.")

h1("2. Scope, authority and constraints")
bl("**Authorised:** file system, terminal, browser, Node/npm, Python, Playwright, dependency installation, and ordinary technical decisions.",
   "**Not done, by instruction:** no paid services purchased, no private casino infrastructure accessed, no authentication bypassed, no public deployment, and no real-money functionality introduced.",
   "**Inputs:** the six research files (research report, evidence register of 67 entries, verified rules JSON, API investigation, application improvement plan, verification data). All six were read and cross-referenced.",
   "**Preserved:** correct existing functionality (settlement, sessions, Strategy Lab, importers). The application was extended, not rebuilt.")

h1("3. What the research changed")
p("The research corrected several earlier assumptions. Each one was traced to evidence IDs and implemented:")
bl("**Both venues publish the dealer-table pay table.** Each venue's own how-to-play guide (page 2, dated 2025-06) prints 180:1 for a specific triple and 11:1 for a specific double. The Gold Coast and Brisbane profiles are therefore separate and VERIFIED.",
   "**Brisbane does publish a Sic Bo guide** (an earlier statement that it did not was wrong). Its electronic offering still cannot be verified, so that profile is listed as unavailable with the reason.",
   "**Neither venue lists Odd/Even or four-number bets.** They exist only in the statutory *Queensland rules simulation* profile.",
   "**The statute contradicts itself:** Schedule 8(a) clause 6 says 190:1 / 12:1 but Diagram 8(a) and the venue guides print 180:1 / 11:1. The conflict is displayed wherever it matters, and both readings can be played as clearly labelled simulations.",
   "**A triple wins on its specific double** (corroborated); a no-spin round returns wagers.")
tb(["Profile", "Classification", "Triple / double", "Notes"], [
    ["Gold Coast — Sic Bo (dealer table)", "VERIFIED", "180:1 / 11:1", "Default profile; 50 positions"],
    ["Brisbane — Sic Bo (dealer table)", "VERIFIED", "180:1 / 11:1", "Own guide and evidence IDs"],
    ["Gold Coast — Lucky Sic Bo (electronic shooter)", "PROVISIONAL", "190:1 / 12:1", "Inferred; supplier Aruze PROVISIONAL; shooter 10 s"],
    ["Gold Coast — Electronic Sic Bo (terminal)", "PROVISIONAL", "190:1 / 12:1", "Pay table contested"],
    ["Brisbane — Electronic Sic Bo (terminal)", "unavailable", "—", "No venue evidence; reason shown"],
    ["Qld rules simulation — Sch 8(a) clause", "VERIFIED (statute)", "190:1 / 12:1", "Not a claim about any casino"],
    ["Qld rules simulation — Diagram 8(a)", "CONTRADICTED", "180:1 / 11:1", "Shown because the statute contradicts itself"],
    ["Qld rules simulation — Sch 8 table", "VERIFIED (statute)", "180:1 / 11:1", "Adds Odd/Even and four-number (56 positions)"]],
   [0.31, 0.15, 0.14, 0.40], "Table 1. Selectable casino and game-variant profiles. Unknown values stay UNKNOWN; no Lucky Sic Bo multipliers or bonuses were invented.", 8.2)
fig("figures/f_brisbane_setup.png", "Figure 1. Session setup (Brisbane dealer table): casino, variant and result source are chosen first; the profile summary shows classification badges, limits and evidence IDs. Real screenshot, 1440×900.", 5.0)
fig("figures/f_lucky_setup.png", "Figure 2. Gold Coast Lucky Sic Bo: the PROVISIONAL badge, the inferred pay table and the source conflict are shown before the session starts. Real screenshot, 1440×900.", 5.0)

h1("4. Mathematical engine")
p("Every profile is compiled once into a table of net multipliers (`Int16Array[position × 216 + outcome]`). Settlement, probability tables, the exact session solver and the Monte Carlo all read that one table, so they cannot disagree. Money is integer cents. Each position reports winning outcomes, exact probability, fair odds, actual payout, expected value, RTP, house edge, standard deviation/variance and net and gross return.")
tb(["Position", "Winning outcomes /216", "Net odds", "House edge"], [
    ["Small / Big", "105", "1:1", "2.78%"], ["Any Triple", "6", "31:1", "11.11%"], ["Specific triple", "1", "180:1 / 190:1", "16.20% / 11.57%"],
    ["Specific double", "16", "11:1 / 12:1", "11.11% / 3.70%"], ["Total 4 or 17", "3", "62:1", "12.50%"], ["Total 7 or 14", "15", "12:1", "9.72%"],
    ["Total 9 or 12", "25", "7:1", "7.41%"], ["Two-dice combination", "30", "6:1", "2.78%"], ["Single number", "75 / 15 / 1", "1:1 / 2:1 / 12:1", "3.70%"]],
   [0.34, 0.24, 0.22, 0.20], "Table 2. Selected exact figures (venue tables use 180/11; the provisional electronic profiles use 190/12).", 8.5)
tb(["Check", "Result"], [
    ["All 216 outcomes × every offered position × 7 playable profiles vs independent oracle", "Pass (0 mismatches)"],
    ["A$1 on a specific triple at 180:1 returns", "A$181"],
    ["Five A$1 triples, one hits (180:1 profiles)", "net A$176"],
    ["Six A$1 triples, one hits (180:1 profiles)", "net A$175"],
    ["Exact session maths vs independent Python (five triples, A$100, 100 rounds)", "mean A$64.49; P(profit) 18.707%; P(exhausted) 81.293% — equal"],
    ["Monte Carlo vs exact (flat plans)", "within 4 standard errors; Lab \\|z\\| < 4 on all four metrics"],
    ["RNG battery (13 test families, two-tailed) and 3 negative controls", "Pass; defective generators rejected (p ≈ 0)"]],
   [0.62, 0.38], "Table 3. Mathematical validation (details in MATHEMATICAL_VALIDATION_REPORT.md).", 8.5)
p("The worked examples are asserted only for verified-payout profiles. Under the provisional 190:1 profiles the same plays return A$191 / A$186 / A$185 and are not presented as venue facts.")

h1("5. Result sources and API status")
tb(["Mode", "Status", "Behaviour"], [
    ["Simulated Results", "Available", "Web Crypto dice, drawn only after bets lock; labelled SIMULATED RESULTS"],
    ["Historical Replay", "Available", "User-supplied CSV/JSON, validated, labelled user-supplied"],
    ["Manual Results", "Available", "Dice typed by the user; retrospective results are never shown as prospective"],
    ["Verified Live Results", "**Unavailable**", "Disabled with an explanation; never substituted silently"]],
   [0.25, 0.17, 0.58], "Table 4. The four result sources. The active source is always displayed.", 8.5)
p("No official public API, WebSocket/SSE feed, licensed data service, dataset or research programme for Sic Bo results at either venue was found (E080, E084, E085); third-party \"live Sic Bo\" trackers cover unrelated online games and are not used. A provider-agnostic safety guard exists for a future authorised feed but has only ever been exercised with mocked events. See API_INTEGRATION_STATUS.md.")

h1("6. The application")
p("The play screen follows the terminal elements documented in the evidence: meters (round, time limit, credit, bet, available, win, total wagered, previous round), a message board, a results strip, a tumbler window, the betting board with the payout on every position, chips, and Confirm / Undo / Clear / Repeat Previous / Double Bet / Game Rules / End Session. Winning positions are highlighted. Artwork is original; the exact terminal layout is only partly documented, so this is an approximation, not a replica.")
fig("figures/f_play_1920.png", "Figure 3. Play screen with chips placed (1920×1080, real screenshot).", 5.8)
fig("figures/f_play_settled_1440.png", "Figure 4. After settlement: dice, total, result strip, winning position highlighted, previous-round meters (1440×900).", 5.0)
fig("figures/f_lucky_shooter.png", "Figure 5. Shooter step in Lucky Sic Bo: bets locked, dice hidden until Shoot (or automatic after 10 s) (1440×900).", 4.8)
fig("figures/f_game_rules.png", "Figure 6. Game Rules dialog: provenance, pay table, what is and is not modelled (1440×900).", 5.0)
h2("Bankroll and session management")
bl("Default A$100 virtual balance, configurable; no negative balance, no credit or top-up; chips placed against the available balance only.",
   "No duplicate deductions or payouts (tested by property tests over random play); wagers are locked after Confirm and cannot be changed, withdrawn or added to.",
   "A session ends only by an explicit End Session or when the next required stake cannot be funded; a final report is shown and the session is kept in History.",
   "\"Virtual money — no monetary value\" is displayed on the play screen, in the header and in the footer.")
fig("figures/f_report.png", "Figure 7. Final session report (1440×900).", 4.4)
h2("Strategy Lab")
p("The Lab runs the same engine for 1,000 / 10,000 / 100,000 / 1,000,000 sessions in Web Workers with progress and cancel (the page stays responsive). It reports average and median ending bankroll, expected loss, P(finishing profitably), P(at least one winning round), P(bankroll exhausted), drawdown, turnover, standard deviation and 95% confidence intervals, and states that a profitable session is not positive expectation. Benchmark: 1,000,000 sessions × 100 rounds in 2.1–3.2 s single-threaded, heap ≤ 37 MB.")
fig("figures/f_lab_results.png", "Figure 8. Strategy Lab results with confidence intervals, the exact-expectation note and charts (1440×900).", 4.6)
h2("Analytics")
p("The Probability page offers exact tables for every profile, a house-edge comparison across profiles, the dice-sum distribution, all 216 outcomes, calculators, an **exact bankroll-exhaustion calculator**, observed-versus-expected frequencies (each data source kept separate, with sample size and chi-square tests), bankroll performance, and CSV/JSON export. It contains no hot/cold or \"due\" predictions.")
fig("figures/f_analytics_top.png", "Figure 9. Probability page: exact probabilities, payouts and house edge per position (1280×800).", 4.4)
fig("figures/f_analytics_exact.png", "Figure 10. Exact bankroll-exhaustion calculator and the start of the observed-versus-expected panel (1280×800).", 5.0)
fig("figures/f_rules.png", "Figure 11. Rules & Sources: profile inspector and filterable evidence register (1440×900).", 4.6)
B.append({"t": "pagebreak"})
h2("Responsive layouts")
fig("figures/f_narrow.png", "Figure 12. The play screen at 768×1024 (left) and 390×844 (right). All five required sizes — 1920×1080, 1440×900, 1280×800, 768×1024, 390×844 — are tested for horizontal overflow and console errors.", 4.4)

h1("7. Testing")
tb(["Suite", "Tests", "Result"], [
    ["Unit / property / statistical (Vitest, fast-check)", "165", "165 passed"], ["Browser — play, venue profiles, terminal behaviours", "34", "all passed"],
    ["Browser — analytics, Lab, data, pages", "33", "all passed"], ["Browser — security and imports", "15", "all passed"], ["Browser — five viewports", "5", "all passed"],
    ["Total browser", "87", "87 passed, 0 flaky"]],
   [0.58, 0.14, 0.28], "Table 5. Final results (npm test; npm run test:e2e). Full detail: TEST_REPORT.md.", 8.5)
h3("Defects found by this phase's testing and fixed")
tb(["Defect", "Found by"], [
    ["Betting countdown reached zero with chips down but never locked the bets (stale timer closure)", "venue e2e test"],
    ["Probability page overflowed 1280 px by 33 px (long statistic text could not wrap)", "viewport test"],
    ["Setup dropdown text clipped; chip marker covered the number on small cells at 390 px", "screenshot inspection"],
    ["Imported strategy was saved but not selected; import validated only the top-level shape", "security e2e test"],
    ["Session-report chart axis showed float noise (0.6000000000000001)", "screenshot inspection"],
    ["Outdated and duplicated explanatory text", "screenshot inspection"],
    ["Dev-tooling dependency advisories (vitest 2 / esbuild / tinypool)", "npm audit — upgraded; 0 findings"]],
   [0.72, 0.28], "Table 6. Every defect was fixed and covered by a regression test where practical.", 8.5)
h3("Security and performance")
bl("No network requests at runtime (observed in tests); strict Content-Security-Policy on the production build (no `unsafe-eval`; `connect-src 'self'`).",
   "No `eval`, `innerHTML` or `dangerouslySetInnerHTML`; markup in imported names renders as text. Imported CSV/JSON and strategy files are validated (size, shape, known positions, whole positive cents, progression limits).",
   "No credentials, keys or tokens exist in the project; `.env.example` documents that none are needed. No payment, deposit, withdrawal, card or password controls exist (asserted).",
   "Console is asserted error-free on every page and flow.")

h1("8. Known limitations and incomplete features")
p("Every item below is also disclosed in the application. None is a failed or incomplete implementation; each is blocked by missing evidence or access, or is a stated scope boundary.")
tb(["Limitation", "Why", "Status"], [
    ["Lucky Sic Bo / electronic pay table is inferred (190:1 / 12:1)", "No venue document prints it", "Blocked by unavailable evidence"],
    ["Hardware model, software version, install date", "No public source", "Blocked by unavailable evidence"],
    ["Jackpot and bonus multipliers not modelled", "Parameters unpublished (E009, E058, E059)", "Blocked by unavailable evidence"],
    ["Brisbane electronic Sic Bo not playable", "Offering cannot be verified", "Blocked by unavailable evidence"],
    ["Chip values, limits, betting-window length are configurable defaults", "Unpublished (E070, E071, E093)", "Implemented with limitations"],
    ["Verified Live Results unavailable", "No authorised feed exists", "Blocked by unavailable authorised access"],
    ["Terminal layout is an approximation; single virtual terminal", "Only partly documented; shared tumbler out of scope", "Implemented with limitations"],
    ["RNG: no spectral/NIST/Dieharder tests", "Not implemented; passing tests prove nothing about randomness", "Implemented with limitations"],
    ["Lab runs need the local server (worker file fetched at run start)", "No service worker", "Scope boundary"],
    ["Firefox/Safari untested; no screen-reader audit; DOCX not opened in Word", "Environment", "Not tested"]],
   [0.42, 0.34, 0.24], "Table 7. See KNOWN_LIMITATIONS.md for the full list.", 8.2)

h1("9. Running the application")
tb(["Purpose", "Command"], [
    ["One-click (Windows)", "delivery\\START_SICBO.bat  →  http://localhost:4173"], ["Install", "npm install"], ["Development", "npm run dev  →  http://localhost:5173"],
    ["Production build / server", "npm run build   then   npm run preview  →  http://localhost:4173"], ["Unit tests", "npm test"],
    ["Browser tests", "npm run test:e2e"], ["Authorised-API mode", "Not available (no feed exists)"], ["No-API mode", "The only mode; no environment variables required"]],
   [0.30, 0.70], "Table 8. Startup instructions.", 8.5)

h1("10. Deliverables")
tb(["File", "Purpose"], [
    ["FINAL_PRODUCT_REPORT.pdf / .docx", "This report"], ["README.md", "Overview and startup"], ["CHANGELOG.md", "What changed"], ["TEST_REPORT.md", "Test results"],
    ["KNOWN_LIMITATIONS.md", "What is not done and why"], ["API_INTEGRATION_STATUS.md", "Live-feed investigation outcome"],
    ["RESEARCH_TRACEABILITY_MATRIX.csv", "46 findings → implementation → status"], ["MATHEMATICAL_VALIDATION_REPORT.md", "Maths verification"],
    [".env.example", "Documents that no environment variables are needed"], ["START_SICBO.bat", "One-click start"], ["screenshots/", "80 real screenshots at five viewport sizes"]],
   [0.40, 0.60], "Table 9. Contents of the delivery folder.", 8.5)

h1("11. Appendix — research traceability summary")
p("Full columns (existing behaviour, required behaviour, affected files, testing) are in RESEARCH_TRACEABILITY_MATRIX.csv.")
tb(["ID", "Research finding", "Evidence", "Status"], [[r[0], r[1], r[2], SC.get(r[-2], r[-2])] for r in body], [0.06, 0.58, 0.14, 0.22], "Table A1. Completion status of every research finding.", 7.4)

meta = {"title": "Sic Bo Simulator — Final Product Report", "subtitle": "Research-based implementation for The Star Gold Coast and The Star Brisbane rules — virtual money only",
        "date": "1 December 2026", "status": "Delivered; limitations disclosed", "sections": [b["text"] for b in B if b["t"] == "h1"],
        "cover_lines": ["Research-based virtual-money simulator for The Star Gold Coast", "and The Star Brisbane Sic Bo — implementation, testing and limitations"],
        "info": [["Date", "1 December 2026"], ["Scope", "The Star Gold Coast and The Star Brisbane Sic Bo rules (virtual money only)"],
                 ["Verification", "165 unit tests and 87 browser tests passing; 0 npm audit findings"],
                 ["Companion files", "README.md · TEST_REPORT.md · KNOWN_LIMITATIONS.md · API_INTEGRATION_STATUS.md · RESEARCH_TRACEABILITY_MATRIX.csv"]],
        "disclaimer": "Educational research tool using virtual money only. It is not gambling advice or an endorsement of gambling, contains no credentials, and is not affiliated with The Star or any casino operator. It must not be described as identical to any casino terminal.",
        "evidence_count": 67}
json.dump({"meta": meta, "blocks": B}, open(os.path.join(HERE, "final_report_content.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("blocks", len(B))
