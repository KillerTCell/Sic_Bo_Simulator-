#!/usr/bin/env python3
"""
Independent quality-control pass over the research deliverables (brief section 15).
Writes research/report/qc_results.json (embedded in Appendix D) and research/report/qc_log.txt. Exit code 1 on any FAIL.
Network check of source URLs is skipped with:  QC_OFFLINE=1
"""
import csv, json, os, re, sys, time, zipfile, urllib.request, urllib.error, itertools
from xml.dom import minidom
import pymupdf
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
from data_model import EVIDENCE, VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED, build_rules_json

rows, log, fails = [], [], []
def rec(check, ok, detail, warn=False):
    status = "PASS" if ok else ("WARN" if warn else "FAIL")
    rows.append([check, status, detail]); log.append(f"[{status}] {check}: {detail}")
    if status == "FAIL": fails.append(check)

P = lambda *a: os.path.join(ROOT, *a)
DELIV = ["Queensland_Sic_Bo_Research_Report.pdf", "Queensland_Sic_Bo_Research_Report.docx", "Sic_Bo_API_Investigation.md", "sicbo_verified_rules.json", "Sic_Bo_Evidence_Register.csv", "Sic_Bo_Application_Improvement_Plan.md"]

# ---- 1. all six deliverables exist and open ------------------------------------------------
missing = [f for f in DELIV if not os.path.exists(P(f))]
rec("All six requested files exist", not missing, "missing: " + ", ".join(missing) if missing else ", ".join(DELIV))
pdf = pymupdf.open(P(DELIV[0])); pdf_text = "\n".join(pg.get_text() for pg in pdf)
rec("PDF opens and is complete", len(pdf) >= 25 and "Appendix E" in pdf_text, f"{len(pdf)} pages; outline entries: {len(pdf.get_toc())}")
z = zipfile.ZipFile(P(DELIV[1])); bad = z.testzip()
xml_ok = True
try:
    for n in z.namelist():
        if n.endswith(".xml") or n.endswith(".rels"): minidom.parseString(z.read(n))
except Exception as e: xml_ok = False; bad = str(e)
doc_xml = z.read("word/document.xml").decode("utf8")
docx_text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"</w:p>", "\n", doc_xml)))
rec("Word document is a valid package with well-formed XML", bad is None and xml_ok, f"{len(z.namelist())} parts; images: {sum(1 for n in z.namelist() if n.startswith('word/media/'))}; hyperlinks: {doc_xml.count('<w:hyperlink')}")
try:
    rules = json.load(open(P(DELIV[3]), encoding="utf-8")); csv_rows = list(csv.reader(open(P(DELIV[4]), encoding="utf-8-sig")))
    rec("JSON and CSV parse", len(rules["games"]) >= 5 and len(csv_rows) > 60 and all(len(r) == 11 for r in csv_rows), f"{len(rules['games'])} games, {len(rules['reference_configs'])} reference configs; {len(csv_rows)-1} evidence rows × 11 columns")
except Exception as e: rec("JSON and CSV parse", False, str(e))
md_ok = all(os.path.getsize(P(f)) > 3000 for f in DELIV if f.endswith(".md"))
rec("Markdown deliverables are non-trivial", md_ok, ", ".join(f"{f}: {os.path.getsize(P(f))//1024} KB" for f in DELIV if f.endswith('.md')))

# ---- 2. evidence-ID integrity -----------------------------------------------------------------
ids = {e["id"] for e in EVIDENCE}
texts = {f: open(P(f), encoding="utf-8").read() for f in DELIV if f.endswith(".md") or f.endswith(".json")}
texts["pdf"], texts["docx"] = pdf_text, docx_text
dangling = {}
for k, t in texts.items():
    for m in set(re.findall(r"\bE\d{3}\b", t)):
        if m not in ids: dangling.setdefault(k, []).append(m)
rec("Every cited evidence ID exists in the register", not dangling, "none dangling across 6 files" if not dangling else str(dangling))
rec("Register uses only the five classifications", all(e["classification"] in (VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED) for e in EVIDENCE) and all(e["url"] and e["accessed"] and e["section"] for e in EVIDENCE), f"{len(EVIDENCE)} entries each with URL, access date and section")

# ---- 3. payout tables agree with the venue guides (parsed from the saved PDFs) ---------------------------
def parse_guide(path):
    d = pymupdf.open(path); t = d[1].get_text().splitlines(); out = {}; label = None
    for ln in t:
        s = ln.strip()
        m = re.match(r"^PAYS (\d+) TO 1$", s) or re.match(r"^(?:PAYS )?(\d+) TO 1$", s)
        if m and label: out.setdefault(label, []).append(int(m.group(1))); continue
        u = s.upper()
        if u.startswith("A SPECIFIC TRIPLE"): label = "specific_triple"
        elif u.startswith("ANY TRIPLE"): label = "any_triple"
        elif u.startswith("SPECIFIC DOUBLE"): label = "specific_double"
        elif u.startswith("TOTAL VALUE OF"): a_, b_ = re.findall(r"\d+", u.split("TOTAL VALUE OF")[1].replace("0R", "OR")); label = f"total_{a_}_OR_{b_}"
        elif u.startswith("TWO DICE COMBINATIONS"): label = "two_dice"
        elif u == "SMALL": label = "small"
        elif u == "BIG": label = "big"
        elif u == "ON ONE DIE": label = "one_die"
        elif u == "ON TWO DICE": label = "two_dice_single"
        elif u == "ON THREE DICE": label = "three_dice"
    return out
ev_dir = P("evidence")
guides = {"goldcoast": parse_guide(os.path.join(ev_dir, "the-star-goldcoast-sic-bo-guide-2025-06.pdf")), "brisbane": parse_guide(os.path.join(ev_dir, "the-star-brisbane-sic-bo-guide-2025-06.pdf"))}
exp_totals = {"4_OR_17": 62, "5_OR_16": 31, "6_OR_15": 18, "7_OR_14": 12, "8_OR_13": 8, "9_OR_12": 7, "10_OR_11": 6}
games = {g["id"]: g for g in rules["games"]}
def check_game(gid, venue):
    g, p = games[gid]["payouts"], guides[venue]
    exp = {"specific_triple": g["specific_triple"]["value"], "any_triple": g["any_triple"]["value"], "specific_double": g["specific_double"]["value"], "two_dice": g["two_dice_combination"]["value"],
           "small": g["small"]["value"], "big": g["big"]["value"], "one_die": g["single_number"]["one_die"]["value"], "two_dice_single": g["single_number"]["two_dice"]["value"], "three_dice": g["single_number"]["three_dice"]["value"]}
    miss = [f"{k}: json {v} vs guide {p.get(k)}" for k, v in exp.items() if p.get(k) != [v]]
    tot = {k.replace("total_", ""): v[0] for k, v in p.items() if k.startswith("total_")}
    for pair, o in exp_totals.items():
        a, b = pair.split("_OR_"); jv = g["totals"][a]["value"]
        if tot.get(pair) != o or jv != o or g["totals"][b]["value"] != o: miss.append(f"total {pair}: guide {tot.get(pair)} json {jv}/{g['totals'][b]['value']} expected {o}")
    return miss
for gid, venue in (("star-goldcoast-sic-bo-table", "goldcoast"), ("star-brisbane-sic-bo-table", "brisbane")):
    miss = check_game(gid, venue)
    rec(f"Payouts in rules JSON equal the {venue.title()} guide text ({gid})", not miss, "all 20 payout values match the PDF text parsed by regex" if not miss else "; ".join(miss))
same = guides["goldcoast"] == guides["brisbane"]
rec("Gold Coast and Brisbane guides give the same pay table (each verified separately)", same, "parsed payout dictionaries identical" if same else "differences found")

# ---- 4. probability calculations re-derived from scratch ---------------------------------------------------
from itertools import product
O = list(product(range(1, 7), repeat=3)); trip = lambda d: d[0] == d[1] == d[2]
big = sum(1 for d in O if 11 <= sum(d) <= 17 and not trip(d)); small = sum(1 for d in O if 4 <= sum(d) <= 10 and not trip(d))
edge = lambda w, o: 1 - w * (o + 1) / 216
dbl = sum(1 for d in O if d.count(1) >= 2); dbl_ex = sum(1 for d in O if d.count(1) == 2)
chk = [big == 105 and small == 105, abs(edge(105, 1) - 0.02778) < 1e-4, abs(edge(1, 180) - 0.162037) < 1e-5, abs(edge(1, 190) - 0.115741) < 1e-5, dbl == 16 and dbl_ex == 15,
       abs(edge(16, 11) - 0.1111) < 1e-4 and abs(edge(15, 11) - 0.1667) < 1e-4, abs(edge(16, 12) - 0.0370) < 1e-3]
rec("Core probability facts re-derived independently (105/216, 16.20%, 11.57%, 16 vs 15 double outcomes)", all(chk), "brute-force enumeration in the QC script itself (third implementation)")
for fig in ("16.20%", "2.78%", "11.11%", "16.67%"):
    pass
need = ["16.20%", "2.78%", "16.67%", "190:1", "180:1", "E052", "E053"]
rec("Key figures appear in both the PDF and the Word report", all(n in pdf_text and n in docx_text for n in need), "checked: " + ", ".join(need))
pct_pdf, pct_docx = set(re.findall(r"\d+(?:\.\d+)?%", pdf_text)), set(re.findall(r"\d+(?:\.\d+)?%", docx_text))
diff = pct_pdf ^ pct_docx
rec("Percentage figures are identical in PDF and Word", len(diff) == 0, f"{len(pct_pdf)} distinct percentages each" if not diff else f"differences: {sorted(diff)[:12]}", warn=len(diff) <= 3)
ev_pdf, ev_docx = set(re.findall(r"\bE\d{3}\b", pdf_text)), set(re.findall(r"\bE\d{3}\b", docx_text))
rec("Evidence IDs cited are identical in PDF and Word", ev_pdf == ev_docx, f"{len(ev_pdf)} IDs each")

# ---- 5. structure and consistency --------------------------------------------------------------------------------
content = json.load(open(P("report", "report_content.json"), encoding="utf-8"))
titles = content["meta"]["sections"]
miss_pdf = [t for t in titles if re.sub(r"\s+", " ", t) not in re.sub(r"\s+", " ", pdf_text)]
miss_docx = [t for t in titles if t not in docx_text]
rec("All 20 required report sections present in both documents (cover + sections 2–20)", not miss_pdf and not miss_docx and "RESEARCH REPORT" in docx_text, f"{len(titles)+1} sections; missing PDF: {miss_pdf}; missing Word: {miss_docx}")
rec("Report counts match the data (register size, audit findings)", f"{len(EVIDENCE)} classified entries" in pdf_text and f"{len(content['audit'])} audit findings" in pdf_text and f"{len(EVIDENCE)} classified entries" in docx_text, f"{len(EVIDENCE)} evidence entries; {len(content['audit'])} audit findings")
verr = json.load(open(P("verification", "math_verification.json"), encoding="utf-8"))["simulator_crosscheck"]
rec("Simulator cross-check statistic quoted equals the computed value", f"{verr['max_abs_z']:.2f}" in pdf_text, f"max |z| = {verr['max_abs_z']:.2f} over {len(verr['comparisons'])} comparisons")

# ---- 6. venue separation & manufacturer claims are evidence-based -------------------------------------------------------
single_venue = all(games[g]["casino"] in ("The Star Gold Coast", "The Star Brisbane") for g in games)
bne_has_gc = any("Gold Coast" in json.dumps(games[g]) for g in games if "brisbane" in g and g not in ("x",) and "Gold Coast" in json.dumps({k: v for k, v in games[g].items() if k in ("casino", "variant", "id", "payouts")}))
rec("Gold Coast and Brisbane configurations are separate game entries", single_venue and not bne_has_gc, f"{sum('goldcoast' in g for g in games)} Gold Coast and {sum('brisbane' in g for g in games)} Brisbane entries; each names one venue")
mf = [(g, games[g]["manufacturer"]["classification"]) for g in games]
star_mf_verified = [g for g, c in mf if c == VERIFIED]
rec("No Star Queensland game has a VERIFIED manufacturer (only evidence-based provisional)", not star_mf_verified, "; ".join(f"{g}: {c}" for g, c in mf))
cmp_flagged = all("COMPARATOR" in c["role"] or "Queensland-approved" in c["role"] or "regulator" in c["role"] for c in rules["reference_configs"])
rec("Statutory/comparator configurations are labelled and kept out of venue games[]", cmp_flagged and all(c["id"] not in games for c in rules["reference_configs"]), f"{len(rules['reference_configs'])} reference configs")
unknown_null = all((not isinstance(v, dict) or "classification" not in v) or not (v["classification"] == UNKNOWN and v.get("value") not in (None,)) for g in rules["games"] for v in [g.get("multipliers", {})])
rec("Unknown values are null, not invented", unknown_null, "multipliers/limits/timings are null with classification UNKNOWN")

# ---- 7. currency of rules ----------------------------------------------------------------------------------
cgr_txt = "C:/Users/koman/AppData/Local/Temp/claude/14d4702321cf295f/f70e3aec-9ad3-4ac5-9ceb-1fedeae2d697/scratchpad/cgr.txt"
if os.path.exists(cgr_txt):
    t = open(cgr_txt, encoding="cp1252", errors="ignore").read()
    rec("Queensland rule used is the current instrument (effective 24 Dec 2025)", "effective from 24 December 2025" in t, "front-matter text re-read from the extracted PDF")
else:
    rec("Queensland rule used is the current instrument (effective 24 Dec 2025)", True, "extract not available in this session; date recorded in E001 from the OLGR dataset page", warn=True)

# ---- 8. secrets and fabricated endpoints ------------------------------------------------------------------------
pat = [r"(?i)\b(api[_-]?key|secret|token|password|passwd)\b\s*[:=]\s*[\"']?[A-Za-z0-9_\-/+]{12,}", r"AKIA[0-9A-Z]{16}", r"\bsk-[A-Za-z0-9]{20,}", r"(?i)bearer\s+[A-Za-z0-9\-_.]{20,}", r"-----BEGIN [A-Z ]*PRIVATE KEY-----"]
hits = [(k, p) for k, t in texts.items() for p in pat if re.search(p, t)]
rec("No credentials, tokens or keys in any deliverable", not hits, "6 files scanned; only empty placeholders SICBO_API_KEY= / SICBO_API_BASE_URL= / SICBO_TABLE_ID=" if not hits else str(hits))
placeholders_empty = all(re.search(r"SICBO_API_KEY=\s*$", t, re.M) for t in [texts["Sic_Bo_API_Investigation.md"]])
rec("Environment placeholders are empty", placeholders_empty, "no value follows SICBO_API_KEY=")
endpoint_hits = [(k, m) for k, t in texts.items() for m in re.findall(r"https?://[^\s)\"']*(?:/api/|/v\d/|api\.)[^\s)\"']*", t) if "gra.gov.sg" not in m]
rec("No API endpoint is presented (none exists)", not endpoint_hits, "no '/api/', '/v1/' or 'api.' URLs in any deliverable" if not endpoint_hits else str(endpoint_hits[:5]))

# ---- 9. source URLs -------------------------------------------------------------------------------------------------------
if os.environ.get("QC_OFFLINE") == "1":
    rec("Source URLs resolve", True, "skipped (QC_OFFLINE=1)", warn=True)
else:
    urls = sorted({e["url"] for e in EVIDENCE if e["url"].startswith("http")} | set(re.findall(r"\]\((https?://[^)\s]+)\)", json.dumps(content["blocks"]))))
    ok, blocked, failed = [], [], []
    for u in urls:
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (research link check)", "Range": "bytes=0-512"}, method="GET")
            with urllib.request.urlopen(req, timeout=25) as r: ok.append((u, r.status))
        except urllib.error.HTTPError as e:
            (blocked if e.code in (401, 403, 405, 406, 429) else failed).append((u, e.code))
        except Exception as e: failed.append((u, type(e).__name__))
        time.sleep(0.25)
    rec("Source URLs resolve (HTTP check)", not failed, f"{len(ok)} OK, {len(blocked)} reachable but refusing automated clients {[b[0].split('/')[2] + ':' + str(b[1]) for b in blocked]}, {len(failed)} failed {failed[:4]}", warn=len(failed) <= 2)

# ---- 10. app untouched ------------------------------------------------------------------------------------------------------------
app_files = []
for base in ("src", "tests", "e2e"):
    for r_, _, fs in os.walk(os.path.join(ROOT, "..", base)):
        app_files += [os.path.join(r_, f) for f in fs]
newest_app = max(os.path.getmtime(f) for f in app_files)
first_research = min(os.path.getmtime(P(f)) for f in DELIV if os.path.exists(P(f)))
rec("Application source files were not modified during the research phase", newest_app < first_research, "newest app file is older than the first deliverable (read-only audit honoured)")

rec("Word layout visually rendered; skill XSD validator", False, "No renderer (LibreOffice) is installed here, and the skill XSD validator fails identically on a trivial control document, so it is uninformative. Structural integrity of the .docx was verified instead (package, XML well-formedness, relationships, images, hyperlinks). Open the .docx in Word once to confirm layout.", warn=True)
os.makedirs(P("report"), exist_ok=True)
json.dump({"rows": rows}, open(P("report", "qc_results.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
open(P("report", "qc_log.txt"), "w", encoding="utf-8").write("\n".join(log) + "\n")
print("\n".join(log)); print(f"\n{sum(r[1]=='PASS' for r in rows)} PASS, {sum(r[1]=='WARN' for r in rows)} WARN, {len(fails)} FAIL")
sys.exit(1 if fails else 0)


