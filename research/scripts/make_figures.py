#!/usr/bin/env python3
"""Generates the report figures into research/figures. All diagrams are ORIGINAL drawings (no casino or vendor artwork)."""
import json, os, sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle, FancyArrowPatch

HERE = os.path.dirname(__file__)
FIG = os.path.join(HERE, "..", "figures"); os.makedirs(FIG, exist_ok=True)
sys.path.insert(0, HERE)
from data_model import EVIDENCE, VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED

C = {VERIFIED: "#cfeee0", CORROBORATED: "#cfe3f7", PROVISIONAL: "#fbe6b8", UNKNOWN: "#e6e8ec", CONTRADICTED: "#f6cfcc"}
EDGE = {VERIFIED: "#1c7a58", CORROBORATED: "#2b6cb0", PROVISIONAL: "#b7791f", UNKNOWN: "#7a8394", CONTRADICTED: "#c53030"}
NAVY = "#14213a"

def legend(ax, y=-0.03, x0=0.02):
    x = x0
    for k in (VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED):
        ax.add_patch(Rectangle((x, y), 0.018, 0.03, transform=ax.transAxes, fc=C[k], ec=EDGE[k], lw=1.2, ls="--" if k == UNKNOWN else "-", clip_on=False))
        ax.text(x + 0.024, y + 0.015, k.title(), transform=ax.transAxes, fontsize=8, va="center", color=NAVY, clip_on=False)
        x += 0.17

# ----------------------------------------------------------------------------------- 1. lifecycle
def lifecycle():
    fig, ax = plt.subplots(figsize=(11, 6.2), dpi=170)
    ax.set_xlim(0, 100); ax.set_ylim(0, 62); ax.axis("off")
    boxes = [
        (1, 36, "1  Round opens", "Previous round resolved; wagering opens; countdown shown", VERIFIED, "Sch 16 s5(4); NSW wagering period"),
        (26, 36, "2  Wagering period", "Place / change / withdraw chips. Length not published", UNKNOWN, "duration UNKNOWN (Crown Melb. default 30 s)"),
        (51, 36, "3  'No more bets'", "All wagers locked; terminal refuses changes", VERIFIED, "Sch 16 s3(3), s5(2)"),
        (76, 36, "4  Shooter selected", "Clockwise among terminals with a wager (or highest wager)", VERIFIED, "Sch 8(a) s7; NSW 3.10 — Star Qld: PROVISIONAL"),
        (76, 8, "5  Shoot", "Shooter presses button within 10 s, else dice auto-activate", VERIFIED, "Sch 8(a) s7(2)(b); NSW 3.10.3"),
        (51, 8, "6  Tumble & read", "Dice settle in tumbler; sensors / dice recognition read result. Duration unknown", PROVISIONAL, "physical dice: PROVISIONAL; time UNKNOWN"),
        (26, 8, "7  Valid?", "Flat dice → result. Cocked dice / no spin → VOID, wagers returned, re-tumble", CORROBORATED, "Sch 8 s17; NSW 7.4; Crown 15.7.2"),
        (1, 8, "8  Settle", "Winning spots lit, losing wagers cleared, credits updated", VERIFIED, "Sch 16 s7; Sch 8 s3(2)"),
    ]
    for (x, y, title, body, cls, src) in boxes:
        ax.add_patch(FancyBboxPatch((x, y), 22, 20, boxstyle="round,pad=0.4,rounding_size=1.2", fc=C[cls], ec=EDGE[cls], lw=1.8, ls="--" if cls == UNKNOWN else "-"))
        ax.text(x + 11, y + 17, title, ha="center", va="center", fontsize=10.5, fontweight="bold", color=NAVY)
        import textwrap
        ax.text(x + 11, y + 10.2, "\n".join(textwrap.wrap(body, 27)), ha="center", va="center", fontsize=8.2, color=NAVY)
        ax.text(x + 11, y + 2.2, "\n".join(textwrap.wrap(src, 34)), ha="center", va="center", fontsize=6.6, color="#4a5568", style="italic")
    def arrow(a, b, rad=0.0):
        ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=14, lw=1.6, color=NAVY, connectionstyle=f"arc3,rad={rad}"))
    arrow((23.6, 46), (25.4, 46)); arrow((48.6, 46), (50.4, 46)); arrow((73.6, 46), (75.4, 46))
    arrow((87, 35.5), (87, 28.6))
    arrow((75.4, 18), (73.6, 18)); arrow((50.4, 18), (48.6, 18)); arrow((25.4, 18), (23.6, 18))
    arrow((12, 28.6), (12, 35.4))
    ax.text(13.5, 32, "next round\n(delay UNKNOWN)", ha="left", va="center", fontsize=7, color="#4a5568")
    ax.text(37, 4, "invalid roll → return to step 5/6", ha="center", va="center", fontsize=7, color=EDGE[CORROBORATED])
    ax.set_title("Electronic Sic Bo round lifecycle (shooter format) — evidence status of each step", fontsize=12.5, fontweight="bold", color=NAVY, loc="left")
    legend(ax, y=-0.02)
    fig.savefig(os.path.join(FIG, "fig1_lifecycle.png"), bbox_inches="tight"); plt.close(fig)

# ----------------------------------------------------------------------------------- 2. interface wireframe
def interface():
    fig, ax = plt.subplots(figsize=(11, 6.6), dpi=170)
    ax.set_xlim(0, 110); ax.set_ylim(0, 80); ax.axis("off")
    def box(x, y, w, h, label, tag, fs=7.5, fc="#ffffff"):
        cls = {"V": VERIFIED, "N": CORROBORATED, "I": PROVISIONAL, "U": UNKNOWN}[tag]
        ax.add_patch(Rectangle((x, y), w, h, fc=C[cls] if fc == "#ffffff" else fc, ec=EDGE[cls], lw=1.4, ls="--" if tag == "U" else "-"))
        ax.text(x + w / 2, y + h / 2, label, ha="center", va="center", fontsize=fs, color=NAVY)
        ax.text(x + w - 0.5, y + h - 0.4, tag, ha="right", va="top", fontsize=6, color=EDGE[cls], fontweight="bold")
    # top bar
    for i, (lab, tag) in enumerate([("JACKPOT VALUES", "V"), ("TIME LIMIT\n(countdown)", "V"), ("WIN METER", "V"), ("BET METER", "V"), ("DENOMINATION", "V"), ("CREDIT METER", "V")]):
        box(2 + i * 17.7, 72, 16.5, 6.5, lab, tag)
    # left column
    box(2, 36, 17, 22, "RESULTS\n(history) table", "V")
    box(2, 12, 17, 22, "LIVE FEED / window\nonto dice tumbler", "N")
    # board
    bx, by = 21, 12
    ax.add_patch(Rectangle((bx - 0.5, by - 0.5), 87, 47.5, fc="#f7f9fc", ec=NAVY, lw=1.2))
    box(bx, by + 33, 9, 13, "SMALL\n4–10\n1:1", "V")
    for i in range(3): box(bx + 10 + i * 7, by + 33, 6.5, 13, f"Double\n{i+1}", "V", 6.5)
    box(bx + 31.5, by + 33, 8, 13, "Triples\n1–3", "V", 6.5); box(bx + 40, by + 33, 8.5, 13, "ANY\nTRIPLE\n31:1", "V", 6.5); box(bx + 49, by + 33, 8, 13, "Triples\n4–6", "V", 6.5)
    for i in range(3): box(bx + 58 + i * 7, by + 33, 6.5, 13, f"Double\n{i+4}", "V", 6.5)
    box(bx + 79, by + 33, 8, 13, "BIG\n11–17\n1:1", "V")
    for i in range(14): box(bx + i * 6.2, by + 22, 5.9, 9.5, f"{i+4}", "V", 8.5)
    for i in range(15): box(bx + i * 5.8, by + 11, 5.5, 9.5, "1&2" if i == 0 else ("…" if 0 < i < 14 else "5&6"), "V", 6.5)
    for i in range(6): box(bx + i * 14.5, by + 0.5, 14, 9.2, f"Single {i+1}\n(1 : 2 : 12)", "V", 7)
    ax.text(bx + 1, by + 49.2, "Betting board (original drawing; layout per Queensland Diagram 8(a))", fontsize=7.5, color="#4a5568", style="italic")
    # bottom controls
    labs = [("GAME RULES", "V"), ("LANGUAGE", "V"), ("CHIPS (values UNKNOWN)", "U"), ("REPEAT BET", "V"), ("DOUBLE BET", "V"), ("CANCEL", "V"), ("JACKPOT BET /\nCANCEL", "V")]
    xs = [2, 14, 26, 52, 66, 80, 92]; ws = [11, 11, 25, 13, 13, 11, 15]
    for (l, t), x, w in zip(labs, xs, ws): box(x, 3, w, 7, l, t)
    
    # extra elements only in NSW diagram
    box(21, 63.5, 28, 6, "MESSAGE BOARD (e.g. 'bet placed')", "N"); box(51, 63.5, 28, 6, "ROUND BONUS / EXTRA BET (jackpot)", "N")
    box(81, 63.5, 27, 6, "SHOOTER BUTTON (Lucky Sic Bo)", "I")
    ax.set_title("Electronic Sic Bo terminal — functional layout reference (annotated)", fontsize=12.5, fontweight="bold", color=NAVY, loc="left")
    ax.text(0, -1.2, "V = shown in Queensland Diagram 8(a) (regulator)   N = shown in the NSW-approved Aruze Diagram A only (Star Sydney, 2016)   I = inferred from rules text   U = not published", fontsize=7.5, color=NAVY)
    fig.savefig(os.path.join(FIG, "fig2_interface.png"), bbox_inches="tight"); plt.close(fig)

# ----------------------------------------------------------------------------------- 3. house edge
def house_edge():
    ver = json.load(open(os.path.join(HERE, "..", "verification", "math_verification.json")))
    a = {r["bet"]: r["house_edge"] for r in ver["profiles"]["venue_table_guide_180_11"]}
    b = {r["bet"]: r["house_edge"] for r in ver["profiles"]["electronic_clause_190_12"]}
    keys = [("small", "Small / Big"), ("any_triple", "Any triple"), ("triple_1", "Specific triple"), ("double_1", "Specific double"), ("total_4", "Total 4 / 17"), ("total_5", "Total 5 / 16"), ("total_6", "Total 6 / 15"),
            ("total_7", "Total 7 / 14"), ("total_8", "Total 8 / 13"), ("total_9", "Total 9 / 12"), ("total_10", "Total 10 / 11"), ("pair_12", "Two-dice combination"), ("single_1", "Single number")]
    fig, ax = plt.subplots(figsize=(10.5, 5.2), dpi=170)
    xs = range(len(keys)); w = 0.38
    ax.bar([x - w / 2 for x in xs], [a[k] * 100 for k, _ in keys], w, label="Table guides & Diagram 8(a): triple 180:1, double 11:1", color="#cfa84c")
    ax.bar([x + w / 2 for x in xs], [b[k] * 100 for k, _ in keys], w, label="Sch 8(a) clause 6 / Star Sydney / Crown Lucky Sic Bo: triple 190:1, double 12:1", color="#34b184")
    for x, (k, _) in zip(xs, keys):
        ax.text(x - w / 2, a[k] * 100 + 0.2, f"{a[k]*100:.1f}", ha="center", fontsize=7); ax.text(x + w / 2, b[k] * 100 + 0.2, f"{b[k]*100:.1f}", ha="center", fontsize=7)
    ax.set_xticks(list(xs)); ax.set_xticklabels([l for _, l in keys], rotation=35, ha="right", fontsize=8)
    ax.set_ylabel("House edge (% of amount wagered)"); ax.set_title("House edge by bet under the two candidate pay tables (exact, from 216 outcomes)", fontsize=12, fontweight="bold", color=NAVY, loc="left")
    ax.legend(fontsize=8, frameon=False, loc="upper right"); ax.spines[["top", "right"]].set_visible(False); ax.grid(axis="y", alpha=.25)
    fig.savefig(os.path.join(FIG, "fig3_house_edge.png"), bbox_inches="tight"); plt.close(fig)

# ----------------------------------------------------------------------------------- 4. exhaustion curves (exact DP)
def exhaustion():
    from fractions import Fraction as F
    import importlib.util
    spec = importlib.util.spec_from_file_location("vm", os.path.join(HERE, "verify_math.py")); vm = importlib.util.module_from_spec(spec); spec.loader.exec_module(vm)
    def curve(dist, stake, start, N):
        fd = {k: float(v) for k, v in dist.items()}; states = {start: 1.0}; cf = 0.0; out = []
        for r in range(1, N + 1):
            nxt = {}
            for bal, pr in states.items():
                if bal < stake: cf += pr; continue
                for net, q in fd.items(): nxt[bal + net] = nxt.get(bal + net, 0) + pr * q
            states = nxt; out.append(cf)
        return out
    N = 200
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=170)
    p = vm.PROFILES["venue_table_guide_180_11"]
    cols = ["#e4665f", "#cfa84c", "#34b184", "#6fa8ff"]
    names = [("five_specific_triples_A$1", "Five specific triples, A\\$1 each (A\\$5 per round)"), ("six_specific_triples_A$1", "Six specific triples, A\\$1 each (A\\$6 per round)"),
             ("six_mixed_positions_A$6 (any triple, total 4, total 17, double 6, pair 1&6, single 1)", "Six mixed positions, A\\$6 total"), ("any_triple_A$1", "Any Triple, A\\$1")]
    for (k, lab), c in zip(names, cols):
        st = vm.STRATS[k]; dist = vm.round_distribution(st, p)
        y = curve(dist, sum(st.values()), 100, N)
        ax.plot(range(1, N + 1), [v * 100 for v in y], lw=2.2, color=c, label=lab)
    ax.set_xlabel("Rounds played"); ax.set_ylabel("P(bankroll cannot fund the next stake), %"); ax.set_ylim(0, 100)
    ax.set_title("Exact probability of bankroll exhaustion, A\\$100 start, 180:1 pay table", fontsize=12, fontweight="bold", color=NAVY, loc="left")
    ax.legend(fontsize=8, frameon=False, loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=2); ax.spines[["top", "right"]].set_visible(False); ax.grid(alpha=.25)
    fig.savefig(os.path.join(FIG, "fig4_exhaustion.png"), bbox_inches="tight"); plt.close(fig)

# ----------------------------------------------------------------------------------- 5. evidence summary
def evidence_summary():
    groups = [("Regulatory framework", "E0"), ("Venue evidence", "E03"), ("Equipment / supplier", "E05"), ("Pay-table corroboration", "E06"), ("Timing & lifecycle", "E07"), ("Live data & results", "E08"), ("Interface", "E09")]
    def grp(i):
        n = int(i[1:])
        if n < 30: return "Regulatory framework"
        if n < 50: return "Venue evidence"
        if n < 60: return "Equipment / supplier"
        if n < 70: return "Pay-table corroboration"
        if n < 80: return "Timing & lifecycle"
        if n < 90: return "Live data & results"
        if n < 100: return "Interface"
        return "Own verification"
    order = ["Regulatory framework", "Venue evidence", "Equipment / supplier", "Pay-table corroboration", "Timing & lifecycle", "Live data & results", "Interface", "Own verification"]
    cls_order = [VERIFIED, CORROBORATED, PROVISIONAL, UNKNOWN, CONTRADICTED]
    counts = {g: {c: 0 for c in cls_order} for g in order}
    for e in EVIDENCE: counts[grp(e["id"])][e["classification"]] += 1
    fig, ax = plt.subplots(figsize=(10, 4.8), dpi=170)
    left = [0] * len(order)
    for c in cls_order:
        vals = [counts[g][c] for g in order]
        ax.barh(order, vals, left=left, color=C[c], ec=EDGE[c], lw=1.2, label=c.title(), hatch="//" if c == UNKNOWN else None)
        for i, v in enumerate(vals):
            if v: ax.text(left[i] + v / 2, i, str(v), ha="center", va="center", fontsize=8, color=NAVY)
        left = [l + v for l, v in zip(left, vals)]
    ax.invert_yaxis(); ax.set_xlabel("Number of evidence-register entries")
    ax.set_title("Evidence register: classification of findings by topic (67 entries)", fontsize=12, fontweight="bold", color=NAVY, loc="left")
    ax.legend(fontsize=8, frameon=False, ncol=5, loc="lower center", bbox_to_anchor=(0.5, -0.28)); ax.spines[["top", "right"]].set_visible(False)
    fig.savefig(os.path.join(FIG, "fig5_evidence_summary.png"), bbox_inches="tight"); plt.close(fig)

if __name__ == "__main__":
    lifecycle(); interface(); evidence_summary()
    if os.path.exists(os.path.join(HERE, "..", "verification", "math_verification.json")):
        house_edge(); exhaustion()
    print("figures:", sorted(os.listdir(FIG)))


