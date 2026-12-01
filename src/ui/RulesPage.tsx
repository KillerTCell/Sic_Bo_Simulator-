import { useMemo, useState } from 'react';
import { ALL_PROFILES, CASINOS, EVIDENCE, PLAYABLE_PROFILES, RULES_GENERATED, RULES_SCHEMA_VERSION, getPlayable, isPlayable, profilesForCasino } from '../rules';
import { LIVE_UNAVAILABLE_MESSAGE } from '../providers/live';
import type { Classification, PlayableProfile } from '../engine/types';
import { DiceGroup } from './dice';
import { Badge, EvidenceIds, ProfileFacts, ProfileSelect, ProfileWarning } from './profile';
import { useApp } from './store';

const CLASSES: Classification[] = ['VERIFIED', 'CORROBORATED', 'PROVISIONAL', 'UNKNOWN', 'CONTRADICTED'];

/** One row of the pay table: what to bet on, how it wins (with example dice) and what it pays. All numbers come from the selected profile. */
function PayRows({ profile }: { profile: PlayableProfile }) {
  const p = profile.payouts;
  const rows: { bet: string; how: string; dice: number[]; pays: string }[] = [
    { bet: 'Small', how: 'Total 4 to 10. Loses on any triple.', dice: [2, 3, 4], pays: `${p.small} to 1` },
    { bet: 'Big', how: 'Total 11 to 17. Loses on any triple.', dice: [5, 4, 3], pays: `${p.big} to 1` },
    { bet: 'Specific double', how: 'Two dice show your number (a triple also wins).', dice: [3, 3, 5], pays: `${p.double} to 1` },
    { bet: 'Specific triple', how: 'All three dice show your number.', dice: [4, 4, 4], pays: `${p.triple} to 1` },
    { bet: 'Any triple', how: 'All three dice match, any number.', dice: [2, 2, 2], pays: `${p.anyTriple} to 1` },
    { bet: 'Two-dice combination', how: 'Two different numbers both appear.', dice: [2, 5, 6], pays: `${p.pair} to 1` },
    { bet: 'Single number', how: 'Your number on one, two or three dice.', dice: [4, 4, 1], pays: `${p.single['1']} / ${p.single['2']} / ${p.single['3']} to 1` },
  ];
  if (profile.offered.oddEven) rows.splice(2, 0, { bet: 'Odd / Even', how: 'Total is odd or even. Loses on any triple.', dice: [1, 2, 4], pays: `${p.odd} to 1` });
  return (
    <div className="xscroll"><table className="guide-table" data-testid="guide-paytable">
      <thead><tr><th>Bet</th><th>How it wins</th><th>Example</th><th className="r">Pays</th></tr></thead>
      <tbody>
        {rows.map((r) => <tr key={r.bet}><td><b>{r.bet}</b></td><td>{r.how}</td><td><DiceGroup faces={r.dice} /></td><td className="r num">{r.pays}</td></tr>)}
        <tr><td><b>Total</b></td><td>The three dice add up to your number (triples count).</td><td><DiceGroup faces={[1, 2, 4]} /> <span className="muted small">= 7</span></td><td className="r num">4 / 17: {p.total['4']} · 5 / 16: {p.total['5']} · 6 / 15: {p.total['6']} · 7 / 14: {p.total['7']} · 8 / 13: {p.total['8']} · 9 / 12: {p.total['9']} · 10 / 11: {p.total['10']} to 1</td></tr>
      </tbody>
    </table></div>
  );
}

export function RulesPage() {
  const app = useApp();
  const start = PLAYABLE_PROFILES.some((p) => p.id === app.settings.profileId) ? app.settings.profileId : PLAYABLE_PROFILES[0]!.id;
  const [gid, setGid] = useState(start);
  const guideProfile = getPlayable(gid);

  // Research & Verification (everything the previous Rules & Sources page showed)
  const [id, setId] = useState(ALL_PROFILES.some((p) => p.id === app.settings.profileId) ? app.settings.profileId : ALL_PROFILES[0]!.id);
  const [cls, setCls] = useState<'all' | Classification>('all');
  const [q, setQ] = useState('');
  const p = ALL_PROFILES.find((x) => x.id === id)!;
  const entries = useMemo(() => Object.values(EVIDENCE).filter((e) => (cls === 'all' || e.classification === cls) && (!q.trim() || `${e.id} ${e.claim} ${e.casino} ${e.notes}`.toLowerCase().includes(q.trim().toLowerCase()))), [cls, q]);
  const counts = useMemo(() => Object.fromEntries(CLASSES.map((c) => [c, Object.values(EVIDENCE).filter((e) => e.classification === c).length])), []);

  return (
    <div className="grid guide">
      <section className="card">
        <h1>Game Guide</h1>
        <p>Sic Bo is played with <b>three dice</b>. You place chips on the outcomes you think will happen <b>before</b> the dice are rolled. Every wager here uses <b>virtual money</b> only.</p>
        <ol className="steps-list">
          <li><b>Pick a chip</b> (A$1 to A$100) and tap the positions you want to back. Tap again to add more.</li>
          <li><b>Check your wagers</b>, then press <b>Roll</b>. Once the dice roll, no bet can change.</li>
          <li><b>Winning positions light up.</b> A win pays “N to 1”: you keep your stake and receive N times it. Losing stakes are cleared.</li>
        </ol>
        <p className="small muted">To remove a chip: right-click a position, press Delete, or press and hold on a touch screen. <b>Undo</b> removes the last chip and <b>Clear</b> removes them all.</p>
      </section>

      <section className="card">
        <h2>What each bet pays</h2>
        <p className="small muted">Choose a game to see its payouts. These are the figures the simulator uses, taken from the verified rules for that game.</p>
        <ProfileSelect label="Game" value={gid} onChange={setGid} testId="guide-profile" />
        <p className="small" style={{ marginTop: '.5rem' }}><Badge cls={guideProfile.badge} /> {guideProfile.badge === 'VERIFIED' ? 'Printed in the venue’s own guide.' : guideProfile.badge === 'PROVISIONAL' ? 'Inferred; not confirmed by the venue.' : 'See the research section below.'}</p>
        <PayRows profile={guideProfile} />
        <p className="small muted">“N to 1” means a winning A$1 wager returns A$(N+1) in total: your stake plus N. Every position has a built-in house edge, so no pattern of bets wins in the long run.</p>
      </section>

      <section className="card">
        <h2>How the games differ</h2>
        <ul className="plain-list">
          <li><b>Dealer tables</b> at The Star Gold Coast and The Star Brisbane use three physical dice in an automatic tumbler. Both venues publish the same pay table in their own guides.</li>
          <li><b>Lucky Sic Bo</b> (Gold Coast) is an electronic game. Its pay table is <b>inferred</b> from the Queensland rule and similar games, because the venue does not publish it.</li>
          <li><b>Queensland rules simulation</b> follows the Queensland Casino Gaming Rule exactly as written and makes no claim about any specific casino terminal.</li>
        </ul>
        <div className="row">{ALL_PROFILES.map((x) => <span key={x.id} className="chipnote"><Badge cls={x.badge} /> {x.short}</span>)}</div>
      </section>

      <section className="card">
        <h2>How results are generated here</h2>
        <ul className="plain-list">
          <li><b>Simulated results</b> use your browser’s secure random number generator. Each die is an independent fair six-sided die, so all 216 outcomes are equally likely.</li>
          <li>Outcomes never depend on your balance, your bets, earlier results or how long you have played. Past results do not change the next roll.</li>
          <li>The casino’s physical dice are modelled as fair, independent dice. The simulator does <b>not</b> claim to copy any casino’s equipment or any proprietary software.</li>
          <li>Experiments in the Strategy Lab use a documented seeded generator so they can be repeated exactly.</li>
        </ul>
        <div className="xscroll"><table>
          <thead><tr><th>Result source</th><th>Status</th><th>What it means</th></tr></thead>
          <tbody>
            <tr><td>Simulated results</td><td><span className="pill ok">available</span></td><td>Random dice generated by the simulator.</td></tr>
            <tr><td>Historical replay</td><td><span className="pill ok">available</span></td><td>Past results you imported. Source not independently verified.</td></tr>
            <tr><td>Manual results</td><td><span className="pill ok">available</span></td><td>Dice you entered yourself.</td></tr>
            <tr><td>Verified live results</td><td><span className="pill bad">unavailable</span></td><td>{LIVE_UNAVAILABLE_MESSAGE}</td></tr>
          </tbody>
        </table></div>
      </section>

      <details className="card research" data-testid="research">
        <summary><h2>Research &amp; Verification</h2><span className="small muted">Evidence, sources, versions and unknowns behind these rules</span></summary>
        <p className="muted small">Profiles are generated from <code>sicbo_verified_rules.json</code> (schema {RULES_SCHEMA_VERSION}, {RULES_GENERATED}). Every value carries an evidence classification. A Queensland-approved rule is <b>not</b> proof that a particular terminal pays it, and documents about other venues are comparators only.</p>
        <label style={{ maxWidth: 560 }}>Game profile
          <select aria-label="Profile to inspect" data-testid="rules-profile" value={id} onChange={(e) => setId(e.target.value)}>
            {CASINOS.map((c) => <optgroup key={c} label={c}>{profilesForCasino(c).map((x) => <option key={x.id} value={x.id}>{x.variant}{isPlayable(x) ? '' : ' — unavailable'}</option>)}</optgroup>)}
          </select>
        </label>
        <h3 style={{ marginTop: '.8rem' }}>{p.name}</h3>
        {isPlayable(p) && <ProfileWarning profile={p} />}
        {p.unavailableReason && <p className="banner err" data-testid="unavailable-reason">{p.unavailableReason}</p>}
        <ProfileFacts profile={p} />
        {p.fieldEvidence.length > 0 && (
          <>
            <h4 style={{ marginTop: '.8rem' }}>Evidence per rule</h4>
            <div className="scroll"><table data-testid="evidence-table">
              <thead><tr><th>Rule / payout</th><th>Value</th><th>Classification</th><th>Evidence</th><th>Note</th></tr></thead>
              <tbody>{p.fieldEvidence.map((f) => <tr key={f.field}><td>{f.field}</td><td className="num">{f.value}</td><td><Badge cls={f.classification} /></td><td><EvidenceIds ids={f.evidence} /></td><td className="small">{f.note}</td></tr>)}</tbody>
            </table></div>
          </>
        )}
        <h4 style={{ marginTop: '1rem' }}>Evidence register ({Object.keys(EVIDENCE).length} entries)</h4>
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
      </details>
    </div>
  );
}
