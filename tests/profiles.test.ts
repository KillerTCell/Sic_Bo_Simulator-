import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ALL_PROFILES, CASINOS, DEFAULT_PROFILE_ID, EVIDENCE, PLAYABLE_PROFILES, getPlayable, getProfile, isPlayable, profilesForCasino, resolveProfileId, validateProfile } from '../src/rules';
import { settleRound } from '../src/engine/core';
import type { RuleProfile } from '../src/engine/types';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const sha = (p: string) => createHash('sha256').update(readFileSync(new URL(`../${p}`, import.meta.url))).digest('hex');
const research = JSON.parse(read('research/sicbo_verified_rules.json'));

describe('rules are built from the research files', () => {
  it('src/rules copies are byte-identical to the research originals', () => {
    expect(sha('src/rules/sicbo_verified_rules.json')).toBe(sha('research/sicbo_verified_rules.json'));
  });
  it('evidence register JSON matches the research CSV (ids, classifications)', () => {
    const rows = read('research/Sic_Bo_Evidence_Register.csv').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
    const ids = rows.slice(1).map((r) => /^(E\d{3}),/.exec(r)![1]!);
    expect(Object.keys(EVIDENCE).sort()).toEqual([...ids].sort());
    expect(Object.keys(EVIDENCE)).toHaveLength(67);
    for (const e of Object.values(EVIDENCE)) expect(['VERIFIED', 'CORROBORATED', 'PROVISIONAL', 'UNKNOWN', 'CONTRADICTED']).toContain(e.classification);
  });
  it('every evidence id referenced by a profile resolves', () => {
    for (const p of ALL_PROFILES) for (const id of [...p.evidenceIds, ...p.fieldEvidence.flatMap((f) => f.evidence)]) expect(EVIDENCE[id], `${p.id} cites ${id}`).toBeDefined();
  });
  it('every profile passes structural validation and unplayable profiles cannot be activated', () => {
    for (const p of ALL_PROFILES) expect(validateProfile(p), p.id).toEqual([]);
    for (const p of ALL_PROFILES.filter((x) => !isPlayable(x))) { expect(() => getPlayable(p.id)).toThrow(/not playable/); expect(p.unavailableReason).toBeTruthy(); }
  });
  it('tampered or incomplete rule sets are rejected (unsupported rules cannot silently activate)', () => {
    const base = getPlayable('qld-sch8a-electronic-clause');
    const clone = (f: (p: RuleProfile) => void) => { const c = structuredClone(base) as RuleProfile; f(c); return validateProfile(c); };
    expect(clone((p) => { delete p.payouts!.total['10']; })).not.toEqual([]);
    expect(clone((p) => { p.payouts!.triple = 0; })).not.toEqual([]);
    expect(clone((p) => { p.offered.oddEven = true; })).not.toEqual([]);                     // odd/even flag without payouts
    expect(clone((p) => { p.payouts!.odd = 1; p.payouts!.even = 1; })).not.toEqual([]);      // payouts without flag
    expect(clone((p) => { p.payouts!.fourNumber = 7; })).not.toEqual([]);
    expect(clone((p) => { p.doubleRule.tripleCountsAsDouble = false; })).not.toEqual([]);
    expect(() => settleRound(base, [{ positionId: 'odd', amountCents: 100 }], [1, 2, 3])).toThrow(/not offered/);
  });
  it('unknown values stay unknown: limits, chips, multipliers, jackpot are never verified and never invented', () => {
    for (const p of ALL_PROFILES) { expect(p.limitsClassification).toBe('UNKNOWN'); expect(p.bonus.modelled).toBe(false); expect(p.timing.wageringPeriodSeconds).toBeNull(); expect(p.timing.wageringPeriodClassification).toBe('UNKNOWN'); }
    const walk = (o: unknown, path: string) => {
      if (Array.isArray(o)) o.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (o && typeof o === 'object') {
        const r = o as Record<string, unknown>;
        if (r.classification === 'UNKNOWN' && 'value' in r) expect(r.value, path).toBeNull();
        Object.entries(r).forEach(([k, v]) => walk(v, `${path}.${k}`));
      }
    };
    walk(research, 'research');
  });
});

describe('profile set and casino separation', () => {
  it('has the expected profiles, grouped by casino', () => {
    expect(PLAYABLE_PROFILES.map((p) => p.id).sort()).toEqual(['qld-sch8-table', 'qld-sch8a-electronic-clause', 'qld-sch8a-electronic-diagram', 'star-brisbane-sic-bo-table', 'star-goldcoast-electronic-sic-bo', 'star-goldcoast-lucky-sic-bo', 'star-goldcoast-sic-bo-table'].sort());
    expect(ALL_PROFILES.filter((p) => !isPlayable(p)).map((p) => p.id)).toEqual(['star-brisbane-electronic-sic-bo']);
    expect(CASINOS).toEqual(['The Star Gold Coast', 'The Star Brisbane', 'Queensland rules simulation']);
    expect(profilesForCasino('The Star Gold Coast').map((p) => p.id).sort()).toEqual(['star-goldcoast-electronic-sic-bo', 'star-goldcoast-lucky-sic-bo', 'star-goldcoast-sic-bo-table']);
    expect(profilesForCasino('The Star Brisbane').map((p) => p.id).sort()).toEqual(['star-brisbane-electronic-sic-bo', 'star-brisbane-sic-bo-table']);
  });
  it('default is the VERIFIED Gold Coast dealer table; unknown saved ids fall back to it', () => {
    expect(DEFAULT_PROFILE_ID).toBe('star-goldcoast-sic-bo-table');
    expect(getPlayable(DEFAULT_PROFILE_ID).badge).toBe('VERIFIED');
    expect(resolveProfileId('no-such-profile')).toBe(DEFAULT_PROFILE_ID);
    expect(resolveProfileId('star-brisbane-electronic-sic-bo')).toBe(DEFAULT_PROFILE_ID);
    expect(resolveProfileId('qld-sch8a-electronic-diagram')).toBe('qld-sch8a-electronic-diagram');
  });
  it('comparator documents (Star Sydney NSW, Crown) are never selectable profiles', () => {
    const refs = research.reference_configs.map((r: { id: string }) => r.id);
    for (const id of refs) if (/sydney|crown/.test(id)) expect(ALL_PROFILES.some((p) => p.id === id)).toBe(false);
    expect(ALL_PROFILES.every((p) => !/sydney|crown/i.test(p.id))).toBe(true);
  });
  it('Gold Coast and Brisbane table profiles are separate objects with separate evidence but identical verified payouts', () => {
    const gc = getPlayable('star-goldcoast-sic-bo-table'), br = getPlayable('star-brisbane-sic-bo-table');
    expect(gc).not.toBe(br);
    expect(gc.payouts).toEqual(br.payouts);
    expect(gc.evidenceIds).toContain('E031'); expect(gc.evidenceIds).not.toContain('E032');
    expect(br.evidenceIds).toContain('E032'); expect(br.evidenceIds).not.toContain('E031');
    expect(gc.casino).toBe('The Star Gold Coast'); expect(br.casino).toBe('The Star Brisbane');
    for (const p of [gc, br]) { expect(p.badge).toBe('VERIFIED'); expect(p.offered).toEqual({ oddEven: false, fourNumber: false }); expect(p.timing.shooter.enabled).toBe(false); }
  });
});

// Figures transcribed from each venue's own "How to play: Sic Bo" guide (PDF dated 2025-06, page 2, "Sic-bo with an
// automatic tumbler"; published under star.com.au/sites/default/files/2025-06/). Evidence IDs E031-E033 in
// research/Sic_Bo_Evidence_Register.csv. They are repeated here, independent of the rules JSON, so a change to the data
// file cannot silently change what the test expects.
const GUIDE_PAYOUTS = {
  small: 1, big: 1, triple: 180, anyTriple: 31, double: 11, pair: 6,
  totals: { 4: 62, 5: 31, 6: 18, 7: 12, 8: 8, 9: 7, 10: 6, 11: 6, 12: 7, 13: 8, 14: 12, 15: 18, 16: 31, 17: 62 } as Record<number, number>,
  single: { '1': 1, '2': 2, '3': 12 },
};

describe("payouts equal the figures printed in each venue's own guide", () => {
  for (const id of ['star-goldcoast-sic-bo-table', 'star-brisbane-sic-bo-table']) {
    it(id, () => {
      const p = getPlayable(id).payouts;
      const g = GUIDE_PAYOUTS;
      expect([p.small, p.big, p.triple, p.double, p.anyTriple, p.pair]).toEqual([g.small, g.big, g.triple, g.double, g.anyTriple, g.pair]);
      for (let t = 4; t <= 17; t++) expect(p.total[String(t)], `total ${t}`).toBe(g.totals[t]);
      expect(p.single).toEqual(g.single);
    });
  }
});

describe('electronic and simulation profiles are labelled with their true evidence status', () => {
  it('Lucky Sic Bo: 190:1 / 12:1 PROVISIONAL, supplier PROVISIONAL (never verified), 10 s shooter window, jackpot/multipliers not modelled', () => {
    const p = getPlayable('star-goldcoast-lucky-sic-bo');
    expect([p.payouts.triple, p.payouts.double]).toEqual([190, 12]);
    expect(p.tripleDoubleClassification).toBe('PROVISIONAL'); expect(p.badge).toBe('PROVISIONAL');
    expect(p.manufacturer.value).toMatch(/Aruze/); expect(p.manufacturer.classification).toBe('PROVISIONAL');
    expect(p.timing.shooter).toMatchObject({ enabled: true, windowSeconds: 10 });
    expect(p.conflict).toMatch(/190/);
    expect(p.offered).toEqual({ oddEven: false, fourNumber: false });
    expect(p.bonus.modelled).toBe(false);
  });
  it('no Star venue profile has a VERIFIED manufacturer', () => {
    for (const p of ALL_PROFILES.filter((x) => x.casino !== 'Queensland rules simulation')) expect(p.manufacturer.classification, p.id).not.toBe('VERIFIED');
  });
  it('Gold Coast electronic terminal is playable but contested; Brisbane electronic is unavailable with an honest reason', () => {
    const gc = getPlayable('star-goldcoast-electronic-sic-bo');
    expect(gc.tripleDoubleClassification).toBe('CONTRADICTED'); expect(gc.conflict).toBeTruthy();
    const br = getProfile('star-brisbane-electronic-sic-bo');
    expect(isPlayable(br)).toBe(false); expect(br.unavailableReason).toMatch(/Queensland rules simulation/);
  });
  it('Queensland simulation profiles: clause 190/12, diagram 180/11, statutory table adds odd/even/four-number', () => {
    const c = getPlayable('qld-sch8a-electronic-clause'), d = getPlayable('qld-sch8a-electronic-diagram'), t = getPlayable('qld-sch8-table');
    expect([c.payouts.triple, c.payouts.double]).toEqual([190, 12]); expect([d.payouts.triple, d.payouts.double]).toEqual([180, 11]);
    expect(t.offered).toEqual({ oddEven: true, fourNumber: true }); expect([t.payouts.odd, t.payouts.even, t.payouts.fourNumber]).toEqual([1, 1, 7]);
    for (const p of [c, d, t]) { expect(p.casino).toBe('Queensland rules simulation'); expect(p.venue).toBeNull(); expect(p.verificationNote).toMatch(/NO claim|no claim|not a venue/i); }
    expect(d.badge).toBe('CONTRADICTED');
  });
});

