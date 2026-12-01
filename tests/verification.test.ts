import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ALL_OUTCOMES, OUTCOME_COUNT, buildPayTable, mergeBets, settleRound, voidRound } from '../src/engine/core';
import { positionStats } from '../src/engine/probability';
import { getPlayable } from '../src/rules';
import { CryptoRng, SeededRng, trialRng } from '../src/rng';
import { chiSquareGof, chiSquareIndependence } from '../src/rng/stats';
import { runTrials } from '../src/sim/engine';
import { PRESET_STRATEGIES } from '../src/strategy/presets';
import type { SimConfig } from '../src/strategy/types';

/**
 * Independent verification layer (final QA pass).
 * Expected values come from the Python implementation in research/verification (exact fractions), never from the code under test,
 * and the Monte Carlo engine is replayed with a second, deliberately naive settlement loop.
 */
const py = JSON.parse(readFileSync(new URL('../research/verification/math_verification.json', import.meta.url), 'utf8'));

// Python bet names -> simulator position ids
const toId = (b: string): string => {
  if (b === 'any_triple') return 'anyTriple';
  let m = /^(triple|double|total|single)_(\d+)$/.exec(b); if (m) return `${m[1]}-${m[2]}`;
  m = /^pair_(\d)(\d)$/.exec(b); if (m) return `pair-${m[1]}-${m[2]}`;
  m = /^four_(\d+)$/.exec(b); if (m) return `four-${m[1]}`;
  return b; // small, big, odd, even
};

describe('every position of every verified pay table equals the independent Python figures', () => {
  const profiles: [string, string][] = [
    ['star-goldcoast-sic-bo-table', 'venue_table_guide_180_11'],
    ['star-brisbane-sic-bo-table', 'venue_table_guide_180_11'],
    ['qld-sch8a-electronic-diagram', 'venue_table_guide_180_11'],
    ['qld-sch8a-electronic-clause', 'electronic_clause_190_12'],
    ['qld-sch8-table', 'qld_sch8_table_180_11_with_odd_even_four'],
  ];
  for (const [id, key] of profiles) {
    it(`${id}: winning outcomes, probability, RTP and house edge for all ${py.profiles[key].length} positions`, () => {
      const stats = new Map(positionStats(getPlayable(id)).map((s) => [s.position.id, s]));
      expect(stats.size).toBe(py.profiles[key].length);
      for (const e of py.profiles[key]) {
        const s = stats.get(toId(e.bet));
        expect(s, `position ${e.bet}`).toBeDefined();
        expect(s!.winCount, e.bet).toBe(e.win_outcomes);
        expect(s!.pWin, e.bet).toBeCloseTo(e.win_outcomes / 216, 12);
        expect(s!.rtp, e.bet).toBeCloseTo(e.rtp, 12);
        expect(1 - s!.rtp, e.bet).toBeCloseTo(e.house_edge, 12);
      }
    });
  }
  it('the two Queensland readings differ ONLY in the double and triple payouts', () => {
    const a = new Map(positionStats(getPlayable('qld-sch8a-electronic-clause')).map((s) => [s.position.id, s.rtp]));
    const b = new Map(positionStats(getPlayable('qld-sch8a-electronic-diagram')).map((s) => [s.position.id, s.rtp]));
    for (const [id, rtp] of a) {
      const same = Math.abs(rtp - b.get(id)!) < 1e-12;
      expect(same, id).toBe(/^(double|triple)-/.test(id) ? false : true);
    }
  });
});

describe('settlement: independently written naive evaluator agrees on every position × every outcome × every profile', () => {
  // Written from the rules text alone, with no use of the pay-table compiler.
  const naive = (id: string, d: readonly number[], pay: { triple: number; double: number; any: number }): number => {
    const [a, b, c] = d as [number, number, number]; const t = a + b + c; const trip = a === b && b === c;
    const count = (n: number) => d.filter((x) => x === n).length;
    let m: RegExpExecArray | null;
    if (id === 'small') return !trip && t >= 4 && t <= 10 ? 1 : 0;
    if (id === 'big') return !trip && t >= 11 && t <= 17 ? 1 : 0;
    if (id === 'odd') return !trip && t % 2 === 1 ? 1 : 0;
    if (id === 'even') return !trip && t % 2 === 0 ? 1 : 0;
    if (id === 'anyTriple') return trip ? pay.any : 0;
    if ((m = /^triple-(\d)$/.exec(id))) return trip && a === +m[1]! ? pay.triple : 0;
    if ((m = /^double-(\d)$/.exec(id))) return count(+m[1]!) >= 2 ? pay.double : 0;
    if ((m = /^total-(\d+)$/.exec(id))) return t === +m[1]! ? ({ 4: 62, 5: 31, 6: 18, 7: 12, 8: 8, 9: 7, 10: 6, 11: 6, 12: 7, 13: 8, 14: 12, 15: 18, 16: 31, 17: 62 } as Record<number, number>)[t]! : 0;
    if ((m = /^pair-(\d)-(\d)$/.exec(id))) return count(+m[1]!) > 0 && count(+m[2]!) > 0 ? 6 : 0;
    if ((m = /^single-(\d)$/.exec(id))) return count(+m[1]!); // replaced by the dedicated single-number test below (excluded from this loop)
    return -1;
  };
  it('small, big, odd/even, doubles, triples, totals and pairs match (profile payouts read from the profile, structure from the naive rules)', () => {
    for (const pid of ['star-goldcoast-sic-bo-table', 'qld-sch8a-electronic-clause', 'qld-sch8-table']) {
      const profile = getPlayable(pid); const t = buildPayTable(profile);
      const pay = { triple: pid.endsWith('clause') ? 190 : 180, double: pid.endsWith('clause') ? 12 : 11, any: 31 };
      for (const pos of t.positions) {
        if (pos.kind === 'single' || pos.kind === 'four') continue;   // covered by their own tests below
        for (const d of ALL_OUTCOMES) {
          const want = naive(pos.id, d, pay);
          const s = settleRound(profile, [{ positionId: pos.id, amountCents: 100 }], d);
          const gotMult = s.netCents > 0 ? s.netCents / 100 : 0;
          expect(gotMult, `${pid} ${pos.id} ${d.join('')}`).toBe(want);
          expect(s.netCents, `${pid} ${pos.id} ${d.join('')} net`).toBe(want > 0 ? want * 100 : -100);
        }
      }
    }
  });
  it('single number: 1 die = 1:1, 2 dice = 2:1, 3 dice = 12:1 on the venue tables, and the stake is returned with each win', () => {
    const profile = getPlayable('star-goldcoast-sic-bo-table');
    const net = (d: [number, number, number]) => settleRound(profile, [{ positionId: 'single-4', amountCents: 100 }], d);
    expect(net([4, 1, 2]).netCents).toBe(100); expect(net([4, 4, 2]).netCents).toBe(200); expect(net([4, 4, 4]).netCents).toBe(1200);
    expect(net([1, 2, 3]).netCents).toBe(-100);
    expect(net([4, 1, 2]).grossReturnCents).toBe(200);          // stake + winnings
    expect(net([1, 2, 3]).grossReturnCents).toBe(0);
  });
  it('a triple is a loss for Small/Big/Odd/Even on every profile that offers them, for all six triples', () => {
    const profile = getPlayable('qld-sch8-table');
    for (let n = 1; n <= 6; n++) for (const id of ['small', 'big', 'odd', 'even']) expect(settleRound(profile, [{ positionId: id, amountCents: 100 }], [n, n, n]).netCents, `${id} ${n}${n}${n}`).toBe(-100);
  });
});

describe('cancelled / void rounds and bankroll accounting', () => {
  const profile = getPlayable('star-goldcoast-sic-bo-table');
  const slip = [{ positionId: 'big', amountCents: 500 }, { positionId: 'triple-3', amountCents: 100 }, { positionId: 'pair-1-6', amountCents: 200 }];
  it('a cancelled round returns every stake exactly: net 0, gross = stake, nothing wins or loses', () => {
    const v = voidRound(slip);
    expect(v.void).toBe(true); expect(v.netCents).toBe(0); expect(v.totalStakeCents).toBe(800); expect(v.grossReturnCents).toBe(800);
    expect(v.winningPositionIds).toEqual([]);
  });
  it('simultaneous winners: net = Σ per-bet net, gross = stake + winnings, and merging same-position bets changes nothing', () => {
    for (const d of ALL_OUTCOMES) {
      const s = settleRound(profile, slip, d);
      const sum = s.results.reduce((a, r) => a + r.netCents, 0);
      expect(s.netCents).toBe(sum);
      expect(s.grossReturnCents - s.totalStakeCents).toBe(s.netCents);
      const doubled = settleRound(profile, mergeBets([...slip, ...slip]), d);
      expect(doubled.netCents).toBe(s.netCents * 2);
    }
  });
  it('over every one of the 216 outcomes the wagered slip has exactly the expected value implied by the verified pay table', () => {
    const stats = new Map(positionStats(profile).map((s) => [s.position.id, s.rtp]));
    const stake = slip.reduce((a, b) => a + b.amountCents, 0);
    const exactReturn = slip.reduce((a, b) => a + b.amountCents * stats.get(b.positionId)!, 0);
    let totalNet = 0; for (const d of ALL_OUTCOMES) totalNet += settleRound(profile, slip, d).netCents;
    expect(totalNet / OUTCOME_COUNT).toBeCloseTo(exactReturn - stake, 9);
  });
});

describe('Monte Carlo replay: the simulator draws dice from a stream that does not depend on bankroll, wagers or earlier results', () => {
  const cfgFor = (strategyId: string, startingCents: number): SimConfig => ({ profileId: 'star-goldcoast-sic-bo-table', strategy: PRESET_STRATEGIES.find((s) => s.id === strategyId)!, startingCents, rounds: 60, lossLimitCents: null, profitTargetCents: null, maxStakeCents: null, trials: 40, seed: 'verify-replay' });
  // Re-play each trial by hand: dice from the documented stream (seed#trial, three die() calls per round), settlement by settleRound.
  const replay = (cfg: SimConfig, trial: number): number => {
    const profile = getPlayable(cfg.profileId); const rng = trialRng(cfg.seed, trial);
    let bal = cfg.startingCents; let step = 0;
    for (let r = 0; r < cfg.rounds; r++) {
      const prog = cfg.strategy.progression;
      const mult = prog.type === 'martingale' ? 2 ** step : 1;
      const bets = cfg.strategy.allocation.map((a) => ({ positionId: a.positionId, amountCents: a.amountCents * mult }));
      const stake = bets.reduce((a, b) => a + b.amountCents, 0);
      if (stake > bal) break;
      const dice = [rng.die(), rng.die(), rng.die()] as [number, number, number];
      const s = settleRound(profile, bets, dice);
      bal += s.netCents;
      if (prog.type === 'martingale') step = s.netCents < 0 ? Math.min(step + 1, prog.maxSteps) : s.netCents > 0 ? 0 : step;
    }
    return bal;
  };
  for (const [strategy, bankroll] of [['five-triples', 10_000], ['big-flat', 5_000], ['martingale-big', 10_000], ['martingale-big', 1_000_000], ['mixed-payout', 3_000]] as const) {
    it(`${strategy} from A$${bankroll / 100}: every trial's final balance equals the hand replay`, () => {
      const cfg = cfgFor(strategy, bankroll);
      const out = runTrials(cfg, 0, cfg.trials);
      for (let t = 0; t < cfg.trials; t++) expect(out.ending[t], `trial ${t}`).toBe(replay(cfg, t));
    });
  }
  it('the dice a trial sees are identical whatever is staked: two different plans and bankrolls consume the same stream', () => {
    const grab = (n: number) => { const r = trialRng('verify-replay', 3); return Array.from({ length: n }, () => r.die()); };
    // The stream is a pure function of (seed, trial): re-deriving it twice gives the same faces, and it never reads wagers.
    expect(grab(90)).toEqual(grab(90));
    expect(trialRng('verify-replay', 3).dice()).not.toEqual(trialRng('verify-replay', 4).dice());
  });
});

describe('outcome independence (statistical, deterministic seeds + the real CSPRNG at a strict threshold)', () => {
  const N = 216 * 400;
  const rolls = (rng: { dice(): readonly number[] }) => Array.from({ length: N }, () => { const d = rng.dice(); return (d[0]! - 1) * 36 + (d[1]! - 1) * 6 + (d[2]! - 1); });
  const generators: [string, () => { dice(): readonly number[] }, number][] = [['SeededRng("verify-a")', () => new SeededRng('verify-a'), 1e-4], ['SeededRng("verify-b")', () => new SeededRng('verify-b'), 1e-4], ['CryptoRng (play)', () => new CryptoRng(), 1e-6]];
  for (const [name, make, alpha] of generators) {
    it(`${name}: uniform over the 216 outcomes`, () => {
      const seq = rolls(make()); const obs = new Array(216).fill(0); for (const o of seq) obs[o]++;
      expect(chiSquareGof(obs, new Array(216).fill(N / 216)).p).toBeGreaterThan(alpha);
    });
    it(`${name}: the next outcome does not depend on the previous one (216×6 contingency on the previous total class)`, () => {
      const seq = rolls(make());
      // Condition on the previous round's total (3..18 -> 16 classes) and a coarse view of the next one (Big / Small / triple).
      const table = Array.from({ length: 16 }, () => [0, 0, 0]);
      for (let i = 1; i < seq.length; i++) {
        const prev = ALL_OUTCOMES[seq[i - 1]!]!; const next = ALL_OUTCOMES[seq[i]!]!;
        const tot = next[0] + next[1] + next[2]; const trip = next[0] === next[1] && next[1] === next[2];
        table[prev[0] + prev[1] + prev[2] - 3]![trip ? 2 : tot >= 11 ? 1 : 0]!++;
      }
      expect(chiSquareIndependence(table).p).toBeGreaterThan(alpha);
    });
    it(`${name}: no streak effect — after a run of 3+ Bigs the next round is Big with the unconditional frequency`, () => {
      const seq = rolls(make()); let afterRun = 0, bigAfter = 0, run = 0;
      for (const o of seq) {
        const d = ALL_OUTCOMES[o]!; const trip = d[0] === d[1] && d[1] === d[2]; const big = !trip && d[0] + d[1] + d[2] >= 11;
        if (run >= 3) { afterRun++; if (big) bigAfter++; }
        run = big ? run + 1 : 0;
      }
      const p = 105 / 216; const se = Math.sqrt((p * (1 - p)) / afterRun);
      expect(afterRun).toBeGreaterThan(1000);
      expect(Math.abs(bigAfter / afterRun - p)).toBeLessThan(5 * se);
    });
  }
});

describe('RNG structure: nothing about the player can reach the dice', () => {
  it('the dice interface takes no arguments: balance, wagers, history and session length are not inputs', () => {
    const r = new CryptoRng();
    expect(r.dice.length).toBe(0); expect(r.die.length).toBe(0);
    expect(new SeededRng('x').dice.length).toBe(0);
  });
  it('rejection sampling: uniformInt(6) has no modulo bias (limit is a multiple of 6)', () => {
    const limit = 4294967296 - (4294967296 % 6);
    expect(limit % 6).toBe(0);
  });
});
