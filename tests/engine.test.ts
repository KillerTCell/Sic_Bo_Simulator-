import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ALL_OUTCOMES, buildPositions, mergeBets, settleRound, validateBets, voidRound, outcomeIndex, outcomeFromIndex } from '../src/engine/core';
import { positionStats, sumDistribution } from '../src/engine/probability';
import { PLAYABLE_PROFILES, ALL_PROFILES, getPlayable, isPlayable } from '../src/rules';
import type { Dice, PlayableProfile } from '../src/engine/types';

/** Independent oracle: written from the Schedule 8 wording, using sorted arrays and string ids, not the engine's switch. */
function oracle(p: PlayableProfile, id: string, d: Dice): number {
  const s = [...d].sort();
  const sum = s[0]! + s[1]! + s[2]!;
  const trip = s[0] === s[2];
  const cnt = (f: number) => s.filter((x) => x === f).length;
  const [kind, a, b] = id.split('-');
  const A = Number(a), B = Number(b);
  const pay = p.payouts;
  switch (kind) {
    case 'small': return !trip && sum <= 10 ? pay.small : 0;
    case 'big': return !trip && sum >= 11 ? pay.big : 0;
    case 'odd': return !trip && sum % 2 === 1 ? pay.odd! : 0;
    case 'even': return !trip && sum % 2 === 0 ? pay.even! : 0;
    case 'anyTriple': return trip ? pay.anyTriple : 0;
    case 'triple': return trip && s[0] === A ? pay.triple : 0;
    case 'double': return cnt(A) >= 2 ? pay.double : 0;
    case 'total': return sum === A ? pay.total[String(A)]! : 0;
    case 'pair': return cnt(A) >= 1 && cnt(B) >= 1 ? pay.pair : 0;
    case 'single': return cnt(A) === 0 ? 0 : pay.single[String(cnt(A)) as '1']!;
    case 'four': {
      const set = a!.split('').map(Number);
      return new Set(s).size === 3 && s.every((x) => set.includes(x)) ? pay.fourNumber! : 0;
    }
  }
  throw new Error('bad id ' + id);
}

describe('profiles', () => {
  it('seven playable profiles and one honestly unavailable venue profile (details in profiles.test.ts)', () => {
    expect(PLAYABLE_PROFILES).toHaveLength(7);
    const un = ALL_PROFILES.filter((p) => !isPlayable(p));
    expect(un.map((p) => p.id)).toEqual(['star-brisbane-electronic-sic-bo']);
    for (const p of un) expect(p.unavailableReason).toBeTruthy();
  });
  it('encodes the verified Schedule 8(a) differences', () => {
    expect(getPlayable('qld-sch8-table').payouts.triple).toBe(180);
    expect(getPlayable('qld-sch8-table').payouts.double).toBe(11);
    expect(getPlayable('qld-sch8a-electronic-clause').payouts.triple).toBe(190);
    expect(getPlayable('qld-sch8a-electronic-clause').payouts.double).toBe(12);
    expect(getPlayable('qld-sch8a-electronic-clause').offered).toEqual({ oddEven: false, fourNumber: false });
    expect(getPlayable('qld-sch8-table').offered).toEqual({ oddEven: true, fourNumber: true });
  });
});

describe('outcome space', () => {
  it('enumerates exactly 216 unique ordered outcomes with index round-trip', () => {
    expect(ALL_OUTCOMES.length).toBe(216);
    expect(new Set(ALL_OUTCOMES.map((d) => d.join(''))).size).toBe(216);
    ALL_OUTCOMES.forEach((d, i) => { expect(outcomeIndex(d)).toBe(i); expect(outcomeFromIndex(i)).toEqual(d); });
  });
  it('sum distribution matches the known 1,3,6,10,15,21,25,27,27,25,21,15,10,6,3,1', () => {
    expect(sumDistribution().map((x) => x.count)).toEqual([1, 3, 6, 10, 15, 21, 25, 27, 27, 25, 21, 15, 10, 6, 3, 1]);
    expect(sumDistribution().reduce((s, x) => s + x.count, 0)).toBe(216);
  });
});

describe.each(PLAYABLE_PROFILES.map((p) => [p.id, p] as const))('exhaustive settlement: %s', (_id, profile) => {
  const positions = buildPositions(profile);

  it('matches the independent oracle for every position × all 216 outcomes', () => {
    for (const pos of positions)
      for (const d of ALL_OUTCOMES) {
        const odds = oracle(profile, pos.id, d);
        const s = settleRound(profile, [{ positionId: pos.id, amountCents: 100 }], d);
        expect(s.results[0]!.won, `${pos.id} ${d}`).toBe(odds > 0);
        expect(s.netCents, `${pos.id} ${d}`).toBe(odds > 0 ? 100 * odds : -100);
        expect(s.grossReturnCents).toBe(odds > 0 ? 100 * (odds + 1) : 0);
      }
  });

  it('winning-outcome counts match closed-form combinatorics', () => {
    const stats = new Map(positionStats(profile).map((s) => [s.position.id, s]));
    expect(stats.get('small')!.winCount).toBe(105);
    expect(stats.get('big')!.winCount).toBe(105);
    expect(stats.get('anyTriple')!.winCount).toBe(6);
    for (let f = 1; f <= 6; f++) {
      expect(stats.get(`triple-${f}`)!.winCount).toBe(1);
      expect(stats.get(`double-${f}`)!.winCount).toBe(16); // 15 exact pairs + the triple
      expect(stats.get(`single-${f}`)!.winCount).toBe(91);
    }
    const ways = [3, 6, 10, 15, 21, 25, 27, 27, 25, 21, 15, 10, 6, 3];
    ways.forEach((w, i) => expect(stats.get(`total-${i + 4}`)!.winCount).toBe(w));
    for (let a = 1; a <= 5; a++) for (let b = a + 1; b <= 6; b++) expect(stats.get(`pair-${a}-${b}`)!.winCount).toBe(30);
    // odd: 107 odd-total outcomes minus triples 3-3-3 and 5-5-5; even: 107 minus 2-2-2 and 4-4-4
    if (profile.offered.oddEven) { expect(stats.get('odd')!.winCount).toBe(105); expect(stats.get('even')!.winCount).toBe(105); }
    if (profile.offered.fourNumber) for (const id of ['four-1234', 'four-2345', 'four-2356', 'four-3456']) expect(stats.get(id)!.winCount).toBe(24);
  });

  it('probabilities sum to exactly 1 (216/216) and EV matches independent closed forms', () => {
    const p = profile.payouts;
    const stats = new Map(positionStats(profile).map((s) => [s.position.id, s]));
    for (const s of stats.values()) expect(s.winCount + s.loseCount).toBe(216);
    expect(stats.get('small')!.rtp).toBeCloseTo((105 * (1 + p.small)) / 216, 12);
    expect(stats.get('anyTriple')!.rtp).toBeCloseTo((6 * (1 + p.anyTriple)) / 216, 12);
    expect(stats.get('triple-3')!.rtp).toBeCloseTo((1 + p.triple) / 216, 12);
    expect(stats.get('double-3')!.rtp).toBeCloseTo((16 * (1 + p.double)) / 216, 12);
    expect(stats.get('total-9')!.rtp).toBeCloseTo((25 * (1 + p.total['9']!)) / 216, 12);
    expect(stats.get('pair-1-2')!.rtp).toBeCloseTo((30 * (1 + p.pair)) / 216, 12);
    // single number: 75 one-die, 15 two-die, 1 three-die outcomes
    expect(stats.get('single-4')!.rtp).toBeCloseTo((75 * (1 + p.single['1']) + 15 * (1 + p.single['2']) + 1 * (1 + p.single['3'])) / 216, 12);
    for (const s of stats.values()) {
      expect(s.rtp + s.houseEdge).toBeCloseTo(1, 12);
      expect(s.evPerUnit).toBeCloseTo(-s.houseEdge, 12);
    }
  });

  it('triple exceptions: any triple loses big/small/odd/even but wins totals, doubles, any triple', () => {
    for (let f = 1; f <= 6; f++) {
      const d: Dice = [f, f, f];
      const ids = ['small', 'big', ...(profile.offered.oddEven ? ['odd', 'even'] : [])];
      const s = settleRound(profile, ids.map((positionId) => ({ positionId, amountCents: 100 })), d);
      expect(s.winningPositionIds).toEqual([]);
      const w = settleRound(profile, [{ positionId: 'anyTriple', amountCents: 100 }, { positionId: `triple-${f}`, amountCents: 100 }, { positionId: `double-${f}`, amountCents: 100 }], d);
      expect(w.winningPositionIds.length).toBe(3);
    }
    // totals win on triples that land on 6, 9, 12, 15
    for (const f of [2, 3, 4, 5]) {
      const s = settleRound(profile, [{ positionId: `total-${f * 3}`, amountCents: 100 }], [f, f, f]);
      expect(s.results[0]!.won).toBe(true);
    }
  });
});

describe.each(['star-goldcoast-sic-bo-table', 'star-brisbane-sic-bo-table', 'qld-sch8-table'])('user-specified accounting examples, VERIFIED 180:1 profile %s (return 181)', (profileId) => {
  const t = getPlayable(profileId);
  const bets = (n: number) => Array.from({ length: n }, (_, i) => ({ positionId: `triple-${i + 1}`, amountCents: 100 }));
  it('one A$1 triple at 180:1 returns A$181 gross', () => {
    const s = settleRound(t, [{ positionId: 'triple-1', amountCents: 100 }], [1, 1, 1]);
    expect(s.grossReturnCents).toBe(18100);
    expect(s.netCents).toBe(18000);
  });
  it('five A$1 triples, one wins → net A$176', () => {
    expect(settleRound(t, bets(5), [3, 3, 3]).netCents).toBe(17600);
  });
  it('six A$1 triples, one wins → net A$175', () => {
    expect(settleRound(t, bets(6), [6, 6, 6]).netCents).toBe(17500);
  });
  it('same examples under 190:1 give A$186 and A$185', () => {
    const e = getPlayable('qld-sch8a-electronic-clause');
    expect(settleRound(e, bets(5), [3, 3, 3]).netCents).toBe(18600);
    expect(settleRound(e, bets(6), [6, 6, 6]).netCents).toBe(18500);
  });
  it('losing five triples costs A$5', () => {
    expect(settleRound(t, bets(5), [1, 2, 3]).netCents).toBe(-500);
  });
});

describe('simultaneous winners', () => {
  it('3,3,4 settles small, double-3, single-3 (2 dice), single-4, pair 3&4, total 10 together', () => {
    const p = getPlayable('qld-sch8a-electronic-diagram');
    const ids = ['small', 'big', 'double-3', 'double-4', 'single-3', 'single-4', 'single-5', 'pair-3-4', 'pair-1-2', 'total-10', 'total-11', 'anyTriple'];
    const s = settleRound(p, ids.map((positionId) => ({ positionId, amountCents: 500 })), [3, 3, 4]);
    expect(new Set(s.winningPositionIds)).toEqual(new Set(['small', 'double-3', 'single-3', 'single-4', 'pair-3-4', 'total-10']));
    // small 1, double 11, single-3 two dice 2, single-4 one die 1, pair 6, total 10 → 6
    const winNet = 500 * (1 + 11 + 2 + 1 + 6 + 6);
    const lossNet = -500 * 6;
    expect(s.netCents).toBe(winNet + lossNet);
    expect(s.grossReturnCents - s.totalStakeCents).toBe(s.netCents);
  });
  it('single number pays 12:1 only when all three dice show it', () => {
    const p = getPlayable('qld-sch8a-electronic-diagram');
    expect(settleRound(p, [{ positionId: 'single-2', amountCents: 100 }], [2, 2, 2]).netCents).toBe(1200);
    expect(settleRound(p, [{ positionId: 'single-2', amountCents: 100 }], [2, 2, 5]).netCents).toBe(200);
  });
  it('four-number wins once only on three distinct numbers from the set (physical table)', () => {
    const p = getPlayable('qld-sch8-table');
    const b = [{ positionId: 'four-1234', amountCents: 100 }];
    expect(settleRound(p, b, [1, 2, 3]).netCents).toBe(700);
    expect(settleRound(p, b, [4, 2, 1]).netCents).toBe(700);
    expect(settleRound(p, b, [1, 1, 2]).netCents).toBe(-100);
    expect(settleRound(p, b, [1, 2, 6]).netCents).toBe(-100);
  });
});

describe('guards and void rounds', () => {
  const p = getPlayable('qld-sch8a-electronic-diagram');
  it('rejects odd/even/four-number on electronic profiles', () => {
    for (const id of ['odd', 'even', 'four-1234']) expect(validateBets(p, [{ positionId: id, amountCents: 100 }], 10_000).ok).toBe(false);
    expect(() => settleRound(p, [{ positionId: 'odd', amountCents: 100 }], [1, 2, 3])).toThrow();
  });
  it('rejects invalid dice and non-integer amounts', () => {
    expect(() => settleRound(p, [], [0, 1, 2] as unknown as Dice)).toThrow();
    expect(() => settleRound(p, [{ positionId: 'small', amountCents: 1.5 }], [1, 2, 3])).toThrow();
  });
  it('enforces limits and available balance', () => {
    expect(validateBets(p, [{ positionId: 'small', amountCents: 50 }], 10_000).ok).toBe(false);
    expect(validateBets(p, [{ positionId: 'small', amountCents: 100 }], 99).ok).toBe(false);
    expect(validateBets(p, [{ positionId: 'small', amountCents: 100 }, { positionId: 'big', amountCents: 100 }], 200).ok).toBe(true);
    expect(validateBets(p, [{ positionId: 'small', amountCents: p.limits.maxBetCents + 1 }], 10 ** 9).ok).toBe(false);
  });
  it('void (no spin) returns stakes with zero net', () => {
    const s = voidRound([{ positionId: 'small', amountCents: 300 }, { positionId: 'big', amountCents: 200 }]);
    expect(s.netCents).toBe(0);
    expect(s.grossReturnCents).toBe(500);
    expect(s.void).toBe(true);
  });
  it('mergeBets sums wagers on the same position', () => {
    expect(mergeBets([{ positionId: 'small', amountCents: 100 }, { positionId: 'small', amountCents: 200 }])).toEqual([{ positionId: 'small', amountCents: 300 }]);
  });
});

describe('property: settlement accounting (fast-check)', () => {
  it('gross − stake = net = Σ per-bet net, winners are consistent, never throws for offered positions', () => {
    for (const profile of PLAYABLE_PROFILES) {
      const ids = buildPositions(profile).map((x) => x.id);
      fc.assert(
        fc.property(
          fc.array(fc.record({ i: fc.integer({ min: 0, max: ids.length - 1 }), a: fc.integer({ min: 1, max: 100_000 }) }), { maxLength: 12 }),
          fc.integer({ min: 0, max: 215 }),
          (raw, o) => {
            const bets = raw.map((r) => ({ positionId: ids[r.i]!, amountCents: r.a }));
            const s = settleRound(profile, bets, outcomeFromIndex(o));
            expect(s.netCents).toBe(s.results.reduce((t, r) => t + r.netCents, 0));
            expect(s.grossReturnCents - s.totalStakeCents).toBe(s.netCents);
            expect(s.netCents).toBeGreaterThanOrEqual(-s.totalStakeCents);
            expect(Number.isInteger(s.netCents)).toBe(true);
          },
        ),
        { numRuns: 300 },
      );
    }
  });
});

/**
 * INDEPENDENT oracle with HARD-CODED payouts transcribed from the venues' guides (not read from any app data file).
 * Every position � all 216 ordered outcomes � each VERIFIED venue profile.
 */
describe.each(['star-goldcoast-sic-bo-table', 'star-brisbane-sic-bo-table'])('hard-coded guide payouts, exhaustive: %s', (profileId) => {
  const TOTALS: Record<number, number> = { 4: 62, 5: 31, 6: 18, 7: 12, 8: 8, 9: 7, 10: 6, 11: 6, 12: 7, 13: 8, 14: 12, 15: 18, 16: 31, 17: 62 };
  const profile = getPlayable(profileId);
  const expectedOdds = (id: string, d: Dice): number => {
    const sum = d[0] + d[1] + d[2];
    const trip = d[0] === d[1] && d[1] === d[2];
    const n = (f: number) => d.filter((x) => x === f).length;
    const [k, a, b] = id.split('-');
    switch (k) {
      case 'small': return !trip && sum <= 10 ? 1 : 0;
      case 'big': return !trip && sum >= 11 ? 1 : 0;
      case 'anyTriple': return trip ? 31 : 0;
      case 'triple': return trip && d[0] === Number(a) ? 180 : 0;
      case 'double': return n(Number(a)) >= 2 ? 11 : 0;
      case 'total': return sum === Number(a) ? TOTALS[sum]! : 0;
      case 'pair': return n(Number(a)) > 0 && n(Number(b)) > 0 ? 6 : 0;
      case 'single': return [0, 1, 2, 12][n(Number(a))]!;
    }
    throw new Error(id);
  };
  it('settleRound equals the hard-coded oracle for all positions and outcomes; gross/net identities hold', () => {
    const ids = buildPositions(profile).map((p) => p.id);
    expect(ids).toHaveLength(50);
    for (const id of ids) for (const d of ALL_OUTCOMES) {
      const odds = expectedOdds(id, d);
      const s = settleRound(profile, [{ positionId: id, amountCents: 100 }], d);
      expect(s.netCents, `${id} ${d}`).toBe(odds > 0 ? 100 * odds : -100);
      expect(s.grossReturnCents).toBe(odds > 0 ? 100 * (odds + 1) : 0);   // winning stake returned once; losing stake deducted once
      expect(s.grossReturnCents - s.totalStakeCents).toBe(s.netCents);
    }
  });
  it('every position pays something on at least one outcome and no position wins on every outcome', () => {
    for (const id of buildPositions(profile).map((p) => p.id)) {
      const wins = ALL_OUTCOMES.filter((d) => expectedOdds(id, d) > 0).length;
      expect(wins, id).toBeGreaterThan(0); expect(wins, id).toBeLessThan(216);
    }
  });
});
