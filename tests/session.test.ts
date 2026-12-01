import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { applyRound, endSession, isBudgetExhausted, reconcile, sessionStats, startSession } from '../src/game/session';
import { getPlayable } from '../src/rules';
import { CryptoRng } from '../src/rng';
import { parseHistorical, parseHistoricalCsv, parseHistoricalJson, parseCsvText } from '../src/providers/historical';
import { manualToCsv, validateManualEntry } from '../src/providers/manual';
import { LiveSettlementGuard, LIVE_FEED_AVAILABLE } from '../src/providers/live';
import { formatAUD, parseDollarsToCents } from '../src/engine/money';
import type { Dice } from '../src/engine/types';

const profile = getPlayable('qld-sch8a-electronic-diagram');
const S = (c = 10_000) => startSession({ profile, mode: 'simulated', startingCents: c });

describe('virtual bankroll', () => {
  it('default flow: wager, settle, reconcile', () => {
    let s = S();
    s = applyRound(s, profile, [{ positionId: 'big', amountCents: 500 }], [6, 5, 3]);
    expect(s.balanceCents).toBe(10_500);
    s = applyRound(s, profile, [{ positionId: 'big', amountCents: 500 }, { positionId: 'anyTriple', amountCents: 100 }], [1, 2, 3]);
    expect(s.balanceCents).toBe(9_900);
    expect(reconcile(s)).toEqual({ ok: true, problems: [] });
    const st = sessionStats(s);
    expect(st.turnoverCents).toBe(1100);
    expect(st.returnsCents).toBe(1000);
    expect(st.netCents).toBe(-100);
    expect(st.highestCents).toBe(10_500);
    expect(st.lowestCents).toBe(9_900);
    expect(st.maxDrawdownCents).toBe(600);
    expect(st.lastRoundNetCents).toBe(-600);
  });
  it('refuses to wager more than the balance or on a finished session; never goes negative', () => {
    let s = S(300);
    expect(() => applyRound(s, profile, [{ positionId: 'big', amountCents: 400 }], [1, 2, 3])).toThrow(/exceeds available/);
    s = applyRound(s, profile, [{ positionId: 'big', amountCents: 300 }], [1, 2, 3]);
    expect(s.balanceCents).toBe(0);
    expect(isBudgetExhausted(s, profile)).toBe(true);
    s = endSession(s, 'budget-exhausted');
    expect(s.endedAt).toBeTruthy();
    expect(() => applyRound(s, profile, [{ positionId: 'big', amountCents: 100 }], [1, 2, 3])).toThrow(/ended/);
  });
  it('no-spin round returns stakes', () => {
    const s = applyRound(S(), profile, [{ positionId: 'big', amountCents: 500 }], null);
    expect(s.balanceCents).toBe(10_000);
    expect(s.rounds[0]!.settlement.void).toBe(true);
    expect(sessionStats(s).voidRounds).toBe(1);
  });
  it('labels sessions honestly by data source', () => {
    expect(S().dataLabel).toBe('SIMULATED RESULTS');
    expect(S().retrospective).toBe(false);
    const h = startSession({ profile, mode: 'historical', startingCents: 10_000 });
    expect(h.retrospective).toBe(true);
    expect(h.dataLabel).toMatch(/USER-SUPPLIED/);
    expect(startSession({ profile, mode: 'manual', startingCents: 10_000 }).retrospective).toBe(true);
  });
  it('property: over random play the wallet always reconciles and is never negative', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom('small', 'big', 'anyTriple', 'triple-3', 'total-10', 'pair-1-2'), fc.integer({ min: 1, max: 30 })), { minLength: 1, maxLength: 5 }), fc.integer({ min: 1, max: 60 }), (picks, rounds) => {
        let s = S(5_000);
        const rng = new CryptoRng();
        for (let r = 0; r < rounds; r++) {
          const bets = picks.map(([positionId, units]) => ({ positionId, amountCents: units * 100 }));
          const total = new Set(picks.map((p) => p[0])).size === picks.length ? bets.reduce((t, b) => t + b.amountCents, 0) : Infinity;
          if (total > s.balanceCents) break;
          s = applyRound(s, profile, bets, rng.dice());
        }
        expect(reconcile(s).ok).toBe(true);
        expect(s.balanceCents).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 60 },
    );
  });
});

describe('money helpers', () => {
  it('formats and parses cents without floats', () => {
    expect(formatAUD(12345)).toBe('A$123.45');
    expect(formatAUD(-5, { sign: true })).toBe('−A$0.05');
    expect(formatAUD(100, { sign: true })).toBe('+A$1.00');
    expect(parseDollarsToCents('12.5')).toBe(1250);
    expect(parseDollarsToCents('0.07')).toBe(7);
    expect(parseDollarsToCents('1.234')).toBeNull();
    expect(parseDollarsToCents('-3')).toBeNull();
    expect(parseDollarsToCents('abc')).toBeNull();
  });
});

describe('historical import (Mode C)', () => {
  const head = 'roundId,timestamp,casino,gameProfile,table,dice1,dice2,dice3,dataSource\n';
  it('parses valid CSV with quotes, preserves order', () => {
    const r = parseHistoricalCsv(head + 'R1,2026-01-01T10:00:00Z,"Casino, Example",P,T1,1,2,3,obs\nR2,2026-01-01T10:01:00Z,Casino,P,,6,6,6,obs\n');
    expect(r.issues).toEqual([]);
    expect(r.records.map((x) => x.roundId)).toEqual(['R1', 'R2']);
    expect(r.records[0]!.casino).toBe('Casino, Example');
    expect(r.records[1]!.dice).toEqual([6, 6, 6]);
    expect(r.records[1]!.seq).toBe(2);
  });
  it('flags invalid dice, malformed timestamps, missing fields, duplicates and conflicting IDs', () => {
    const r = parseHistoricalCsv(head + [
      'R1,2026-01-01T10:00:00Z,C,P,,1,2,3,obs',
      'R1,2026-01-01T10:00:00Z,C,P,,1,2,3,obs', // exact duplicate
      'R1,2026-01-01T10:00:00Z,C,P,,4,2,3,obs', // same id, different dice
      'R2,not-a-date,C,P,,1,2,3,obs',
      'R3,2026-01-01T10:02:00Z,C,P,,7,2,3,obs',
      'R4,2026-01-01T10:03:00Z,C,P,,1,2,,obs',
      'R5,2026-01-01T09:00:00Z,C,P,,1,1,1,obs', // out-of-order timestamp (warning only)
    ].join('\n'));
    expect(r.records.map((x) => x.roundId)).toEqual(['R1', 'R5']);
    expect(r.duplicatesRemoved).toBe(1);
    expect(r.rowsRejected).toBe(4);
    const msgs = r.issues.map((i) => i.message).join('|');
    expect(msgs).toMatch(/duplicate/i); expect(msgs).toMatch(/Malformed timestamp/); expect(msgs).toMatch(/Invalid dice/); expect(msgs).toMatch(/Missing required/); expect(msgs).toMatch(/earlier than the previous/);
    expect(r.issues.find((i) => i.line === 8)?.severity).toBe('warning');
  });
  it('rejects headers missing required columns and empty files', () => {
    expect(parseHistoricalCsv('a,b\n1,2\n').issues.some((i) => /lacks required/.test(i.message))).toBe(true);
    expect(parseHistoricalCsv('').records).toEqual([]);
  });
  it('parses JSON arrays, {records:[]}, dice arrays and rejects garbage', () => {
    const rec = { roundId: 'J1', timestamp: '2026-02-01T00:00:00Z', casino: 'C', gameProfile: 'P', dice: [2, 3, 4], dataSource: 'obs' };
    expect(parseHistoricalJson(JSON.stringify([rec])).records[0]!.dice).toEqual([2, 3, 4]);
    expect(parseHistoricalJson(JSON.stringify({ records: [rec] })).records.length).toBe(1);
    expect(parseHistoricalJson('{nope').issues[0]!.message).toMatch(/Invalid JSON/);
    expect(parseHistoricalJson('{"a":1}').records).toEqual([]);
    expect(parseHistorical('x.json', JSON.stringify([rec])).records.length).toBe(1);
  });
  it('csv parser handles CRLF, escaped quotes and BOM', () => {
    expect(parseCsvText('﻿a,b\r\n"x ""y""",z\r\n')).toEqual([['a', 'b'], ['x "y"', 'z']]);
  });
});

describe('manual entry (Mode D)', () => {
  const ok = { d1: '1', d2: '5', d3: '6', observedAt: '2026-01-01T10:00:00Z', casino: 'C', gameProfile: 'P', notes: 'note, with comma' };
  it('validates dice, time, casino, profile', () => {
    expect(validateManualEntry(ok).ok).toBe(true);
    expect(validateManualEntry({ ...ok, d1: '0' }).ok).toBe(false);
    expect(validateManualEntry({ ...ok, d2: '7' }).ok).toBe(false);
    expect(validateManualEntry({ ...ok, d3: 'x' }).ok).toBe(false);
    expect(validateManualEntry({ ...ok, observedAt: '' }).ok).toBe(false);
    expect(validateManualEntry({ ...ok, observedAt: '2999-01-01T00:00:00Z' }).ok).toBe(false);
    expect(validateManualEntry({ ...ok, casino: ' ' }).ok).toBe(false);
  });
  it('exports CSV that the historical importer can read back', () => {
    const v = validateManualEntry(ok);
    if (!v.ok) throw new Error('unexpected');
    const csv = manualToCsv([{ id: 'M1', recordedAt: 'x', ...v.value }]);
    expect(csv).toContain('"note, with comma"');
    const back = parseHistoricalCsv(csv);
    expect(back.issues).toEqual([]);
    expect(back.records[0]!.dice).toEqual([1, 5, 6]);
  });
});

describe('live-result safety layer — MOCKED events only (no real feed exists)', () => {
  const id = { venue: 'Mock Venue', table: 'MOCK-T1', provider: 'mock-provider' };
  const ev = (o: object = {}) => ({ roundId: 'R1', seq: 1, ...id, dice: [1, 2, 3] as unknown, timestamp: new Date(1_000_000).toISOString(), ...o });
  const NOW = 1_000_500;
  it('the live mode is honestly unavailable', () => { expect(LIVE_FEED_AVAILABLE).toBe(false); });
  it('accepts a valid event only after bets are locked, then rejects duplicate settlement', () => {
    const g = new LiveSettlementGuard(id);
    expect(g.evaluate(ev(), NOW)).toEqual({ accept: false, reason: 'not-locked' });
    g.lockBets('R1', 999_900);
    const v = g.evaluate(ev(), NOW);
    expect(v.accept).toBe(true);
    if (v.accept) { expect(v.dice).toEqual([1, 2, 3]); expect(v.latencyMs).toBe(500); }
    g.commit('R1', 1);
    expect(g.evaluate(ev(), NOW)).toEqual({ accept: false, reason: 'already-settled' });
    expect(() => g.commit('R1', 1)).toThrow();
  });
  it('rejects wrong table/venue/provider, invalid dice, malformed events', () => {
    const g = new LiveSettlementGuard(id); g.lockBets('R1', 0);
    expect(g.evaluate(ev({ table: 'OTHER' }), NOW)).toEqual({ accept: false, reason: 'wrong-source' });
    expect(g.evaluate(ev({ venue: 'The Star Gold Coast' }), NOW)).toEqual({ accept: false, reason: 'wrong-source' });
    expect(g.evaluate(ev({ dice: [1, 2, 7] }), NOW)).toEqual({ accept: false, reason: 'bad-dice' });
    expect(g.evaluate(ev({ dice: 'x' }), NOW)).toEqual({ accept: false, reason: 'bad-dice' });
    expect(g.evaluate(null, NOW)).toEqual({ accept: false, reason: 'invalid-event' });
    expect(g.evaluate(ev({ timestamp: 'nonsense' }), NOW)).toEqual({ accept: false, reason: 'invalid-event' });
  });
  it('rejects stale, future-stamped and pre-lock results, out-of-order and duplicate sequence numbers; counts missing rounds', () => {
    const g = new LiveSettlementGuard(id, 30_000);
    g.lockBets('R1', 999_900); g.lockBets('R2', 999_950); g.lockBets('R5', 999_950);
    expect(g.evaluate(ev({ timestamp: new Date(1_000_000 - 40_000).toISOString() }), NOW)).toEqual({ accept: false, reason: 'stale' });
    expect(g.evaluate(ev({ timestamp: new Date(NOW + 60_000).toISOString() }), NOW)).toEqual({ accept: false, reason: 'future-timestamp' });
    expect(g.evaluate(ev({ timestamp: new Date(999_000).toISOString() }), NOW)).toEqual({ accept: false, reason: 'stale' }); // before lock
    g.commit('R1', 1);
    g.lockBets('R3', 999_950);
    expect(g.evaluate(ev({ roundId: 'R2', seq: 1 }), NOW)).toEqual({ accept: false, reason: 'duplicate' });
    g.commit('R2', 3);
    expect(g.evaluate(ev({ roundId: 'R3', seq: 2 }), NOW)).toEqual({ accept: false, reason: 'out-of-order' });
    expect(g.missingBefore(7)).toBe(3);
  });
  it('cannot lock the same round twice', () => {
    const g = new LiveSettlementGuard(id); g.lockBets('R1', 1);
    expect(() => g.lockBets('R1', 2)).toThrow();
  });
});

describe('dice type sanity', () => {
  it('CryptoRng dice are valid triples', () => {
    const r = new CryptoRng();
    for (let i = 0; i < 100; i++) { const d: Dice = r.dice(); expect(d.every((x) => x >= 1 && x <= 6)).toBe(true); }
  });
});
