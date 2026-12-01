import { useMemo, useState } from 'react';
import { ALL_OUTCOMES, diceTotal, isTriple } from '../engine/core';
import { pAtLeastOneWin, pConsecutiveLosses, positionStats, sumDistribution, type PositionStats } from '../engine/probability';
import { PLAYABLE_PROFILES, getPlayable } from '../rules';
import { runSimulation } from '../sim/runner';
import { PRESET_STRATEGIES } from '../strategy/presets';
import { BarChart, LineChart, SERIES_COLOURS } from './charts';
import { BankrollPanel, ExactCalculator, ObservedPanel } from './AnalyticsExtras';
import { ProfileSelect, ProfileWarning } from './profile';
import { pct } from './parts';
import { useApp } from './store';

type SortKey = 'order' | 'winCount' | 'pWin' | 'odds' | 'fair' | 'rtp' | 'edge';

function PositionTable({ profileId }: { profileId: string }) {
  const profile = getPlayable(profileId);
  const stats = useMemo(() => positionStats(profile), [profile]);
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'order', dir: 1 });
  const idx = new Map(stats.map((s, i) => [s.position.id, i]));
  const val = (s: PositionStats): number => ({ order: idx.get(s.position.id)!, winCount: s.winCount, pWin: s.pWin, odds: s.maxOdds, fair: s.fairOdds, rtp: s.rtp, edge: s.houseEdge })[sort.k];
  const rows = [...stats].sort((a, b) => (val(a) - val(b)) * sort.dir);
  const th = (k: SortKey, label: string, r = true) => (
    <th className={`sortable${r ? ' r' : ''}`} onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 }))} aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 })); }}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>
  );
  const maxEdge = Math.max(...stats.map((s) => s.houseEdge));
  return (
    <div className="scroll tall"><table data-testid="position-table">
      <thead><tr>{th('order', 'Position', false)}{th('winCount', 'Winning outcomes /216')}{th('pWin', 'P(win)')}<th className="r">P(lose)</th>{th('odds', 'Pays (net)')}{th('fair', 'Fair odds')}{th('rtp', 'RTP')}{th('edge', 'House edge')}<th className="r" title="Exact standard deviation of the net result per unit staked on one round">SD per unit</th><th className="r" title="Net profit and gross return per A$1 staked when the bet wins">Net · gross if win (A$1)</th><th className="r">Exp. loss per A$100</th></tr></thead>
      <tbody>{rows.map((s) => (
        <tr key={s.position.id}><td>{s.position.label}</td><td className="r num">{s.winCount}</td><td className="r num">{pct(s.pWin, 3)}</td><td className="r num">{pct(s.pLose, 3)}</td>
          <td className="r num">{s.position.kind === 'single' ? `${profile.payouts.single['1']}/${profile.payouts.single['2']}/${profile.payouts.single['3']}:1` : `${s.maxOdds}:1`}</td>
          <td className="r num">{s.position.kind === 'single' ? '–' : `${s.fairOdds.toFixed(2)}:1`}</td><td className="r num">{pct(s.rtp, 2)}</td>
          <td className="r num"><span style={{ display: 'inline-block', height: 6, width: `${Math.max(2, (s.houseEdge / maxEdge) * 60)}px`, background: '#e4665f', marginRight: 6, borderRadius: 3 }} />{pct(s.houseEdge, 2)}</td>
          <td className="r num">{s.stdDev.toFixed(3)}</td><td className="r num">A${s.netIfWin.toFixed(s.position.kind === 'single' ? 2 : 0)} · A${s.grossIfWin.toFixed(s.position.kind === 'single' ? 2 : 0)}</td>
          <td className="r num">A${s.expectedLossPer100.toFixed(2)}</td></tr>
      ))}</tbody></table></div>
  );
}

const KEY_POSITIONS: [string, string][] = [['small', 'Small / Big'], ['anyTriple', 'Any Triple'], ['triple-1', 'Specific triple'], ['double-1', 'Specific double'], ['total-4', 'Total 4 / 17'], ['total-10', 'Total 10 / 11'], ['pair-1-2', 'Two-dice combination'], ['single-1', 'Single number'], ['odd', 'Odd / Even'], ['four-1234', 'Four-number']];

export function AnalyticsPage() {
  const app = useApp();
  const [pid, setPid] = useState(PLAYABLE_PROFILES.some((p) => p.id === app.settings.profileId) ? app.settings.profileId : PLAYABLE_PROFILES[0]!.id);
  const profile = getPlayable(pid);
  const stats = useMemo(() => positionStats(profile), [profile]);
  const dist = useMemo(() => sumDistribution(), []);
  const [lossPos, setLossPos] = useState('big');
  const [k, setK] = useState('5');
  const [n, setN] = useState('36');
  const [fTotal, setFTotal] = useState('all');
  const [fTrip, setFTrip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const pos = stats.find((s) => s.position.id === lossPos) ?? stats[0]!;
  const kk = Math.max(0, Math.min(1000, Math.floor(Number(k)) || 0));
  const nn = Math.max(0, Math.min(100000, Math.floor(Number(n)) || 0));
  const outcomes = useMemo(() => ALL_OUTCOMES.map((d, i) => ({ i, d })).filter(({ d }) => (fTotal === 'all' || diceTotal(d) === Number(fTotal)) && (!fTrip || isTriple(d))), [fTotal, fTrip]);

  const recent = app.backtests.slice(0, 4);
  const runRef = async () => {
    setBusy(true); setMsg('');
    try {
      for (const id of ['big-flat', 'any-triple', 'five-triples', 'martingale-big']) {
        const strategy = PRESET_STRATEGIES.find((s) => s.id === id)!;
        setMsg(`Running ${strategy.name}…`);
        const s = await runSimulation({ profileId: pid, strategy, startingCents: 10_000, rounds: 100, lossLimitCents: null, profitTargetCents: null, maxStakeCents: null, trials: 10_000, seed: 'reference-001' });
        await app.saveBacktest(s);
      }
      setMsg('Reference simulations complete (10,000 trials × 100 rounds, A$100 bankroll, seed reference-001).');
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="grid">
      <div className="card">
        <h1>Probability research</h1>
        <div style={{ maxWidth: 560 }}><ProfileSelect value={pid} onChange={setPid} label="Analytics rules profile" testId="an-profile" /></div>
        <ProfileWarning profile={profile} />
        <div className="banner info" style={{ marginTop: '.7rem' }} data-testid="independence-note">
          <b>Past results never change future probabilities.</b> Each roll of three fair dice is independent: after ten Bigs in a row the next roll still has exactly the same chance of a Big as before. Frequency tables of past rolls describe what happened; they are <b>not</b> a prediction system and cannot reveal a “hot” or “due” number.
        </div>
      </div>

      <div className="card">
        <h2>Exact probability, payout and house edge for every position</h2>
        <p className="small muted">Computed by enumerating all 216 ordered outcomes: winning outcomes / 216, so every probability is an exact fraction. RTP = long-run return per unit wagered; house edge = 1 − RTP. Click a header to sort.</p>
        <PositionTable profileId={pid} />
      </div>

      <div className="card">
        <h2>House edge across rules profiles</h2>
        <div className="scroll"><table data-testid="profile-compare"><thead><tr><th>Position</th>{PLAYABLE_PROFILES.map((p) => <th key={p.id} className="r">{p.short}</th>)}</tr></thead>
          <tbody>{KEY_POSITIONS.map(([id, label]) => (
            <tr key={id}><td>{label}</td>{PLAYABLE_PROFILES.map((p) => { const s = positionStats(p).find((x) => x.position.id === id); return <td key={p.id} className="r num">{s ? `${pct(s.houseEdge, 2)} · ${s.position.kind === 'single' ? 'tiered' : s.maxOdds + ':1'}` : <span className="muted">not offered</span>}</td>; })}</tr>
          ))}</tbody></table></div>
        <p className="small muted">Doubles and triples differ between profiles because Schedule 8(a) clause 6 says 12:1 / 190:1 while Diagram 8(a) and The Star Gold Coast’s guide print 11:1 / 180:1. See the Game Guide (Research &amp; Verification).</p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))' }}>
        <div className="card">
          <h2>Dice-sum distribution</h2>
          <BarChart title="Probability of each dice total" data={dist.map((d) => ({ label: String(d.total), value: d.probability }))} yFormat={(v) => `${(v * 100).toFixed(1)}%`} xLabel="Total of three dice" />
          <p className="small muted">Counts of 216: {dist.map((d) => `${d.total}→${d.count}`).join(' · ')}.</p>
        </div>
        <div className="card">
          <h2>Consecutive losses &amp; triples</h2>
          <div className="row">
            <label>Position<select aria-label="Loss position" value={lossPos} onChange={(e) => setLossPos(e.target.value)}>{stats.map((s) => <option key={s.position.id} value={s.position.id}>{s.position.label}</option>)}</select></label>
            <label>Consecutive losses (k)<input aria-label="Consecutive losses" data-testid="calc-k" value={k} onChange={(e) => setK(e.target.value)} style={{ width: '6rem' }} /></label>
          </div>
          <p data-testid="calc-loss-result">P(lose {kk} in a row on {pos.position.label}) = (1 − {pct(pos.pWin, 3)})<sup>{kk}</sup> = <b>{pct(pConsecutiveLosses(pos.pWin, kk), 4)}</b></p>
          <p className="small muted">Independent rounds: this is the chance <i>before</i> the run starts. After {kk} losses the next round still loses with probability {pct(pos.pLose, 3)}.</p>
          <hr style={{ borderColor: 'var(--line)' }} />
          <div className="row"><label>Rounds (n)<input aria-label="Rounds for triple probability" data-testid="calc-n" value={n} onChange={(e) => setN(e.target.value)} style={{ width: '7rem' }} /></label></div>
          <p data-testid="calc-triple-result">P(at least one triple in {nn} rounds) = 1 − (35/36)<sup>{nn}</sup> = <b>{pct(pAtLeastOneWin(1 / 36, nn), 3)}</b></p>
          <div className="xscroll"><table><thead><tr><th>Rounds</th>{[10, 36, 50, 100, 200, 500].map((x) => <th key={x} className="r">{x}</th>)}</tr></thead><tbody><tr><td>P(≥1 triple)</td>{[10, 36, 50, 100, 200, 500].map((x) => <td key={x} className="r num">{pct(pAtLeastOneWin(1 / 36, x), 1)}</td>)}</tr></tbody></table></div>
          <p className="small muted">That is the chance of seeing a triple, not of profiting: one win does not necessarily cover the losing rounds.</p>
        </div>
      </div>

      <ExactCalculator profile={profile} />
      <ObservedPanel />
      <BankrollPanel />

      <div className="card">
        <h2>Strategy charts from saved backtests</h2>
        <div className="row"><button onClick={runRef} disabled={busy} data-testid="run-reference">Run reference simulations</button><span className="small muted" role="status">{msg}</span></div>
        {recent.length === 0 ? <div className="empty" style={{ marginTop: '.6rem' }}>No backtests yet. Run the reference simulations above or use the Strategy Lab.</div> : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))', marginTop: '.6rem' }} data-testid="strategy-charts">
            <div><h4>Bankroll survival curves</h4><LineChart title="Bankroll survival curves" series={recent.map((b, i) => ({ name: b.summary.config.strategy.name, colour: SERIES_COLOURS[i]!, points: b.summary.path.rounds.map((x, j) => ({ x, y: 1 - b.summary.path.ruinFraction[j]! })) }))} yFormat={(v) => `${(v * 100).toFixed(0)}%`} yMin={0} yMax={1} xLabel="Round" /></div>
            <div><h4>Mean bankroll by round</h4><LineChart title="Mean bankroll by round" series={recent.map((b, i) => ({ name: b.summary.config.strategy.name, colour: SERIES_COLOURS[i]!, points: b.summary.path.rounds.map((x, j) => ({ x, y: b.summary.path.meanBankrollCents[j]! / 100 })) }))} yFormat={(v) => `A$${v.toFixed(0)}`} xLabel="Round" /></div>
            <div><h4>Ending bankroll distribution — {recent[0]!.summary.config.strategy.name}</h4><BarChart title="Ending net result distribution" data={recent[0]!.summary.histogram.counts.map((c, j) => ({ label: `${(((recent[0]!.summary.histogram.edges[j]! + recent[0]!.summary.histogram.edges[j + 1]!) / 2) / 100).toFixed(0)}`, value: c / recent[0]!.summary.trials, colour: recent[0]!.summary.histogram.edges[j + 1]! <= 0 ? '#e4665f' : '#34b184' }))} yFormat={(v) => `${(v * 100).toFixed(0)}%`} xLabel="Net result (A$)" labelEvery={5} /></div>
            <div><h4>Strategy comparison: expected loss</h4><BarChart title="Expected loss by strategy (A$)" data={recent.map((b, i) => ({ label: `S${i + 1}`, value: b.summary.expectedLossCents / 100, colour: SERIES_COLOURS[i] }))} yFormat={(v) => `A$${v.toFixed(0)}`} desc={recent.map((b, i) => `S${i + 1} = ${b.summary.config.strategy.name}`).join('; ')} /><p className="small muted">{recent.map((b, i) => `S${i + 1}: ${b.summary.config.strategy.name}`).join(' · ')}</p></div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>All 216 ordered outcomes</h2>
        <div className="row">
          <label>Total<select aria-label="Filter by total" data-testid="outcome-total" value={fTotal} onChange={(e) => setFTotal(e.target.value)}><option value="all">All totals</option>{dist.map((d) => <option key={d.total} value={d.total}>{d.total}</option>)}</select></label>
          <label className="inline"><input type="checkbox" checked={fTrip} onChange={(e) => setFTrip(e.target.checked)} data-testid="outcome-triples" /> Triples only</label>
          <span className="muted small" data-testid="outcome-count">{outcomes.length} of 216 outcomes · each has probability 1/216 = {pct(1 / 216, 4)}</span>
        </div>
        <div className="scroll" style={{ marginTop: '.5rem' }}><table data-testid="outcome-table"><thead><tr><th>#</th><th>Die 1</th><th>Die 2</th><th>Die 3</th><th>Total</th><th>Big / Small</th><th className="r">Probability</th></tr></thead>
          <tbody>{outcomes.map(({ i, d }) => (
            <tr key={i}><td>{i + 1}</td><td>{d[0]}</td><td>{d[1]}</td><td>{d[2]}</td><td>{diceTotal(d)}</td><td>{isTriple(d) ? 'Triple — Big/Small lose' : diceTotal(d) >= 11 ? 'Big' : 'Small'}</td><td className="r num">1/216</td></tr>
          ))}</tbody></table></div>
      </div>
    </div>
  );
}
