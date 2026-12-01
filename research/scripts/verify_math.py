#!/usr/bin/env python3
"""
Independent mathematical verification for the Sic Bo research.

Pure standard library (fractions, itertools). Does NOT import anything from the TypeScript app.
Writes: research/verification/math_verification.json and math_verification.md

Everything is derived from enumerating all 216 ordered outcomes of three dice with exact rational arithmetic.
"""
from fractions import Fraction as F
from itertools import product
import json, math, os, sys

OUT = os.path.join(os.path.dirname(__file__), "..", "verification")
os.makedirs(OUT, exist_ok=True)

OUTCOMES = list(product(range(1, 7), repeat=3))
assert len(OUTCOMES) == 216 and len(set(OUTCOMES)) == 216

def total(d): return sum(d)
def is_triple(d): return d[0] == d[1] == d[2]
def cnt(d, f): return sum(1 for x in d if x == f)

TOTALS_ODDS = {4: 62, 5: 31, 6: 18, 7: 12, 8: 8, 9: 7, 10: 6, 11: 6, 12: 7, 13: 8, 14: 12, 15: 18, 16: 31, 17: 62}

def profile(triple, double, odd_even=False, four=False, triple_counts_as_double=True):
    return dict(triple=triple, double=double, odd_even=odd_even, four=four, tcd=triple_counts_as_double)

PROFILES = {
    # Venue guides (The Star Gold Coast & Brisbane, 2025-06): "Sic-bo with an automatic tumbler" (dealer table)
    "venue_table_guide_180_11": profile(180, 11),
    # Queensland Sch 8(a) clause 6 text; Star Sydney NSW Aruze ETG rules (2016); Crown Melbourne Lucky Sic Bo (2025)
    "electronic_clause_190_12": profile(190, 12),
    # Queensland Sch 8 table (adds odd/even and four-number combinations)
    "qld_sch8_table_180_11_with_odd_even_four": profile(180, 11, odd_even=True, four=True),
    # sensitivity: doubles pay only on exactly two matching dice
    "venue_table_guide_180_11_double_excludes_triple": profile(180, 11, triple_counts_as_double=False),
}

def bets(p):
    b = {}
    b["small"] = (lambda d: not is_triple(d) and 4 <= total(d) <= 10, 1)
    b["big"] = (lambda d: not is_triple(d) and 11 <= total(d) <= 17, 1)
    if p["odd_even"]:
        b["odd"] = (lambda d: not is_triple(d) and total(d) % 2 == 1, 1)
        b["even"] = (lambda d: not is_triple(d) and total(d) % 2 == 0, 1)
    b["any_triple"] = (lambda d: is_triple(d), 31)
    for f in range(1, 7):
        b[f"triple_{f}"] = ((lambda f: lambda d: is_triple(d) and d[0] == f)(f), p["triple"])
        b[f"double_{f}"] = ((lambda f: lambda d: cnt(d, f) >= 2 if p["tcd"] else cnt(d, f) == 2)(f), p["double"])
    for t, o in TOTALS_ODDS.items():
        b[f"total_{t}"] = ((lambda t: lambda d: total(d) == t)(t), o)
    for a in range(1, 6):
        for c in range(a + 1, 7):
            b[f"pair_{a}{c}"] = ((lambda a, c: lambda d: cnt(d, a) > 0 and cnt(d, c) > 0)(a, c), 6)
    if p["four"]:
        for s in [(1, 2, 3, 4), (2, 3, 4, 5), (2, 3, 5, 6), (3, 4, 5, 6)]:
            b["four_" + "".join(map(str, s))] = ((lambda s: lambda d: len(set(d)) == 3 and all(x in s for x in d))(s), 7)
    return b

def single_number_mults(f):
    # 1 / 2 / 12 : 1 for one / two / three dice showing the number (venue guides + Sch 8(a) diagram + Star Sydney rules)
    def m(d):
        c = cnt(d, f)
        return {0: -1, 1: 1, 2: 2, 3: 12}[c]
    return m

def stats_for(p):
    rows = []
    for name, (win, odds) in bets(p).items():
        w = sum(1 for d in OUTCOMES if win(d))
        ev = F(w * (odds + 1), 216) - 1                 # EV per unit staked
        rows.append(dict(bet=name, win=w, p_win=F(w, 216), odds=odds, ev=ev, rtp=ev + 1, edge=-ev,
                         fair_odds=(F(216 - w, w) if w else None)))
    for f in range(1, 7):
        m = single_number_mults(f)
        evs = sum(m(d) for d in OUTCOMES)
        w = sum(1 for d in OUTCOMES if cnt(d, f) > 0)
        ev = F(evs, 216)
        rows.append(dict(bet=f"single_{f}", win=w, p_win=F(w, 216), odds="1/2/12", ev=ev, rtp=ev + 1, edge=-ev, fair_odds=None))
    return rows

def pct(x, d=3): return f"{float(x) * 100:.{d}f}%"

# ---------------------------------------------------------------- 1. exhaustive enumeration checks
report = {"generated_by": "research/scripts/verify_math.py", "outcomes": 216, "checks": {}, "profiles": {}}

sum_counts = {}
for d in OUTCOMES: sum_counts[total(d)] = sum_counts.get(total(d), 0) + 1
assert [sum_counts[k] for k in sorted(sum_counts)] == [1, 3, 6, 10, 15, 21, 25, 27, 27, 25, 21, 15, 10, 6, 3, 1]
assert sum(F(v, 216) for v in sum_counts.values()) == 1
report["checks"]["sum_distribution"] = {str(k): v for k, v in sorted(sum_counts.items())}
report["checks"]["triples"] = sum(1 for d in OUTCOMES if is_triple(d))

for pname, p in PROFILES.items():
    rows = stats_for(p)
    report["profiles"][pname] = [dict(bet=r["bet"], win_outcomes=r["win"], p_win=str(r["p_win"]), odds=r["odds"], rtp=float(r["rtp"]),
                                      house_edge=float(r["edge"]), fair_odds=(float(r["fair_odds"]) if r["fair_odds"] is not None else None)) for r in rows]

# ---------------------------------------------------------------- 2. check the venues' printed claim "2.8% … 16.2%"
guide = {r["bet"]: r for r in stats_for(PROFILES["venue_table_guide_180_11"])}
guide_excl = {r["bet"]: r for r in stats_for(PROFILES["venue_table_guide_180_11_double_excludes_triple"])}
claim = {
    "claim_text": "House margins for each type of bet vary from 2.8% (big, small or combinations of two dice) to 16.2% for a specific triple.",
    "source": "The Star Gold Coast and The Star Brisbane Sic Bo how-to-play guides, page 2 (PDFs dated 2025-06)",
    "computed_edge_small": float(guide["small"]["edge"]), "computed_edge_big": float(guide["big"]["edge"]),
    "computed_edge_pair": float(guide["pair_12"]["edge"]), "computed_edge_triple": float(guide["triple_1"]["edge"]),
    "max_edge_over_all_listed_bets_if_triple_counts_as_double": float(max(r["edge"] for k, r in guide.items())),
    "max_edge_if_double_excludes_triple": float(max(r["edge"] for k, r in guide_excl.items())),
    "double_edge_if_triple_counts": float(guide["double_1"]["edge"]),
    "double_edge_if_triple_excluded": float(guide_excl["double_1"]["edge"]),
}
claim["claim_holds_as_max_edge"] = round(claim["max_edge_over_all_listed_bets_if_triple_counts_as_double"], 3) == 0.162
claim["interpretation"] = ("With 180:1 triples the largest house edge is the specific triple at 16.2%, and Big/Small/two-dice combinations are the smallest at 2.78% — exactly as printed. "
                           "If a double paid only on exactly two matching dice (15 outcomes) its edge would be 16.67%, which would exceed the printed 16.2% maximum. "
                           "The printed statement is therefore consistent with a triple COUNTING as a double (16 outcomes) and inconsistent with the exclusion reading.")
report["checks"]["venue_house_margin_statement"] = claim

# ---------------------------------------------------------------- 3. strategy mathematics (exact)
def round_distribution(stakes, p):
    """stakes: {bet: units}. Returns {net_units: Fraction} over 216 outcomes. Single-number bets are 'single_f'."""
    bmap = bets(p)
    dist = {}
    for d in OUTCOMES:
        net = 0
        for b, u in stakes.items():
            if b.startswith("single_"):
                m = single_number_mults(int(b.split("_")[1]))(d)
                net += u * m
            else:
                win, odds = bmap[b]
                net += u * (odds if win(d) else -1)
        dist[net] = dist.get(net, 0) + F(1, 216)
    return dist

def dp_session(dist, stake, start, rounds):
    """Exact distribution for a flat plan with the SAME rules as the app: stop if balance < stake ('cannot fund')."""
    states = {(start, False, False): 1.0}   # (balance, doubled_ever, any_win) -> prob   (any_win = some round with net>0)
    ended = {}                               # (balance, doubled, any_win, reason) -> prob
    fd = {k: float(v) for k, v in dist.items()}
    for r in range(rounds):
        nxt = {}
        for (bal, dbl, anyw), pr in states.items():
            if bal < stake:
                key = (bal, dbl, anyw, "cannot_fund"); ended[key] = ended.get(key, 0) + pr; continue
            for net, q in fd.items():
                nb = bal + net
                nd = dbl or nb >= 2 * start
                na = anyw or net > 0
                k = (nb, nd, na); nxt[k] = nxt.get(k, 0) + pr * q
        states = nxt
    for (bal, dbl, anyw), pr in states.items():
        # Same as the simulator: a session that finished its N rounds is "rounds complete" even if it could not fund round N+1.
        key = (bal, dbl, anyw, "rounds_complete")
        ended[key] = ended.get(key, 0) + pr
    return ended

def summarise(ended, start):
    tot = sum(ended.values())
    mean = sum(k[0] * v for k, v in ended.items()) / tot
    return dict(
        mean_ending=mean,
        p_profitable=sum(v for k, v in ended.items() if k[0] > start) / tot,
        p_cannot_fund=sum(v for k, v in ended.items() if k[3] == "cannot_fund") / tot,
        p_any_winning_round=sum(v for k, v in ended.items() if k[2]) / tot,
        p_double=sum(v for k, v in ended.items() if k[1]) / tot,
        total_prob=tot,
    )

STRATS = {
    "five_specific_triples_A$1": {f"triple_{i}": 1 for i in range(1, 6)},
    "six_specific_triples_A$1": {f"triple_{i}": 1 for i in range(1, 7)},
    "six_mixed_positions_A$6 (any triple, total 4, total 17, double 6, pair 1&6, single 1)":
        {"any_triple": 1, "total_4": 1, "total_17": 1, "double_6": 1, "pair_16": 1, "single_1": 1},
    "any_triple_A$1": {"any_triple": 1},
    "big_A$1": {"big": 1},
}
START = 100
strat_out = {}
for pname in ("venue_table_guide_180_11", "electronic_clause_190_12"):
    p = PROFILES[pname]
    strat_out[pname] = {}
    for sname, st in STRATS.items():
        dist = round_distribution(st, p)
        stake = sum(st.values())
        ev_round = sum(k * v for k, v in dist.items())
        row = dict(stake_per_round=stake, ev_per_round=float(ev_round), expected_loss_pct_of_stake=float(-ev_round / stake),
                   p_win_round=float(sum(v for k, v in dist.items() if k > 0)), per_round_distribution={str(k): str(v) for k, v in sorted(dist.items())})
        for n in (20, 50, 100, 200):
            e = dp_session(dist, stake, START, n)
            s = summarise(e, START)
            s["expected_loss_vs_start"] = START - s["mean_ending"]
            row[f"rounds_{n}"] = s
            row[f"p_at_least_one_winning_round_closed_form_{n}"] = 1 - float((1 - sum(v for k, v in dist.items() if k > 0)) ** n) if True else None
        strat_out[pname][sname] = row
report["strategies"] = strat_out

# any-triple closed forms
p_t = F(6, 216)
report["checks"]["any_triple_closed_forms"] = {
    "p_triple_per_round": str(p_t),
    "p_at_least_one_triple": {str(n): float(1 - (1 - p_t) ** n) for n in (10, 36, 50, 100, 200, 500)},
    "expected_rounds_between_triples": 36,
}
# consecutive-loss probabilities for Big (p_win = 105/216)
report["checks"]["big_consecutive_losses"] = {str(k): float((1 - F(105, 216)) ** k) for k in (3, 5, 8, 10, 15, 20)}

json.dump(report, open(os.path.join(OUT, "math_verification.json"), "w"), indent=1)

# ---------------------------------------------------------------- markdown report
md = ["# Independent mathematical verification (Python, exact fractions)", "",
      f"_Generated by `research/scripts/verify_math.py` — all 216 ordered outcomes enumerated; no code shared with the TypeScript app._", ""]
md += ["## 1. Per-bet probabilities, RTP and house edge", ""]
for pname in ("venue_table_guide_180_11", "electronic_clause_190_12", "qld_sch8_table_180_11_with_odd_even_four"):
    md += [f"### {pname}", "", "| Bet | Winning outcomes /216 | P(win) | Pays | Fair odds | RTP | House edge |", "|---|---:|---:|---:|---:|---:|---:|"]
    for r in stats_for(PROFILES[pname]):
        fo = f"{float(r['fair_odds']):.2f}:1" if r["fair_odds"] is not None else "–"
        md.append(f"| {r['bet']} | {r['win']} | {pct(r['p_win'])} | {r['odds']}:1 | {fo} | {pct(r['rtp'], 2)} | {pct(r['edge'], 2)} |")
    md.append("")
c = report["checks"]["venue_house_margin_statement"]
md += ["## 2. Cross-check of the venues' printed house-margin statement", "",
       f"> {c['claim_text']}  — {c['source']}", "",
       f"* Big edge {pct(c['computed_edge_big'], 2)}, Small {pct(c['computed_edge_small'], 2)}, two-dice combination {pct(c['computed_edge_pair'], 2)} (printed: 2.8%) ✔",
       f"* Specific triple at 180:1: {pct(c['computed_edge_triple'], 2)} (printed: 16.2%) ✔",
       f"* Largest edge over every listed bet if a triple counts as a double: {pct(c['max_edge_over_all_listed_bets_if_triple_counts_as_double'], 2)}",
       f"* Specific double edge: {pct(c['double_edge_if_triple_counts'], 2)} if a triple counts, **{pct(c['double_edge_if_triple_excluded'], 2)} if it does not** — which would exceed the printed 16.2% maximum.",
       "", c["interpretation"], ""]
md += ["## 3. Strategy mathematics (A$100 bankroll, exact dynamic programming)", "",
       "Session rule (same as the simulator): a round is played only if the balance covers the whole stake; otherwise the session ends ('cannot fund'). 'Exhausted' = ended that way before the round limit.", ""]
for pname, d in strat_out.items():
    md += [f"### Pay table: {pname}", "", "| Strategy | Stake/round | EV/round | Loss % of stake | P(win a round) | Rounds | Mean ending | Expected loss | P(profitable) | P(≥1 winning round) | P(cannot fund) | P(doubles ever) |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for sname, r in d.items():
        for n in (20, 50, 100, 200):
            s = r[f"rounds_{n}"]
            md.append(f"| {sname if n == 20 else ''} | {r['stake_per_round'] if n == 20 else ''} | {r['ev_per_round']:.4f} | {pct(r['expected_loss_pct_of_stake'], 2) if n == 20 else ''} | {pct(r['p_win_round'], 2) if n == 20 else ''} | {n} | A${s['mean_ending']:.2f} | A${s['expected_loss_vs_start']:.2f} | {pct(s['p_profitable'], 2)} | {pct(s['p_any_winning_round'], 2)} | {pct(s['p_cannot_fund'], 2)} | {pct(s['p_double'], 2)} |")
    md.append("")
md += ["## 4. Closed forms", "", "P(at least one triple in n rounds) = 1 − (35/36)ⁿ:", "",
       "| n | " + " | ".join(report["checks"]["any_triple_closed_forms"]["p_at_least_one_triple"].keys()) + " |",
       "|---|" + "---:|" * len(report["checks"]["any_triple_closed_forms"]["p_at_least_one_triple"]),
       "| P | " + " | ".join(pct(v, 2) for v in report["checks"]["any_triple_closed_forms"]["p_at_least_one_triple"].values()) + " |", "",
       "P(k losses in a row on Big) = (111/216)ᵏ:", "",
       "| k | " + " | ".join(report["checks"]["big_consecutive_losses"].keys()) + " |", "|---|" + "---:|" * len(report["checks"]["big_consecutive_losses"]),
       "| P | " + " | ".join(pct(v, 3) for v in report["checks"]["big_consecutive_losses"].values()) + " |", ""]
# ---------------------------------------------------------------- 5. cross-check against the app's simulator (fixed seed, 1,000,000 trials)
sim_path = os.path.join(OUT, "simulator_outputs.json")
if os.path.exists(sim_path):
    sims = json.load(open(sim_path))
    pmap = {"qld-sch8a-electronic-diagram": "venue_table_guide_180_11", "qld-sch8a-electronic-clause": "electronic_clause_190_12"}
    smap = {"five-triples": "five_specific_triples_A$1", "six-triples": "six_specific_triples_A$1",
            "six-mixed-a6": "six_mixed_positions_A$6 (any triple, total 4, total 17, double 6, pair 1&6, single 1)",
            "any-triple": "any_triple_A$1", "big-flat": "big_A$1"}
    md += ["## 5. Exact results versus the application's Monte Carlo (seed `research-crosscheck-1`, 1,000,000 sessions, 100 rounds, A$100)", "",
           "z = (simulated − exact) / standard error; |z| < 3 means agreement within sampling error.", "",
           "| Pay table | Strategy | Metric | Exact (DP) | Simulated | z |", "|---|---|---|---:|---:|---:|"]
    worst = 0.0
    rows = []
    for s in sims:
        ex = strat_out[pmap[s["profileId"]]][smap[s["strategy"]]]["rounds_100"]
        n = s["trials"]
        checks = [("mean ending (A$)", ex["mean_ending"], s["mean_ending"], s["sd_ending"] / math.sqrt(n)),
                  ("P(profitable)", ex["p_profitable"], s["p_profitable"], math.sqrt(max(ex["p_profitable"] * (1 - ex["p_profitable"]), 1e-12) / n)),
                  ("P(≥1 winning round)", ex["p_any_winning_round"], s["p_any_win"], math.sqrt(max(ex["p_any_winning_round"] * (1 - ex["p_any_winning_round"]), 1e-12) / n)),
                  ("P(cannot fund)", ex["p_cannot_fund"], s["p_cannot_fund"], math.sqrt(max(ex["p_cannot_fund"] * (1 - ex["p_cannot_fund"]), 1e-12) / n)),
                  ("P(doubles ever)", ex["p_double"], s["p_double"], math.sqrt(max(ex["p_double"] * (1 - ex["p_double"]), 1e-12) / n))]
        for name, e, v, se in checks:
            z = (v - e) / se if se > 0 else 0.0
            worst = max(worst, abs(z))
            fmt = (lambda x: f"{x:.3f}") if "A$" in name else (lambda x: f"{x * 100:.3f}%")
            md.append(f"| {s['profileId'].replace('qld-sch8a-electronic-', '')} | {s['strategy']} | {name} | {fmt(e)} | {fmt(v)} | {z:+.2f} |")
            rows.append(dict(profile=s["profileId"], strategy=s["strategy"], metric=name, exact=e, simulated=v, z=z))
    md += ["", f"Largest |z| over {len(rows)} comparisons: **{worst:.2f}**. With {len(rows)} comparisons, a few |z| above 2 are expected by chance; |z| > 4 would indicate a defect.", ""]
    report["simulator_crosscheck"] = dict(comparisons=rows, max_abs_z=worst)
    json.dump(report, open(os.path.join(OUT, "math_verification.json"), "w"), indent=1)
open(os.path.join(OUT, "math_verification.md"), "w", encoding="utf-8").write("\n".join(md))
print("ok; profiles:", list(PROFILES), "strategies:", len(STRATS), "crosscheck:", "yes" if os.path.exists(sim_path) else "no")
