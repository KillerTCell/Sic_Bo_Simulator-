/**
 * Game profiles are BUILT FROM the research file `sicbo_verified_rules.json` (copied into this folder by
 * `npm run sync:research` and asserted identical by a unit test) so the app can never drift from the research.
 * Nothing about a casino is hard-coded here except presentation names and the clearly-labelled default limits.
 */
import raw from './sicbo_verified_rules.json';
import evidenceRaw from './evidence_register.json';
import type {
  CasinoName, Classification, EvidenceEntry, FieldEvidence, Limits, PlayableProfile, Payouts, ProfileKind, RuleProfile,
} from '../engine/types';

export const EVIDENCE = evidenceRaw as unknown as Record<string, EvidenceEntry>;
export const RULES_SCHEMA_VERSION = (raw as { schema_version: string }).schema_version;
export const RULES_GENERATED = (raw as { generated: string }).generated;

type Leaf<T = unknown> = { value: T; classification: Classification; evidence: string[]; note?: string };
interface GameJson {
  id: string; version: string; casino: string; variant: string; kind: string; overall_classification: Classification; confidence: string;
  manufacturer: { value: string | null; classification: Classification; evidence: string[]; note?: string };
  payouts: null | {
    small: Leaf<number>; big: Leaf<number>; specific_triple: Leaf<number>; any_triple: Leaf<number>; specific_double: Leaf<number>;
    totals: Record<string, Leaf<number>>; two_dice_combination: Leaf<number>; single_number: { one_die: Leaf<number>; two_dice: Leaf<number>; three_dice: Leaf<number> };
    odd: Leaf<number | null>; even: Leaf<number | null>; four_number_combination: Leaf<number | null>;
  };
  payout_alternative?: { note: string; specific_triple?: number; specific_double?: number; classification: Classification; evidence: string[] };
  round_timing: { shooter_window_seconds: Leaf<number | null> };
  sources: string[];
  known_limits_of_evidence: string[];
}
interface RefJson { id: string; role: string; source: string[]; classification: Classification; payouts: Record<string, number> }
const GAMES = (raw as unknown as { games: GameJson[] }).games;
const REFS = (raw as unknown as { reference_configs: RefJson[] }).reference_configs;
const game = (id: string) => { const g = GAMES.find((x) => x.id === id); if (!g) throw new Error(`rules JSON has no game ${id}`); return g; };
const ref = (id: string) => { const r = REFS.find((x) => x.id === id); if (!r) throw new Error(`rules JSON has no reference config ${id}`); return r; };

/** Defaults for limits and chips. NOT published by any casino (E071, E093): always labelled "configurable default". */
const DEFAULT_LIMITS: Limits = { minBetCents: 100, maxBetCents: 500_000, denominationsCents: [100, 200, 500, 1000, 2500, 10000], maxRoundTotalCents: null };

function payoutsFromGame(p: NonNullable<GameJson['payouts']>, over: { triple?: number; double?: number } = {}): Payouts {
  const out: Payouts = {
    small: p.small.value, big: p.big.value, anyTriple: p.any_triple.value, triple: over.triple ?? p.specific_triple.value, double: over.double ?? p.specific_double.value,
    total: Object.fromEntries(Object.entries(p.totals).map(([k, v]) => [k, v.value])), pair: p.two_dice_combination.value,
    single: { '1': p.single_number.one_die.value, '2': p.single_number.two_dice.value, '3': p.single_number.three_dice.value },
  };
  if (p.odd.value !== null) out.odd = p.odd.value;
  if (p.even.value !== null) out.even = p.even.value;
  if (p.four_number_combination.value !== null) out.fourNumber = p.four_number_combination.value;
  return out;
}

function fieldEvidence(p: NonNullable<GameJson['payouts']>, tripleDoubleClass: Classification, tdEvidence: string[]): FieldEvidence[] {
  const f = (field: string, l: Leaf<number | null>): FieldEvidence => ({ field, value: l.value === null ? 'not offered / not listed' : `${l.value} to 1`, classification: l.classification, evidence: l.evidence, note: l.note });
  const rows: FieldEvidence[] = [f('Small', p.small), f('Big', p.big),
    { field: 'Specific triple', value: `${p.specific_triple.value} to 1`, classification: tripleDoubleClass, evidence: tdEvidence },
    f('Any triple', p.any_triple),
    { field: 'Specific double', value: `${p.specific_double.value} to 1`, classification: tripleDoubleClass, evidence: tdEvidence },
    f('Two-dice combination', p.two_dice_combination),
    f('Single number — one die', p.single_number.one_die), f('Single number — two dice', p.single_number.two_dice), f('Single number — three dice', p.single_number.three_dice),
    f('Odd', p.odd), f('Even', p.even), f('Four-number combination', p.four_number_combination)];
  const t = Object.entries(p.totals);
  rows.push({ field: 'Dice totals 4–17', value: t.map(([k, v]) => `${k}:${v.value}`).join(' · '), classification: t[0]![1].classification, evidence: t[0]![1].evidence });
  return rows;
}

interface Def {
  id: string; name: string; short: string; casino: CasinoName; variant: string; kind: ProfileKind;
  from: { game: string } | { ref: string };
  shooter: boolean; shooterEvidence: string[]; extraNote?: string; conflict?: string; unavailableReason?: string;
  /** Qld simulation profiles: which reading of the contested figures. */
  override?: { triple: number; double: number };
  manufacturerNote?: string;
}

const CONFLICT = 'Schedule 8(a) clause 6 says doubles 12:1 and triples 190:1, but Diagram 8(a) in the same schedule and the venue table guides print 11:1 and 180:1. No document says which a given terminal pays (E006, E007). 190/12 is corroborated by The Star\'s NSW Aruze rules and Crown Melbourne\'s Lucky Sic Bo (E052, E053, E060).';

const DEFS: Def[] = [
  { id: 'star-goldcoast-sic-bo-table', name: 'The Star Gold Coast — Sic Bo (dealer table)', short: 'Gold Coast · Sic Bo table', casino: 'The Star Gold Coast', variant: 'Sic Bo — dealer table', kind: 'venue-table', from: { game: 'star-goldcoast-sic-bo-table' }, shooter: false, shooterEvidence: [] },
  { id: 'star-brisbane-sic-bo-table', name: 'The Star Brisbane — Sic Bo (dealer table)', short: 'Brisbane · Sic Bo table', casino: 'The Star Brisbane', variant: 'Sic Bo — dealer table', kind: 'venue-table', from: { game: 'star-brisbane-sic-bo-table' }, shooter: false, shooterEvidence: [] },
  { id: 'star-goldcoast-lucky-sic-bo', name: 'The Star Gold Coast — Lucky Sic Bo (electronic, shooter)', short: 'Gold Coast · Lucky Sic Bo', casino: 'The Star Gold Coast', variant: 'Lucky Sic Bo — electronic shooter game', kind: 'venue-electronic', from: { game: 'star-goldcoast-lucky-sic-bo' }, shooter: true, shooterEvidence: ['E008', 'E052'], conflict: CONFLICT },
  { id: 'star-goldcoast-electronic-sic-bo', name: 'The Star Gold Coast — Electronic Sic Bo (terminal)', short: 'Gold Coast · Electronic Sic Bo', casino: 'The Star Gold Coast', variant: 'Electronic Sic Bo — terminal (pay table contested)', kind: 'venue-electronic', from: { game: 'star-goldcoast-electronic-sic-bo' }, shooter: true, shooterEvidence: ['E008'], conflict: CONFLICT },
  { id: 'star-brisbane-electronic-sic-bo', name: 'The Star Brisbane — Electronic Sic Bo (terminal)', short: 'Brisbane · Electronic Sic Bo', casino: 'The Star Brisbane', variant: 'Electronic Sic Bo — terminal', kind: 'venue-electronic', from: { game: 'star-brisbane-electronic-sic-bo' }, shooter: true, shooterEvidence: ['E008'],
    unavailableReason: 'The Star Brisbane\'s guide says Sic Bo can be played on an electronic terminal, but no document identifies the terminal, its supplier or its pay table (E035, E040, E055). Use a “Queensland rules simulation” profile to test the statutory readings; it does not claim to be Brisbane\'s configuration.' },
  { id: 'qld-sch8a-electronic-clause', name: 'Queensland rules simulation — Schedule 8(a) clause reading (190:1 / 12:1)', short: 'Qld simulation · 8(a) clause', casino: 'Queensland rules simulation', variant: 'Electronic Sic Bo — Schedule 8(a) clause 6 (190:1 / 12:1)', kind: 'qld-simulation', from: { ref: 'qld-sch8a-electronic-statutory-clause' }, shooter: true, shooterEvidence: ['E008'], override: { triple: 190, double: 12 }, conflict: CONFLICT },
  { id: 'qld-sch8a-electronic-diagram', name: 'Queensland rules simulation — Schedule 8(a) diagram reading (180:1 / 11:1)', short: 'Qld simulation · 8(a) diagram', casino: 'Queensland rules simulation', variant: 'Electronic Sic Bo — Diagram 8(a) (180:1 / 11:1)', kind: 'qld-simulation', from: { ref: 'qld-sch8a-diagram-8a' }, shooter: true, shooterEvidence: ['E008'], override: { triple: 180, double: 11 }, conflict: CONFLICT },
  { id: 'qld-sch8-table', name: 'Queensland rules simulation — Schedule 8 dealer table, statutory (adds Odd/Even and four-number)', short: 'Qld simulation · Sch 8 statutory', casino: 'Queensland rules simulation', variant: 'Sic-bo — Schedule 8 statutory table (Odd/Even and four-number permitted)', kind: 'qld-simulation', from: { ref: 'qld-sch8-table-statutory' }, shooter: false, shooterEvidence: [],
    extraNote: 'Legally permitted by Schedule 8, but NEITHER Star venue guide lists Odd/Even or four-number bets (E036): this is not a venue configuration.' },
];

function build(d: Def): RuleProfile {
  const isGame = 'game' in d.from;
  const g = isGame ? game((d.from as { game: string }).game) : null;
  const r = !isGame ? ref((d.from as { ref: string }).ref) : null;
  const base = game('star-goldcoast-sic-bo-table'); // identical across sources for every non-triple/double position
  let payouts: Payouts | null = null;
  let tdClass: Classification = 'UNKNOWN';
  let tdEvidence: string[] = [];
  let fields: FieldEvidence[] = [];
  let cls: Classification, conf: string, manufacturer = { value: null as string | null, classification: 'UNKNOWN' as Classification };
  let evidenceIds: string[] = [];
  let note: string;
  if (g) {
    cls = g.overall_classification; conf = g.confidence; manufacturer = { value: g.manufacturer.value, classification: g.manufacturer.classification };
    evidenceIds = [...new Set([...g.sources, ...(g.payout_alternative?.evidence ?? [])])];
    if (g.payouts) {
      payouts = payoutsFromGame(g.payouts);
      tdClass = g.payouts.specific_triple.classification; tdEvidence = g.payouts.specific_triple.evidence;
      fields = fieldEvidence(g.payouts, tdClass, tdEvidence);
    }
    note = g.known_limits_of_evidence.join(' ');
  } else {
    const rr = r!;
    const over = d.override;
    payouts = payoutsFromGame(base.payouts!, over);
    payouts.anyTriple = rr.payouts.any_triple ?? payouts.anyTriple;
    delete payouts.odd; delete payouts.even; delete payouts.fourNumber;
    if (rr.payouts.odd !== undefined) { payouts.odd = rr.payouts.odd; payouts.even = rr.payouts.even; payouts.fourNumber = rr.payouts.four_number_combination; }
    cls = rr.classification; conf = 'High (statute text)'; evidenceIds = [...rr.source, 'E001'];
    tdClass = rr.classification; tdEvidence = rr.source;
    note = rr.role;
    fields = fieldEvidence({ ...base.payouts!, odd: { value: payouts.odd ?? null, classification: 'VERIFIED', evidence: ['E003'] }, even: { value: payouts.even ?? null, classification: 'VERIFIED', evidence: ['E003'] }, four_number_combination: { value: payouts.fourNumber ?? null, classification: 'VERIFIED', evidence: ['E005'] },
      specific_triple: { value: payouts.triple, classification: tdClass, evidence: tdEvidence }, specific_double: { value: payouts.double, classification: tdClass, evidence: tdEvidence } }, tdClass, tdEvidence);
  }
  const unavailable = d.unavailableReason !== undefined || !payouts;
  const shooterSeconds = g ? g.round_timing.shooter_window_seconds.value : null;
  const shooter = d.shooter ? { enabled: true, windowSeconds: shooterSeconds ?? 10, classification: (shooterSeconds !== null ? g!.round_timing.shooter_window_seconds.classification : 'VERIFIED') as Classification } : { enabled: false, windowSeconds: null, classification: 'UNKNOWN' as Classification };
  const kindNote = d.kind === 'qld-simulation' ? 'Queensland rules simulation: built from the statute text; makes NO claim to replicate a specific casino terminal.' : d.kind === 'venue-table' ? 'Pay table printed in this venue\'s own how-to-play guide (dated 2025-06); describes the dealer table, not electronic terminals.' : 'The venue offers an electronic Sic Bo game.';
  return {
    id: d.id, name: d.name, short: d.short, casino: d.casino, variant: d.variant, kind: d.kind,
    level: d.kind === 'qld-simulation' ? 'queensland-approved' : 'venue', venue: d.casino === 'Queensland rules simulation' ? null : d.casino,
    game: d.variant, version: `rules-json ${RULES_SCHEMA_VERSION} (${RULES_GENERATED}) · profile ${d.id}@1`,
    status: unavailable ? 'unavailable' : 'selectable', unavailableReason: d.unavailableReason, classification: cls, confidence: conf,
    verificationNote: [kindNote, d.extraNote, note].filter(Boolean).join(' '), conflict: d.conflict,
    manufacturer, offered: { oddEven: payouts?.odd !== undefined, fourNumber: payouts?.fourNumber !== undefined }, doubleRule: { tripleCountsAsDouble: true },
    payouts, tripleDoubleClassification: tdClass, limits: unavailable ? null : DEFAULT_LIMITS, limitsClassification: 'UNKNOWN',
    timing: { shooter, wageringPeriodSeconds: null, wageringPeriodClassification: 'UNKNOWN', suggestedCountdownSeconds: 30, suggestedCountdownBasis: 'Crown Melbourne default (a comparator, not a Star value) — E072. Unverified for Star venues.' },
    bonus: { jackpot: 'An optional RNG-decided jackpot wager exists in the Queensland rule (E009) but its prize, odds and availability at the Star are unpublished — NOT modelled.', multipliers: 'No random multipliers are documented for Lucky Sic Bo (E058) — none modelled.', modelled: false },
    evidenceIds, fieldEvidence: fields, badge: d.kind === 'qld-simulation' ? (cls === 'CONTRADICTED' ? 'CONTRADICTED' : 'VERIFIED') : cls,
  };
}

export const ALL_PROFILES: RuleProfile[] = DEFS.map(build);
export const PLAYABLE_PROFILES = ALL_PROFILES.filter(isPlayable);
export const DEFAULT_PROFILE_ID = 'star-goldcoast-sic-bo-table';
export const CASINOS: CasinoName[] = ['The Star Gold Coast', 'The Star Brisbane', 'Queensland rules simulation'];

export function isPlayable(p: RuleProfile): p is PlayableProfile {
  return p.status === 'selectable' && p.payouts !== null && p.limits !== null;
}

export function getProfile(id: string): RuleProfile {
  const p = ALL_PROFILES.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown rule profile: ${id}`);
  return p;
}

export function getPlayable(id: string): PlayableProfile {
  const p = getProfile(id);
  if (!isPlayable(p)) throw new Error(`Profile ${id} is not playable: ${p.unavailableReason ?? 'unavailable'}`);
  return p;
}

/** Old profile ids (saved sessions/settings) that no longer exist resolve to the default. */
export function resolveProfileId(id: string | undefined): string {
  return id && ALL_PROFILES.some((p) => p.id === id && isPlayable(p)) ? id : DEFAULT_PROFILE_ID;
}

/** Structural validation: run at load and in tests so a malformed or incomplete rule set can never be played. */
export function validateProfile(p: RuleProfile): string[] {
  const e: string[] = [];
  if (!p.payouts) { if (p.status === 'selectable') e.push('selectable profile without payouts'); return e; }
  const pay = p.payouts;
  for (let t = 4; t <= 17; t++) if (!Number.isInteger(pay.total[String(t)]) || pay.total[String(t)]! < 1) e.push(`missing/invalid total ${t}`);
  for (const k of ['small', 'big', 'anyTriple', 'triple', 'double', 'pair'] as const) if (!Number.isInteger(pay[k]) || pay[k] < 1) e.push(`invalid payout ${k}`);
  for (const k of ['1', '2', '3'] as const) if (!Number.isInteger(pay.single[k]) || pay.single[k] < 1) e.push(`invalid single ${k}`);
  if (p.offered.oddEven !== (pay.odd !== undefined && pay.even !== undefined)) e.push('odd/even flag disagrees with payouts');
  if (p.offered.oddEven !== (pay.odd !== undefined) || p.offered.oddEven !== (pay.even !== undefined)) e.push('odd and even must be offered together');
  if (p.offered.fourNumber !== (pay.fourNumber !== undefined)) e.push('four-number flag disagrees with payouts');
  if (!p.doubleRule.tripleCountsAsDouble) e.push('triple-counts-as-double must hold (corroborated, E062)');
  if (p.status === 'selectable' && !p.limits) e.push('no limits');
  if (p.kind !== 'qld-simulation' && p.casino === 'Queensland rules simulation') e.push('venue profile mislabelled as simulation');
  return e;
}
for (const p of ALL_PROFILES) { const errs = validateProfile(p); if (errs.length) throw new Error(`Invalid rule profile ${p.id}: ${errs.join('; ')}`); }

/** Variants offered for a casino (all, including unavailable ones, so the UI can explain them). */
export const profilesForCasino = (c: CasinoName) => ALL_PROFILES.filter((p) => p.casino === c);
