import { useMemo, useState } from 'react';
import { diceTotal, isTriple } from '../engine/core';
import { exactFlatSession } from '../engine/exact';
import { formatAUD, parseDollarsToCents } from '../engine/money';
import { sumDistribution } from '../engine/probability';
import type { DataSource, Dice, PlayableProfile } from '../engine/types';
import { sessionStats } from '../game/session';
import { chiSquareGof, wilson } from '../rng/stats';
import { PRESET_STRATEGIES } from '../strategy/presets';
import { downloadText } from '../storage/db';
import { BarChart, LineChart } from './charts';
import { Stat, money, pct, plClass } from './parts';
import { useApp } from './store';

const SOURCES: { id: DataSource; label: string }[] = [
  { id: 'simulated', label: 'Simulated Results (your sessions)' }, { id: 'historical', label: 'Historical Replay (imported datasets)' },
  { id: 'manual', label: 'Manual Results (your observations)' }, { id: 'live', label: 'Verified Live Results (unavailable)' },
];
const csvEsc = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/** Observed vs expected for ONE data source at a time (sources are never mixed). Not a prediction tool. */
export function ObservedPanel() {
  const app = useApp();
  const [source, setSource] = useState<DataSource>('simulated');
  const [datasetId, setDatasetId] = useState('all');
  const results: Dice[] = useMemo(() => {
    const fromSessions = (mode: DataSource) => [...app.history, ...(app.session ? [app.session] : [])].filter((s) => s.mode === mode).flatMap((s) => s.rounds.flatMap((r) => (r.dice ? [r.dice] : [])));
    if (source === 'simulated') return fromSessions('simulated');
    if (source === 'manual') return [...app.manual.map((m) => m.dice), ...fromSessions('manual')];
    if (source === 'historical') return app.datasets.filter((d) => datasetId === 'all' || d.id === datasetId).flatMap((d) => d.records.map((r) => r.dice));
    return [];
  }, [app.history, app.session, app.manual, app.datasets, source, datasetId]);
  const n = results.length;
  const dist = sumDistribution();
  const sumObs = dist.map((d) => results.filter((r) => diceTotal(r) === d.total).length);
  const faceObs = [1, 2, 3, 4, 5, 6].map((f) => results.reduce((t, r) => t + r.filter((x) => x === f).length, 0));
  const tripObs = [1, 2, 3, 4, 5, 6].map((f) => results.filter((r) => isTriple(r) && r[0] === f).length);
  const anyTrip = tripObs.reduce((a, b) => a + b, 0);
  const sumTest = n >= 100 ? chiSquareGof(sumObs, dist.map((d) => d.probability * n)) : null;
  const faceTest = n >= 100 ? chiSquareGof(faceObs, new Array<number>(6).fill((n * 3) / 6)) : null;
  const [tlo, thi] = wilson(anyTrip, n);
  const rows = [
    ...dist.map((d, i) => ({ group: 'Dice total', item: String(d.total), observed: sumObs[i]!, expected: d.probability * n })),
    ...faceObs.map((c, i) => ({ group: 'Individual die face (all three dice)', item: String(i + 1), observed: c, expected: (n * 3) / 6 })),
    ...tripObs.map((c, i) => ({ group: 'Specific triple', item: `Triple ${i + 1}`, observed: c, expected: n / 216 })),
    { group: 'Any triple', item: 'Any', observed: anyTrip, expected: n / 36 },
  ];
  const exportCsv = () => downloadText(`observed-vs-expected-${source}.csv`, ['source,group,item,observed,expected,sample_size', ...rows.map((r) => [source, r.group, r.item, r.observed, r.expected.toFixed(4), n].map(csvEsc).join(','))].join('\n') + '\n', 'text/csv');
  const exportJson = () => downloadText(`observed-vs-expected-${source}.json`, JSON.stringify({ source, sampleSize: n, note: 'Descriptive only: past results do not predict future independent rolls.', chiSquareSums: sumTest, chiSquareFaces: faceTest, rows }, null, 2), 'application/json');
  return (
    <div className="card" data-testid="observed-panel">
      <h2>Observed vs expected results</h2>
      <div className="row">
        <label>Data source (never mixed)
          <select aria-label="Observed data source" data-testid="observed-source" value={source} onChange={(e) => setSource(e.target.value as DataSource)}>{SOURCES.map((s) => <option key={s.id} value={s.id} disabled={s.id === 'live'}>{s.label}</option>)}</select></label>
        {source === 'historical' && <label>Dataset<select aria-label="Observed dataset" value={datasetId} onChange={(e) => setDatasetId(e.target.value)}><option value="all">All imported datasets</option>{app.datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        <span className="small muted" data-testid="observed-n">Sample size N = {n.toLocaleString()} rolls</span>
        <button onClick={exportCsv} disabled={!n} data-testid="observed-csv">Export CSV</button><button onClick={exportJson} disabled={!n}>Export JSON</button>
      </div>
      <p className="banner info small" data-testid="no-prediction">Observed frequencies describe what happened. They are <b>not</b> a prediction system: dice rolls are independent, so no total, triple, streak, “hot” or “cold” number changes the probability of the next roll. Small samples deviate from expectation by chance alone.</p>
      {n === 0 ? <div className="empty">No results from this source yet.{source === 'live' ? ' Verified live results are unavailable: no authorised feed exists.' : ''}</div> : (
        <>
          <BarChart title="Observed share of each dice total" data={dist.map((d, i) => ({ label: String(d.total), value: sumObs[i]! / n }))} yFormat={(v) => `${(v * 100).toFixed(0)}%`} xLabel="Dice total" desc="Compare with the expected shares in the table below." />
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))' }}>
            <Stat label="Chi-square, dice totals" value={sumTest ? `χ² ${sumTest.stat.toFixed(1)} (df ${sumTest.df}) · p ${sumTest.p.toFixed(3)}` : 'needs ≥ 100 rolls'} />
            <Stat label="Chi-square, die faces" value={faceTest ? `χ² ${faceTest.stat.toFixed(1)} (df ${faceTest.df}) · p ${faceTest.p.toFixed(3)}` : 'needs ≥ 100 rolls'} />
            <Stat label="Any triple: observed vs 1/36" value={`${anyTrip} of ${n} = ${pct(anyTrip / n, 2)} (95% CI ${pct(tlo, 2)}–${pct(thi, 2)}; expected 2.78%)`} />
          </div>
          <div className="scroll" style={{ marginTop: '.6rem' }}><table data-testid="observed-table"><thead><tr><th>Group</th><th>Item</th><th className="r">Observed</th><th className="r">Expected</th><th className="r">Difference</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={`${r.group}-${r.item}`}><td>{r.group}</td><td>{r.item}</td><td className="r num">{r.observed}</td><td className="r num">{r.expected.toFixed(2)}</td><td className={`r num ${r.observed >= r.expected ? '' : ''}`}>{(r.observed - r.expected).toFixed(2)}</td></tr>)}</tbody></table></div>
        </>
      )}
    </div>
  );
}

/** Virtual bankroll performance of completed sessions, separated by result source. */
export function BankrollPanel() {
  const { history } = useApp();
  const [source, setSource] = useState<DataSource | 'all'>('all');
  const rows = history.filter((s) => source === 'all' || s.mode === source).map((s) => ({ s, st: sessionStats(s) })).sort((a, b) => a.s.startedAt.localeCompare(b.s.startedAt));
  let cum = 0;
  const cumPts = rows.map((r, i) => { cum += r.st.netCents; return { x: i + 1, y: cum / 100 }; });
  const totals = rows.reduce((t, r) => ({ turnover: t.turnover + r.st.turnoverCents, net: t.net + r.st.netCents, rounds: t.rounds + r.st.rounds }), { turnover: 0, net: 0, rounds: 0 });
  return (
    <div className="card" data-testid="bankroll-panel">
      <h2>Virtual bankroll performance</h2>
      <div className="row"><label>Source<select aria-label="Bankroll source filter" value={source} onChange={(e) => setSource(e.target.value as DataSource | 'all')}><option value="all">All (listed separately)</option><option value="simulated">Simulated</option><option value="historical">Historical (user-supplied)</option><option value="manual">Manual</option></select></label></div>
      {rows.length === 0 ? <div className="empty">No completed sessions yet.</div> : (
        <>
          <div className="stats"><Stat label="Sessions" value={rows.length} /><Stat label="Rounds" value={totals.rounds} /><Stat label="Total turnover (virtual)" value={money(totals.turnover)} /><Stat label="Net profit / loss (virtual)" value={money(totals.net, true)} tone={totals.net > 0 ? 'pos' : totals.net < 0 ? 'neg' : undefined} /></div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', marginTop: '.6rem' }}>
            <BarChart title="Net result of each session (A$)" data={rows.map((r, i) => ({ label: String(i + 1), value: r.st.netCents / 100, colour: r.st.netCents >= 0 ? '#34b184' : '#e4665f' }))} yFormat={(v) => `A$${v.toFixed(0)}`} xLabel="Session (oldest first)" />
            <LineChart title="Cumulative net result (A$)" series={[{ name: 'Cumulative', colour: '#cfa84c', points: cumPts }]} yFormat={(v) => `A$${v.toFixed(0)}`} xLabel="Session" />
          </div>
          <div className="scroll" style={{ marginTop: '.5rem' }}><table><thead><tr><th>Session</th><th>Source</th><th>Rules profile</th><th className="r">Rounds</th><th className="r">Turnover</th><th className="r">Net</th><th className="r">Max drawdown</th></tr></thead>
            <tbody>{rows.map(({ s, st }) => <tr key={s.id}><td className="mono">{s.id}</td><td>{s.dataLabel.split(' (')[0]}</td><td>{s.profileName}</td><td className="r num">{st.rounds}</td><td className="r num">{money(st.turnoverCents)}</td><td className={`r num ${plClass(st.netCents)}`}>{money(st.netCents, true)}</td><td className="r num">{money(st.maxDrawdownCents)}</td></tr>)}</tbody></table></div>
        </>
      )}
    </div>
  );
}

/** EXACT risk calculator for flat plans (dynamic programming, same session rules as the Monte Carlo engine). */
export function ExactCalculator({ profile }: { profile: PlayableProfile }) {
  const flat = PRESET_STRATEGIES.filter((s) => s.kind === 'fixed' && s.progression.type === 'none');
  const [sid, setSid] = useState('five-triples');
  const [bankroll, setBankroll] = useState('100');
  const [rounds, setRounds] = useState('100');
  const [res, setRes] = useState<ReturnType<typeof exactFlatSession> | null>(null);
  const strategy = flat.find((s) => s.id === sid)!;
  const run = () => {
    const b = parseDollarsToCents(bankroll); const r = Math.floor(Number(rounds));
    if (b === null || !Number.isFinite(r)) { setRes({ ok: false, error: 'Enter a bankroll in dollars and a whole number of rounds.' }); return; }
    try { setRes(exactFlatSession(profile, strategy.allocation.map((a) => ({ positionId: a.positionId, amountCents: a.amountCents })), b, r)); }
    catch (e) { setRes({ ok: false, error: (e as Error).message }); }
  };
  return (
    <div className="card" data-testid="exact-calculator">
      <h2>Exact risk of bankroll exhaustion (flat plans)</h2>
      <p className="small muted">Solved exactly by dynamic programming over every possible sequence — no sampling error. “Exhausted” = the bankroll cannot fund the next required stake. This is risk arithmetic, not a way to win: every plan has a negative expected value.</p>
      <div className="row">
        <label>Plan<select aria-label="Exact plan" data-testid="exact-plan" value={sid} onChange={(e) => setSid(e.target.value)}>{flat.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Bankroll (A$, virtual)<input aria-label="Exact bankroll" data-testid="exact-bankroll" value={bankroll} onChange={(e) => setBankroll(e.target.value)} style={{ width: '7rem' }} /></label>
        <label>Rounds<input aria-label="Exact rounds" data-testid="exact-rounds" value={rounds} onChange={(e) => setRounds(e.target.value)} style={{ width: '6rem' }} /></label>
        <button className="primary" data-testid="exact-run" onClick={run}>Calculate exactly</button>
      </div>
      {res && !res.ok && <p className="banner err" role="alert" data-testid="exact-error">{res.error}</p>}
      {res && res.ok && (
        <div className="stats" style={{ marginTop: '.6rem' }} data-testid="exact-result">
          <Stat label="Stake per round" value={formatAUD(res.stakePerRoundCents)} /><Stat label="Expected net per round" value={formatAUD(Math.round(res.evPerRoundCents))} tone="neg" />
          <Stat label="Mean ending bankroll" value={formatAUD(Math.round(res.meanEndingCents))} testId="exact-mean" /><Stat label="P(finish profitably)" value={pct(res.pProfitable, 3)} testId="exact-profit" />
          <Stat label="P(≥1 winning round)" value={pct(res.pAtLeastOneWinningRound, 3)} /><Stat label="P(bankroll exhausted)" value={pct(res.pCannotFund, 3)} testId="exact-exhausted" />
          <Stat label="P(doubles at some point)" value={pct(res.pDoubled, 3)} />
        </div>
      )}
    </div>
  );
}


