/** Three ordered dice, each 1..6. */
export type Dice = readonly [number, number, number];

/** Evidence classification vocabulary used by the research (see research/Queensland_Sic_Bo_Research_Report). */
export type Classification = 'VERIFIED' | 'CORROBORATED' | 'PROVISIONAL' | 'UNKNOWN' | 'CONTRADICTED';

export interface EvidenceEntry {
  id: string;
  claim: string;
  casino: string;
  game: string;
  url: string;
  published: string;
  accessed: string;
  section: string;
  classification: Classification;
  confidence: string;
  notes: string;
}

/** Net-profit odds "N to 1". A winning stake S returns S*(N+1) gross, S*N net. */
export interface Payouts {
  small: number;
  big: number;
  odd?: number;
  even?: number;
  anyTriple: number;
  triple: number;
  double: number;
  total: Record<string, number>;
  pair: number;
  single: Record<'1' | '2' | '3', number>;
  fourNumber?: number;
}

export interface Limits {
  minBetCents: number;
  maxBetCents: number;
  denominationsCents: number[];
  /** Maximum TOTAL wager per round. null = no limit applied (real value unknown). */
  maxRoundTotalCents: number | null;
}

export type CasinoName = 'The Star Gold Coast' | 'The Star Brisbane' | 'Queensland rules simulation';
export type ProfileKind = 'venue-table' | 'venue-electronic' | 'qld-simulation';

export interface FieldEvidence {
  field: string;
  value: string;
  classification: Classification;
  evidence: string[];
  note?: string;
}

export interface RuleProfile {
  id: string;
  name: string;
  short: string;
  casino: CasinoName;
  /** Game variant shown in the selector, e.g. "Sic Bo — dealer table". */
  variant: string;
  kind: ProfileKind;
  level: 'venue' | 'queensland-approved';
  venue: string | null;
  game: string;
  /** Configuration version (research JSON schema + generated date). */
  version: string;
  status: 'selectable' | 'unavailable';
  unavailableReason?: string;
  classification: Classification;
  confidence: string;
  /** One-sentence honest summary of what is and is not verified. */
  verificationNote: string;
  /** Present when sources disagree (e.g. Sch 8(a) clause vs diagram). */
  conflict?: string;
  manufacturer: { value: string | null; classification: Classification };
  offered: { oddEven: boolean; fourNumber: boolean };
  doubleRule: { tripleCountsAsDouble: boolean };
  payouts: Payouts | null;
  /** Classification of the triple/double figures (the only figures that differ between sources). */
  tripleDoubleClassification: Classification;
  limits: Limits | null;
  /** Limits and chip values are never published: always UNKNOWN and shown as configurable defaults. */
  limitsClassification: 'UNKNOWN';
  timing: {
    shooter: { enabled: boolean; windowSeconds: number | null; classification: Classification };
    wageringPeriodSeconds: number | null;
    wageringPeriodClassification: Classification;
    suggestedCountdownSeconds: number;
    suggestedCountdownBasis: string;
  };
  bonus: { jackpot: string; multipliers: string; modelled: false };
  evidenceIds: string[];
  /** Every field with its classification and evidence (rendered on the Rules page). */
  fieldEvidence: FieldEvidence[];
  /** Short label to show beside the profile name, e.g. "VERIFIED" or "PROVISIONAL". */
  badge: Classification;
}

/** A profile that can actually be played/simulated. */
export type PlayableProfile = RuleProfile & { payouts: Payouts; limits: Limits; status: 'selectable' };

export type PositionKind =
  | 'small' | 'big' | 'odd' | 'even' | 'single' | 'double' | 'triple'
  | 'anyTriple' | 'total' | 'pair' | 'four';

export interface Position {
  id: string;
  kind: PositionKind;
  label: string;
  /** Faces involved (single/double/triple/pair/four). */
  faces?: number[];
  total?: number;
}

export interface Bet {
  positionId: string;
  amountCents: number;
}

export interface BetResult {
  positionId: string;
  amountCents: number;
  won: boolean;
  /** Net odds applied (0 when lost). */
  oddsApplied: number;
  netCents: number;
  grossReturnCents: number;
}

export interface Settlement {
  results: BetResult[];
  totalStakeCents: number;
  grossReturnCents: number;
  netCents: number;
  winningPositionIds: string[];
  void: boolean;
}

export type DataSource = 'simulated' | 'historical' | 'manual' | 'live';
