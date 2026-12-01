import type { ReactNode } from 'react';
import { formatAUD } from '../engine/money';
import type { CasinoName, Classification, PlayableProfile, RuleProfile } from '../engine/types';
import { ALL_PROFILES, CASINOS, EVIDENCE, isPlayable, profilesForCasino } from '../rules';

const CLS_CLASS: Record<Classification, string> = { VERIFIED: 'ok', CORROBORATED: 'cor', PROVISIONAL: 'prov', UNKNOWN: 'unk', CONTRADICTED: 'bad' };

export const Badge = ({ cls, children }: { cls: Classification; children?: ReactNode }) => (
  <span className={`badge ${CLS_CLASS[cls]}`} title={`Evidence classification: ${cls}`} data-testid={`badge-${cls}`}>{children ?? cls}</span>
);

/** Two linked selects: casino, then game variant (unavailable variants are listed but disabled and explained). */
export function CasinoVariantSelect({ profileId, onChange, onlyPlayable = false }: { profileId: string; onChange: (id: string) => void; onlyPlayable?: boolean }) {
  const cur = ALL_PROFILES.find((p) => p.id === profileId) ?? ALL_PROFILES[0]!;
  const list = profilesForCasino(cur.casino).filter((p) => !onlyPlayable || isPlayable(p));
  return (
    <>
      <label>Casino
        <select aria-label="Casino" data-testid="casino-select" value={cur.casino} onChange={(e) => {
          const first = profilesForCasino(e.target.value as CasinoName).find(isPlayable);
          if (first) onChange(first.id);
        }}>
          {CASINOS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label>Game variant
        <select aria-label="Game variant" data-testid="variant-select" value={cur.id} onChange={(e) => onChange(e.target.value)}>
          {list.map((p) => <option key={p.id} value={p.id} disabled={!isPlayable(p)}>{p.variant}{isPlayable(p) ? ` — ${p.badge}` : ' — unavailable'}</option>)}
        </select>
      </label>
    </>
  );
}

/** Single grouped select used by the Lab and Probability pages. */
export function ProfileSelect({ value, onChange, label = 'Rules profile', testId }: { value: string; onChange: (id: string) => void; label?: string; testId?: string }) {
  return (
    <label>{label}
      <select aria-label={label} data-testid={testId} value={value} onChange={(e) => onChange(e.target.value)}>
        {CASINOS.map((c) => (
          <optgroup key={c} label={c}>
            {profilesForCasino(c).filter(isPlayable).map((p) => <option key={p.id} value={p.id}>{p.variant} — {p.badge}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export const ProfileWarning = ({ profile }: { profile: RuleProfile }) => {
  if (profile.badge === 'VERIFIED' && profile.kind === 'venue-table') return null;
  const sim = profile.kind === 'qld-simulation';
  return (
    <details className="profile-note-box" data-testid="profile-warning">
      <summary><Badge cls={profile.badge} /> {sim ? 'Queensland rules simulation — not a claim about any casino terminal.' : 'Pay table inferred, not confirmed by the venue.'} <span className="more">Details</span></summary>
      <p className="small">{sim ? 'This profile applies the Queensland Casino Gaming Rule exactly as written and makes no claim to replicate a specific casino terminal.' : 'The pay table for this electronic game is not printed by the venue; it is inferred.'}
        {profile.conflict && <> <b>Sources disagree:</b> {profile.conflict}</>}</p>
    </details>
  );
};

const LIMITS_LABEL = 'configurable defaults — the real limits and chip values are not published (E071, E093)';

export function LimitsLine({ profile }: { profile: PlayableProfile }) {
  const l = profile.limits;
  return (
    <p className="small muted limits" data-testid="limits-line">
      Min {formatAUD(l.minBetCents)} · Max {formatAUD(l.maxBetCents)} per position · Max total per round {l.maxRoundTotalCents === null ? 'none applied' : formatAUD(l.maxRoundTotalCents)} · chips {l.denominationsCents.map((c) => formatAUD(c)).join(', ')} — <i>{LIMITS_LABEL}</i>.
    </p>
  );
}

export function PayTable({ profile }: { profile: PlayableProfile }) {
  const p = profile.payouts;
  const rows: [string, string][] = [['Small / Big', `${p.small}:1 / ${p.big}:1`], ['Specific triple', `${p.triple}:1`], ['Specific double', `${p.double}:1`], ['Any triple', `${p.anyTriple}:1`],
    ['Two-dice combination', `${p.pair}:1`], ['Single number (1 / 2 / 3 dice)', `${p.single['1']}:1 / ${p.single['2']}:1 / ${p.single['3']}:1`]];
  if (profile.offered.oddEven) rows.splice(1, 0, ['Odd / Even', `${p.odd}:1 / ${p.even}:1`]);
  if (profile.offered.fourNumber) rows.push(['Four-number combination', `${p.fourNumber}:1`]);
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))' }}>
      <div className="xscroll"><table className="paytable" data-testid="paytable"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="r num">{v}</td></tr>)}</tbody></table></div>
      <div className="xscroll"><table className="paytable"><thead><tr><th colSpan={2}>Dice totals (net odds)</th></tr></thead>
        <tbody>{[4, 5, 6, 7, 8, 9, 10].map((t) => <tr key={t}><td>{t} or {21 - t}</td><td className="r num">{p.total[String(t)]}:1</td></tr>)}</tbody></table></div>
    </div>
  );
}

export function EvidenceIds({ ids }: { ids: string[] }) {
  return <>{ids.map((id) => <a key={id} className="evid" href="#/rules" title={EVIDENCE[id]?.claim ?? id}>{id}</a>)}</>;
}

/** Compact facts card shown at session setup and in the in-play rules dialog. */
export function ProfileFacts({ profile, open = true }: { profile: RuleProfile; open?: boolean }) {
  const playable = isPlayable(profile) ? profile : null;
  return (
    <div className="facts" data-testid="profile-facts">
      <div className="row"><b>{profile.name}</b> <Badge cls={profile.badge} /></div>
      <dl className="kv" style={{ marginTop: '.4rem' }}>
        <dt>Casino / variant</dt><dd>{profile.casino} · {profile.variant}</dd>
        <dt>Configuration</dt><dd className="small">{profile.version}</dd>
        <dt>Manufacturer</dt><dd>{profile.manufacturer.value ?? 'unknown'} <Badge cls={profile.manufacturer.classification} /></dd>
        <dt>Specific triple / double</dt><dd>{playable ? `${playable.payouts.triple}:1 / ${playable.payouts.double}:1` : '—'} <Badge cls={profile.tripleDoubleClassification} /></dd>
        <dt>Odd / Even · four-number</dt><dd>{profile.offered.oddEven ? 'offered' : 'not offered'} · {profile.offered.fourNumber ? 'offered' : 'not offered'}</dd>
        <dt>Shooter step</dt><dd>{profile.timing.shooter.enabled ? `yes — ${profile.timing.shooter.windowSeconds} s then auto-roll` : 'no (dealer-table game)'}</dd>
        <dt>Betting window</dt><dd>length unpublished <Badge cls="UNKNOWN" /></dd>
        <dt>Jackpot / multipliers</dt><dd>not modelled — parameters unpublished</dd>
      </dl>
      <p className="profile-note">{profile.verificationNote}</p>
      {open && playable && <LimitsLine profile={playable} />}
      <p className="small muted">Evidence: <EvidenceIds ids={profile.evidenceIds} /></p>
    </div>
  );
}
