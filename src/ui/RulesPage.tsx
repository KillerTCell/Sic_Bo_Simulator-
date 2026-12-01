import { useMemo, useState } from 'react';
import { ALL_PROFILES, CASINOS, EVIDENCE, RULES_GENERATED, RULES_SCHEMA_VERSION, isPlayable, profilesForCasino } from '../rules';
import { LIVE_UNAVAILABLE_MESSAGE } from '../providers/live';
import type { Classification } from '../engine/types';
import { Badge, EvidenceIds, ProfileFacts, ProfileWarning, PayTable } from './profile';
import { useApp } from './store';

const CLASSES: Classification[] = ['VERIFIED', 'CORROBORATED', 'PROVISIONAL', 'UNKNOWN', 'CONTRADICTED'];

export function RulesPage() {
  const app = useApp();
  const [id, setId] = useState(ALL_PROFILES.some((p) => p.id === app.settings.profileId) ? app.settings.profileId : ALL_PROFILES[0]!.id);
  const [cls, setCls] = useState<'all' | Classification>('all');
  const [q, setQ] = useState('');
  const p = ALL_PROFILES.find((x) => x.id === id)!;
  const entries = useMemo(() => Object.values(EVIDENCE).filter((e) => (cls === 'all' || e.classification === cls) && (!q.trim() || `${e.id} ${e.claim} ${e.casino} ${e.notes}`.toLowerCase().includes(q.trim().toLowerCase()))), [cls, q]);
  const counts = useMemo(() => Object.fromEntries(CLASSES.map((c) => [c, Object.values(EVIDENCE).filter((e) => e.classification === c).length])), []);
  return (
    <div className="grid">
      <div className="card">
        <h1>Rules profiles and sources</h1>
        <p className="muted">Profiles are generated from <code>sicbo_verified_rules.json</code> (schema {RULES_SCHEMA_VERSION}, {RULES_GENERATED}). Every value carries an evidence classification. A Queensland-approved rule is <b>not</b> proof that a particular terminal pays it, and documents about other venues are comparators only.</p>
        <label style={{ maxWidth: 560 }}>Profile
          <select aria-label="Profile to inspect" data-testid="rules-profile" value={id} onChange={(e) => setId(e.target.value)}>
            {CASINOS.map((c) => <optgroup key={c} label={c}>{profilesForCasino(c).map((x) => <option key={x.id} value={x.id}>{x.variant}{isPlayable(x) ? '' : ' — unavailable'}</option>)}</optgroup>)}
          </select>
        </label>
        <h2 style={{ marginTop: '.8rem' }}>{p.name}</h2>
        {isPlayable(p) && <ProfileWarning profile={p} />}
        {p.unavailableReason && <p className="banner err" data-testid="unavailable-reason">{p.unavailableReason}</p>}
        <ProfileFacts profile={p} />
        {isPlayable(p) && <><h3>Pay table</h3><PayTable profile={p} /></>}
        {p.fieldEvidence.length > 0 && (
          <>
            <h3 style={{ marginTop: '.8rem' }}>Evidence per rule</h3>
            <div className="scroll"><table data-testid="evidence-table">
              <thead><tr><th>Rule / payout</th><th>Value</th><th>Classification</th><th>Evidence</th><th>Note</th></tr></thead>
              <tbody>{p.fieldEvidence.map((f) => <tr key={f.field}><td>{f.field}</td><td className="num">{f.value}</td><td><Badge cls={f.classification} /></td><td><EvidenceIds ids={f.evidence} /></td><td className="small">{f.note}</td></tr>)}</tbody>
            </table></div>
          </>
        )}
      </div>

      <div className="card">
        <h2>Result sources</h2>
        <div className="scroll"><table>
          <thead><tr><th>Source</th><th>Status</th><th>Notes</th></tr></thead>
          <tbody>
            <tr><td>Simulated Results</td><td><span className="pill ok">available</span></td><td>Web Crypto CSPRNG for play; seeded xoshiro128** for reproducible backtests. Dice are drawn only after bets lock.</td></tr>
            <tr><td>Historical Replay</td><td><span className="pill ok">available</span></td><td>CSV/JSON you import; labelled user-supplied (unverified); outcomes revealed only after bets lock.</td></tr>
            <tr><td>Manual Results</td><td><span className="pill ok">available</span></td><td>Observations you type in; labelled manual and retrospective.</td></tr>
            <tr><td>Verified Live Results</td><td><span className="pill bad">unavailable</span></td><td>{LIVE_UNAVAILABLE_MESSAGE} (E080, E084, E085)</td></tr>
          </tbody>
        </table></div>
      </div>

      <div className="card">
        <h2>Evidence register ({Object.keys(EVIDENCE).length} entries)</h2>
        <p className="small muted">{CLASSES.map((c) => `${c} ${counts[c]}`).join(' · ')}. Source: <code>research/Sic_Bo_Evidence_Register.csv</code>.</p>
        <div className="row">
          <label>Classification<select aria-label="Filter evidence by classification" data-testid="evidence-class" value={cls} onChange={(e) => setCls(e.target.value as 'all' | Classification)}><option value="all">All</option>{CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>Search<input aria-label="Search evidence" data-testid="evidence-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Brisbane, triple, countdown" /></label>
          <span className="small muted" data-testid="evidence-count">{entries.length} shown</span>
        </div>
        <div className="scroll tall" style={{ marginTop: '.5rem' }}><table data-testid="register-table">
          <thead><tr><th>ID</th><th>Claim</th><th>Casino</th><th>Class</th><th>Conf.</th><th>Source</th></tr></thead>
          <tbody>{entries.map((e) => (
            <tr key={e.id}><td className="mono">{e.id}</td><td className="small">{e.claim}{e.notes && <><br /><span className="muted">{e.notes}</span></>}</td><td className="small">{e.casino}</td><td><Badge cls={e.classification} /></td><td className="small">{e.confidence}</td>
              <td className="small">{e.url.startsWith('http') ? <a href={e.url} target="_blank" rel="noreferrer">link</a> : e.url}<br /><span className="muted">{e.published} · {e.section}</span></td></tr>
          ))}</tbody>
        </table></div>
      </div>
    </div>
  );
}
