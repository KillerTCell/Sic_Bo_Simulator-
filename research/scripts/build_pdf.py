#!/usr/bin/env python3
"""Builds Queensland_Sic_Bo_Research_Report.pdf from report/report_content.json (same source as the DOCX)."""
import json, os, re, sys, html
import matplotlib
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle, Image, PageBreak, KeepTogether, NextPageTemplate, Preformatted
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
data = json.load(open(os.path.join(ROOT, "report", "report_content.json"), encoding="utf-8"))
meta, blocks = data["meta"], data["blocks"]
qcp = os.path.join(ROOT, "report", "qc_results.json")
qc = json.load(open(qcp, encoding="utf-8")) if os.path.exists(qcp) else None

FD = os.path.join(os.path.dirname(matplotlib.__file__), "mpl-data", "fonts", "ttf")
for name, f in (("DV", "DejaVuSans.ttf"), ("DV-B", "DejaVuSans-Bold.ttf"), ("DV-I", "DejaVuSans-Oblique.ttf"), ("DV-BI", "DejaVuSans-BoldOblique.ttf"), ("DVM", "DejaVuSansMono.ttf")):
    pdfmetrics.registerFont(TTFont(name, os.path.join(FD, f)))
pdfmetrics.registerFontFamily("DV", normal="DV", bold="DV-B", italic="DV-I", boldItalic="DV-BI")

NAVY, GOLD = colors.HexColor("#14213A"), colors.HexColor("#B8923C")
CLS = {"VERIFIED": "#CFEEE0", "CORROBORATED": "#CFE3F7", "PROVISIONAL": "#FBE6B8", "UNKNOWN": "#E6E8EC", "CONTRADICTED": "#F6CFCC"}
W, H = A4
LM = RM = 20 * mm; TM = 22 * mm; BM = 20 * mm
AVAIL = W - LM - RM

def S(name, **kw):
    base = dict(fontName="DV", fontSize=9, leading=12.6, textColor=colors.HexColor("#1b2230"), spaceAfter=4)
    base.update(kw); return ParagraphStyle(name, **base)
ST = {
    "p": S("p"), "h1": S("h1", fontName="DV-B", fontSize=16, leading=20, textColor=NAVY, spaceBefore=14, spaceAfter=8, keepWithNext=1),
    "h2": S("h2", fontName="DV-B", fontSize=12.5, leading=16, textColor=NAVY, spaceBefore=12, spaceAfter=5, keepWithNext=1),
    "h3": S("h3", fontName="DV-B", fontSize=10.2, leading=13.5, textColor=colors.HexColor("#2B3A55"), spaceBefore=9, spaceAfter=3, keepWithNext=1),
    "cap": S("cap", fontName="DV-I", fontSize=7.8, leading=10, textColor=colors.HexColor("#4A5568"), spaceAfter=9),
    "li": S("li", leftIndent=14, bulletIndent=2, spaceAfter=3),
}

def inline(text):
    out, last = [], 0
    for m in re.finditer(r"\*\*(.+?)\*\*|`(.+?)`|\[(.+?)\]\((.+?)\)", text):
        out.append(html.escape(text[last:m.start()], quote=False))
        if m.group(1) is not None: out.append(f"<b>{html.escape(m.group(1), quote=False)}</b>")
        elif m.group(2) is not None: out.append(f'<font name="DVM" size="7.6">{html.escape(m.group(2), quote=False)}</font>')
        else: out.append(f'<a href="{html.escape(m.group(4), quote=True)}" color="#0563C1"><u>{html.escape(m.group(3), quote=False)}</u></a>')
        last = m.end()
    out.append(html.escape(text[last:], quote=False))
    return "".join(out).replace("\n", "<br/>")

def cell_par(text, size, header=False, bold=False):
    st = ParagraphStyle("c", fontName="DV-B" if (header or bold) else "DV", fontSize=size, leading=size * 1.32, textColor=colors.white if header else colors.HexColor("#1b2230"), spaceAfter=0)
    return Paragraph(inline(str(text)), st)

def make_table(header, rows, ratios, size):
    n = len(header); r = ratios if ratios and len(ratios) == n else [1 / n] * n
    tot = sum(r); widths = [AVAIL * x / tot for x in r]
    data_ = [[cell_par(h, size, header=True) for h in header]] + [[cell_par(c, size) for c in row] for row in rows]
    t = Table(data_, colWidths=widths, repeatRows=1)
    cmds = [("BACKGROUND", (0, 0), (-1, 0), NAVY), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C9CFDA")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    for ri, row in enumerate(rows, start=1):
        for ci, c in enumerate(row):
            s = str(c)
            for k, fill in CLS.items():
                if (s == k or s.startswith(k + " ")) and len(s) < 22: cmds.append(("BACKGROUND", (ci, ri), (ci, ri), colors.HexColor(fill)))
    t.setStyle(TableStyle(cmds)); return t

def callout(kind, text):
    fill = {"finding": "#E8F5EE", "warning": "#FBE9E7", "note": "#EAF2FB"}.get(kind, "#EAF2FB")
    bar = {"finding": "#1C7A58", "warning": "#C53030", "note": "#2B6CB0"}.get(kind, "#2B6CB0")
    label = {"finding": "Finding", "warning": "Warning", "note": "Note"}.get(kind, "Note")
    par = Paragraph(f'<font color="{bar}"><b>{label}: </b></font>{inline(text)}', S("co", fontSize=8.8, leading=12.2, spaceAfter=0))
    t = Table([[par]], colWidths=[AVAIL]); t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(fill)), ("LINEBEFORE", (0, 0), (0, -1), 3, colors.HexColor(bar)),
                                                                  ("LEFTPADDING", (0, 0), (-1, -1), 9), ("RIGHTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
    return t

def kv_table(title, rows):
    kw = AVAIL * 0.27
    data_ = [[cell_par(title, 8.2, header=True), ""]] + [[cell_par(k, 7.6, bold=True), cell_par(v, 7.6)] for k, v in rows]
    t = Table(data_, colWidths=[kw, AVAIL - kw])
    t.setStyle(TableStyle([("SPAN", (0, 0), (1, 0)), ("BACKGROUND", (0, 0), (-1, 0), NAVY), ("BACKGROUND", (0, 1), (0, -1), colors.HexColor("#F1F4F9")), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C9CFDA")),
                           ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4), ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5)]))
    return t

class Doc(BaseDocTemplate):
    def afterFlowable(self, fl):
        if isinstance(fl, Paragraph) and fl.style.name in ("h1", "h2"):
            key = f"bm{self.page}_{id(fl)}"; self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(fl.getPlainText(), key, level=0 if fl.style.name == "h1" else 1, closed=fl.style.name == "h2")

def deco(canv, doc):
    canv.saveState(); canv.setFont("DV", 7.5); canv.setFillColor(colors.HexColor("#6B7280"))
    canv.drawRightString(W - RM, H - 14 * mm, f"{meta['title']} — {meta['date']}")
    canv.drawCentredString(W / 2, 10 * mm, f"Virtual-money research · public sources only · Page {doc.page}")
    canv.setStrokeColor(GOLD); canv.setLineWidth(0.8); canv.line(LM, H - 16 * mm, W - RM, H - 16 * mm); canv.restoreState()

def cover(canv, doc):
    canv.saveState(); canv.setFillColor(NAVY); canv.rect(0, H - 95 * mm, W, 95 * mm, stroke=0, fill=1)
    canv.setFillColor(GOLD); canv.rect(0, H - 97 * mm, W, 2 * mm, stroke=0, fill=1)
    canv.setFillColor(colors.HexColor("#E6C77A")); canv.setFont("DV-B", 10); canv.drawString(LM, H - 30 * mm, "RESEARCH REPORT")
    canv.setFillColor(colors.white); canv.setFont("DV-B", 27); canv.drawString(LM, H - 48 * mm, "Queensland Sic Bo")
    canv.drawString(LM, H - 61 * mm, "Research Report")
    canv.setFont("DV", 11); canv.setFillColor(colors.HexColor("#D9DEE8"))
    for i, ln in enumerate(["The Star Gold Coast and The Star Brisbane — games, rules, payouts,", "results availability and application audit"]): canv.drawString(LM, H - (75 + 6 * i) * mm, ln)
    canv.restoreState()

story = [Spacer(1, 82 * mm)]
info = [("Date", meta["date"]), ("Scope", "The Star Gold Coast and The Star Brisbane (Queensland, Australia)"), ("Status", meta["status"]),
        ("Evidence register", f"{meta['evidence_count']} classified entries (companion file Sic_Bo_Evidence_Register.csv)"),
        ("Companion files", "Sic_Bo_API_Investigation.md · sicbo_verified_rules.json · Sic_Bo_Application_Improvement_Plan.md")]
for k, v in info: story.append(Paragraph(f"<b>{html.escape(k)}:</b> {html.escape(v)}", S("cv", fontSize=10.5, leading=15, spaceAfter=5)))
story += [Spacer(1, 20 * mm), Paragraph(f"<i>{html.escape(meta['disclaimer'])}</i>", S("disc", fontSize=8.2, leading=11.5, textColor=colors.HexColor("#4A5568"))), NextPageTemplate("main"), PageBreak()]
story.append(Paragraph("Contents", ST["h1"]))
for s in ["1. Cover page"] + meta["sections"]: story.append(Paragraph(html.escape(s), S("toc", fontSize=10, leading=14, leftIndent=8, spaceAfter=2)))
story.append(PageBreak())

num_counter = 0
first = True
PB_BEFORE = ("20.",)
for b in blocks:
    t = b["t"]
    if t == "h1":
        if not first and b["text"].startswith(PB_BEFORE): story.append(PageBreak())
        first = False; story.append(Paragraph(html.escape(b["text"]), ST["h1"]))
        rule = Table([[""]], colWidths=[AVAIL], rowHeights=[1.2], style=[("LINEBELOW", (0, 0), (-1, -1), 1.2, GOLD)]); rule.keepWithNext = 1; sp = Spacer(1, 4); sp.keepWithNext = 1; story.append(rule); story.append(sp)
    elif t in ("h2", "h3"): story.append(Paragraph(html.escape(b["text"]), ST[t]))
    elif t == "p": story.append(Paragraph(inline(b["text"]), ST["p"]))
    elif t == "bullets":
        for it in b["items"]: story.append(Paragraph(inline(it), ST["li"], bulletText="•"))
    elif t == "numbered":
        for i, it in enumerate(b["items"], 1): story.append(Paragraph(inline(it), S("ln", leftIndent=18, bulletIndent=2, spaceAfter=3), bulletText=f"{i}."))
    elif t == "table":
        story.append(make_table(b["header"], b["rows"], b.get("widths"), b.get("font", 8.5) * 0.92))
        story.append(Paragraph(inline(b["caption"]), ST["cap"]) if b.get("caption") else Spacer(1, 8))
    elif t == "figure":
        from PIL import Image as PI
        p = os.path.join(ROOT, b["path"]); iw, ih = PI.open(p).size
        w = min(b["width_in"] * 72, AVAIL); story.append(KeepTogether([Image(p, width=w, height=w * ih / iw), Paragraph(inline(b["caption"]), ST["cap"])]))
    elif t == "callout": story += [callout(b["kind"], b["text"]), Spacer(1, 8)]
    elif t == "kv": story += [KeepTogether([kv_table(b["title"], b["rows"])]), Spacer(1, 7)]
    elif t == "code": story += [Preformatted(b["text"], ParagraphStyle("code", fontName="DVM", fontSize=8, leading=11, backColor=colors.HexColor("#F1F4F9"), leftIndent=6, borderPadding=4)), Spacer(1, 8)]
    elif t == "pagebreak": story.append(PageBreak())
    elif t == "qc_placeholder":
        if qc: story += [make_table(["Check", "Result", "Detail"], qc["rows"], [0.34, 0.14, 0.52], 7.4), Paragraph("Table D1. Independent verification pass (automated where possible).", ST["cap"])]
        else: story.append(Paragraph("Quality-control results are recorded in Appendix D after the verification pass.", ST["p"]))
    else: raise SystemExit("unknown block " + t)

out = os.path.join(ROOT, "Queensland_Sic_Bo_Research_Report.pdf")
doc = Doc(out, pagesize=A4, leftMargin=LM, rightMargin=RM, topMargin=TM, bottomMargin=BM, title=meta["title"], author="Research team (AI-assisted)", subject=meta["subtitle"])
frame = Frame(LM, BM, AVAIL, H - TM - BM, id="f")
doc.addPageTemplates([PageTemplate(id="cover", frames=[Frame(LM, BM, AVAIL, H - TM - BM)], onPage=cover), PageTemplate(id="main", frames=[frame], onPage=deco)])
doc.build(story)
print("wrote", out, os.path.getsize(out), "bytes")


