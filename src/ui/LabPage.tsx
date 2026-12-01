import { useMemo, useRef, useState } from 'react';
import { buildPositions } from '../engine/core';
import { formatAUD, parseDollarsToCents } from '../engine/money';
import { randomSeed } from '../rng';
import { PLAYABLE_PROFILES, getPlayable } from '../rules';
import { exactFlatSession } from '../engine/exact';
import { ProfileSelect, ProfileWarning } from './profile';
import { runSimulation } from '../sim/runner';
import { summaryToCsv, type SimSummary } from '../sim/summary';
import { downloadText } from '../storage/db';
import { PRESET_STRATEGIES, newCustomStrategy } from '../strategy/presets';
import { validateSimConfig, type SimConfig, type Strategy } from '../strategy/types';
import { BarChart, LineChart, SERIES_COLOURS } from './charts';
import { Stat, money, pct } from './parts';
import { useApp } from './store';

const dollars = (c: number) => `${c < 0 ? '−' : ''}A$${Math.abs(c / 100).toFixed(0)}`;
const ci = (p: { p: number; lo: number; hi: number }) => `${pct(p.p, 2)} (95% CI ${pct(p.lo, 2)}–${pct(p.hi, 2)})`;

export function ComparisonTable({ runs }: { runs: SimSummary[] }) {
  return (
    <div className="scroll"><table data-testid="comparison-table">
      <thead><tr><th>Strategy</th><th className="r">Avg ending</th><th className="r">Median</th><th className="r">Expected loss</th><th className="r">P(profitable session)</th><th className="r">P(≥1 win round)</th><th className="r">P(exhausted)</th><th className="r">P(double)</th><th className="r">Avg wagered</th><th className="r">Loss per A$100 wagered</th><th className="r">Max DD p95</th></tr></thead>
      <tbody>{runs.map((s, i) => (
        <tr key={i}><td>{s.config.strategy.name}<br /><span className="muted small">{s.trials.toLocaleString()} trials · {s.config.rounds} rounds · A${(s.config.startingCents / 100).toFixed(0)} · seed {s.config.seed}</span></td>
          <td className="r num">{money(Math.round(s.meanEndingCents))}</td><td className="r num">{money(Math.round(s.medianEndingCents))}</td><td className="r num neg">{money(Math.round(s.expectedLossCents))}</td>
          <td className="r num">{pct(s.pProfitableSession.p, 1)}</td><td className="r num">{pct(s.pAtLeastOneWinningRound.p, 1)}</td><td className="r num">{pct(s.pExhausted.p, 1)}</td><td className="r num">{pct(s.pDoubled.p, 1)}</td>
          <td className="r num">{money(Math.round(s.avgTurnoverCents))}</td><td className="r num">{s.avgTurnoverCents ? money(Math.round((s.expectedLossCents / s.avgTurnoverCents) * 10000)) : '–'}</td><td className="r num">{money(Math.round(s.maxDrawdown.p95Cents))}</td></tr>
      ))}</tbody></table></div>
  );
}

/** Exact (dynamic-programming) values beside the Monte Carlo result, for flat plans without stop rules. */
function ExactCompare({ s }: { s: SimSummary }) {
  const c = s.config;
  const eligible = c.strategy.kind === 'fixed' && c.strategy.progression.type === 'none' && c.lossLimitCents === null && c.profitTargetCents === null && c.maxStakeCents === null && c.rounds <= 2000;
  const [res, setRes] = useState<ReturnType<typeof exactFlatSession> | null>(null);
  if (!eligible) return <p className="small muted" data-testid="exact-unavailable">Exact validation is available for flat fixed-wager plans without stop rules, stake caps or progressions; this run uses the Monte Carlo engine only.</p>;
  const run = () => { try { setRes(exactFlatSession(getPlayable(c.profileId), c.strategy.allocation.map((a) => ({ positionId: a.positionId, amountCents: a.amountCents })), c.startingCents, c.rounds)); } catch (e) { setRes({ ok: false, error: (e as Error).message }); } };
  const se = s.sdEndingCents / Math.sqrt(s.trials);
  const rows = res && res.ok ? [
    ['Mean ending bankroll', formatAUD(Math.round(res.meanEndingCents)), formatAUD(Math.round(s.meanEndingCents)), (s.meanEndingCents - res.meanEndingCents) / Math.max(se, 1e-9)],
    ['P(finish profitably)', pct(res.pProfitable, 3), pct(s.pProfitableSession.p, 3), (s.pProfitableSession.p - res.pProfitable) / Math.sqrt(Math.max(res.pProfitable * (1 - res.pProfitable), 1e-12) / s.trials)],
    ['P(≥1 winning round)', pct(res.pAtLeastOneWinningRound, 3), pct(s.pAtLeastOneWinningRound.p, 3), (s.pAtLeastOneWinningRound.p - res.pAtLeastOneWinningRound) / Math.sqrt(Math.max(res.pAtLeastOneWinningRound * (1 - res.pAtLeastOneWinningRound), 1e-12) / s.trials)],
    ['P(bankroll exhausted)', pct(res.pCannotFund, 3), pct(s.pExhausted.p, 3), (s.pExhausted.p - res.pCannotFund) / Math.sqrt(Math.max(res.pCannotFund * (1 - res.pCannotFund), 1e-12) / s.trials)],
  ] as [string, string, string, number][] : [];
  return (
    <div data-testid="exact-compare" style={{ margin: '.5rem 0' }}>
      <button data-testid="exact-compare-run" onClick={run}>Validate against the exact calculation</button>
      {res && !res.ok && <p className="banner err small" role="alert">{res.error}</p>}
      {rows.length > 0 && (
        <div className="scroll" style={{ marginTop: '.4rem' }}><table data-testid="exact-compare-table"><thead><tr><th>Metric</th><th className="r">Exact</th><th className="r">Monte Carlo</th><th className="r">z (sampling error)</th></tr></thead>
          <tbody>{rows.map(([m, e, v, z]) => <tr key={m}><td>{m}</td><td className="r num">{e}</td><td className="r num">{v}</td><td className="r num">{z.toFixed(2)}</td></tr>)}</tbody></table>
          <p className="small muted" style={{ padding: '.3rem .5rem' }}>|z| below about 3 means the simulation agrees with the exact solution within sampling error. The exact solution uses the same pay table and the same session rules as this run.</p></div>
      )}
    </div>
  );
}

export function ResultView({ s }: { s: SimSummary }) {
  const net = s.histogram;
  const bars = net.counts.map((c, i) => ({ label: dollars((net.edges[i]! + net.edges[i + 1]!) / 2), value: c / s.trials, colour: net.edges[i + 1]! <= 0 ? '#e4665f' : '#34b184' }));
  const dd = s.ddHistogram;
  const ddBars = dd.counts.map((c, i) => ({ label: dollars((dd.edges[i]! + dd.edges[i + 1]!) / 2), value: c / s.trials }));
  const t = s.theoretical;
  const simPerRound = s.avgRoundsPlayed ? (s.meanEndingCents - s.config.startingCents) / s.avgRoundsPlayed : 0;
  const noStops = s.endReasons[0]!.count === s.trials;
  const start = s.config.startingCents;
  const plain = `A typical session like this ends with ${money(Math.round(s.medianEndingCents))} from a ${money(start)} start (the average is ${money(Math.round(s.meanEndingCents))}), and about ${pct(s.pExhausted.p, 0)} of sessions run out of virtual money. Every bet has a house edge, so the average result sits below the starting balance. Sessions that finish ahead are luck, not a method.`;
  return (
    <div data-testid="sim-result">
      <p className="datalabel sim">SIMULATED RESULTS — Monte Carlo of independent fair dice, not casino data</p>
      <h3 style={{ marginTop: '.7rem' }}>Key results</h3>
      <div className="keyres">
        <div className="kfig"><span className="l">Average final balance</span><span className="v num" data-testid="r-mean">{money(Math.round(s.meanEndingCents))}</span><span className="sub">from {money(start)}</span></div>
        <div className="kfig"><span className="l">Median final balance</span><span className="v num">{money(Math.round(s.medianEndingCents))}</span><span className="sub">the middle result</span></div>
        <div className="kfig"><span className="l">Expected loss</span><span className={`v num ${s.expectedLossCents > 0 ? 'neg' : 'pos'}`} data-testid="r-loss">{money(Math.round(s.expectedLossCents))}</span><span className="sub">per session on average</span></div>
        <div className="kfig"><span className="l">Risk of running out</span><span className="v num" data-testid="r-exhaust">{pct(s.pExhausted.p, 1)}</span><span className="sub">sessions that cannot fund the next bet</span></div>
      </div>
      <p className="plain" data-testid="r-plain">{plain}</p>
      {s.theoretical.evPerRoundCents !== null && (
        <p className="banner err small" data-testid="ev-note"><b>Positive sessions are not positive expectation.</b> The exact expected result of this plan is <b>{formatAUD(Math.round(s.theoretical.evPerRoundCents))}</b> per round ({pct(-s.theoretical.evPerRoundCents / Math.max(1, s.theoretical.baseStakeCents ?? 1), 2)} of the amount wagered), negative for every position in every profile. Individual sessions that finish ahead are variance; this is not a way to win real money.</p>
      )}
      <h4>How the final results are spread</h4>
      <BarChart title="Distribution of net profit or loss per session" data={bars} yFormat={(v) => `${(v * 100).toFixed(0)}%`} xLabel="Net result (A$, bin centre)" labelEvery={5} desc="Red bars are losses, green bars profits." />
      <div className="row" style={{ margin: '.6rem 0' }}><button data-testid="export-run-csv" onClick={() => downloadText(`backtest-${s.config.seed}.csv`, summaryToCsv(s), 'text/csv')}>Export summary CSV</button><button data-testid="export-run-json" onClick={() => downloadText(`backtest-${s.config.seed}.json`, JSON.stringify(s, null, 2), 'application/json')}>Export full JSON</button></div>
      <details className="adv more-stats" data-testid="more-stats"><summary>More statistics and charts</summary>
        <div className="stats" style={{ marginTop: '.6rem' }}>
          <Stat label="Chance of finishing ahead" value={pct(s.pProfitableSession.p, 2)} testId="r-pprofit" />
          <Stat label="Chance of at least one winning round" value={pct(s.pAtLeastOneWinningRound.p, 2)} testId="r-pany" />
          <Stat label="Chance of doubling the bankroll" value={pct(s.pDoubled.p, 2)} />
          {s.pProfitTarget && <Stat label="Chance of reaching the profit target" value={pct(s.pProfitTarget.p, 2)} />}
          <Stat label="Spread of results (std deviation)" value={money(Math.round(s.sdEndingCents))} />
          <Stat label="Average rounds played" value={s.avgRoundsPlayed.toFixed(1)} />
          <Stat label="Average total wagered" value={money(Math.round(s.avgTurnoverCents))} testId="r-turnover" />
          <Stat label="Longest losing streak (avg / max)" value={`${s.longestLosingStreak.mean.toFixed(1)} / ${s.longestLosingStreak.max}`} />
          <Stat label="Run time" value={`${(s.elapsedMs / 1000).toFixed(2)}s · ${s.workers} worker${s.workers > 1 ? 's' : ''}`} />
        </div>
        <p className="banner small" style={{ marginTop: '.6rem' }}><b>Two different probabilities:</b> winning <i>at least one round</i> ({ci(s.pAtLeastOneWinningRound)}) is not the same as <i>finishing the session in profit</i> ({ci(s.pProfitableSession)}). A single big win can still leave a session behind after many small losses. Neither a profitable session nor a profitable strategy tells you anything about the next round.</p>
        <ExactCompare s={s} />
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,380px),1fr))', marginTop: '.6rem' }}>
          <div><h4>Mean bankroll by round</h4><LineChart title="Mean bankroll over the session" series={[{ name: 'Mean bankroll', colour: SERIES_COLOURS[0]!, points: s.path.rounds.map((x, i) => ({ x, y: s.path.meanBankrollCents[i]! })) }]} yFormat={(v) => dollars(v)} xLabel="Round" /></div>
          <div><h4>Bankroll survival (not yet unable to fund the next stake)</h4><LineChart title="Survival curve" series={[{ name: 'Survival', colour: SERIES_COLOURS[1]!, points: s.path.rounds.map((x, i) => ({ x, y: 1 - s.path.ruinFraction[i]! })) }]} yFormat={(v) => `${(v * 100).toFixed(0)}%`} xLabel="Round" yMin={0} yMax={1} /></div>
          <div><h4>Maximum drawdown distribution</h4><BarChart title="Distribution of maximum drawdown" data={ddBars} yFormat={(v) => `${(v * 100).toFixed(0)}%`} xLabel="Max drawdown (A$, bin centre)" labelEvery={5} /></div>
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,340px),1fr))', marginTop: '.6rem' }}>
          <div><h4>Net P/L percentiles</h4>
            <div className="xscroll"><table><tbody>{Object.entries(s.netPctiles).map(([k, v]) => <tr key={k}><td>P{k.slice(1)}</td><td className={`r num ${v < 0 ? 'neg' : 'pos'}`}>{money(Math.round(v), true)}</td></tr>)}</tbody></table></div></div>
          <div><h4>Confidence intervals & drawdown</h4>
            <dl className="kv">
              <dt>Mean ending (95% CI)</dt><dd className="num">{money(Math.round(s.meanEndingCI[0]))} – {money(Math.round(s.meanEndingCI[1]))}</dd>
              <dt>P(profitable session)</dt><dd className="num">{pct(s.pProfitableSession.lo)} – {pct(s.pProfitableSession.hi)}</dd>
              <dt>P(exhausted)</dt><dd className="num">{pct(s.pExhausted.lo)} – {pct(s.pExhausted.hi)}</dd>
              <dt>Max drawdown mean / p95 / p99</dt><dd className="num">{money(Math.round(s.maxDrawdown.meanCents))} / {money(Math.round(s.maxDrawdown.p95Cents))} / {money(Math.round(s.maxDrawdown.p99Cents))}</dd>
              <dt>Session ended by</dt><dd className="small">{s.endReasons.filter((e) => e.count).map((e) => `${e.label} ${pct(e.fraction, 1)}`).join(' · ')}</dd>
            </dl></div>
          <div><h4>Exact-probability cross-check</h4>
            {t.evPerRoundCents !== null ? (
              <p className="small" data-testid="exact-check">Exact expected net per round for the base allocation: <b>{formatAUD(Math.round(t.evPerRoundCents))}</b> ({t.evPerRoundCents.toFixed(2)}¢). Simulated mean net per round played: <b>{simPerRound.toFixed(2)}¢</b>. {noStops && t.meanNetIfNoStopsCents !== null ? `No stop rule triggered, so the exact mean session result is ${formatAUD(Math.round(t.meanNetIfNoStopsCents))}; simulated: ${formatAUD(Math.round(s.meanEndingCents - s.config.startingCents))}.` : 'Progression, stop rules, a stake cap or a funding limit change the stake or end sessions early, so “rounds × per-round EV” does not apply to this run. (Expected loss is still house edge × the amount actually wagered: see the average wagered figure.)'}</p>
            ) : <p className="small muted">Percentage staking changes the stake every round; no single exact per-round figure applies.</p>}
          </div>
        </div>
        <p className="small muted">Reproduce exactly: profile “{s.config.profileId}”, seed “{s.config.seed}”, {s.trials.toLocaleString()} trials × {s.config.rounds} rounds. Trial i draws from the stream (seed, i), so results do not depend on how many workers ran.</p>
      </details>
    </div>
  );
}

export function LabPage() {
  const app = useApp();
  const profileId = PLAYABLE_PROFILES.some((p) => p.id === app.settings.profileId) ? app.settings.profileId : PLAYABLE_PROFILES[0]!.id;
  const [pid, setPid] = useState(profileId);
  const profile = getPlayable(pid);
  const positions = useMemo(() => buildPositions(profile), [profile]);
  const all = useMemo(() => [...PRESET_STRATEGIES, ...app.strategies], [app.strategies]);
  const [selId, setSelId] = useState(PRESET_STRATEGIES[0]!.id);
  const [draft, setDraft] = useState<Strategy>(structuredClone(PRESET_STRATEGIES[0]!));
  const [amountText, setAmountText] = useState<Record<number, string>>({});
  const [t, setT] = useState({ bankroll: '100', rounds: '100', loss: '', target: '', maxStake: '', trials: '10000', seed: 'research-001' });
  const [errors, setErrors] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState('');
  const [result, setResult] = useState<SimSummary | null>(null);
  const [runs, setRuns] = useState<SimSummary[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const abort = useRef<AbortController | null>(null);

  const select = (id: string) => { const s = all.find((x) => x.id === id); if (!s) return; setSelId(id); setDraft(structuredClone(s)); setAmountText({}); };
  const isPreset = PRESET_STRATEGIES.some((p) => p.id === selId);
  const upd = (p: Partial<Strategy>) => setDraft((d) => ({ ...d, ...p }));
  const setAlloc = (i: number, p: Partial<{ positionId: string; amountCents: number }>) => setDraft((d) => ({ ...d, allocation: d.allocation.map((a, k) => (k === i ? { ...a, ...p } : a)) }));

  const buildConfig = (strategy: Strategy): { cfg?: SimConfig; errs: string[] } => {
    const errs: string[] = [];
    const optional = (txt: string, name: string) => { if (!txt.trim()) return null; const c = parseDollarsToCents(txt); if (c === null) errs.push(`${name} must be a dollar amount.`); return c; };
    const bankroll = parseDollarsToCents(t.bankroll); if (bankroll === null) errs.push('Starting bankroll must be a dollar amount.');
    const rounds = Number(t.rounds), trials = Number(t.trials);
    const cfg: SimConfig = {
      profileId: pid, strategy, startingCents: bankroll ?? 0, rounds, trials, seed: t.seed,
      lossLimitCents: optional(t.loss, 'Loss limit'), profitTargetCents: optional(t.target, 'Profit target'), maxStakeCents: optional(t.maxStake, 'Maximum stake'),
    };
    if (!errs.length) errs.push(...validateSimConfig(profile, cfg));
    return { cfg, errs };
  };

  const saveDraft = async () => {
    const id = isPreset || !draft.id.startsWith('custom-') ? `custom-${Date.now().toString(36)}` : draft.id;
    const s = { ...draft, id, name: draft.name.trim() || 'Custom strategy' };
    await app.saveStrategy(s); setSelId(id); setDraft(s);
  };

  const exec = async (list: Strategy[]) => {
    const built = list.map((s) => buildConfig(s));
    const errs = built.flatMap((b, i) => b.errs.map((e) => (list.length > 1 ? `${list[i]!.name}: ${e}` : e)));
    setErrors([...new Set(errs)]);
    if (errs.length) return;
    const ac = new AbortController(); abort.current = ac;
    setRunning(true); setProgress(0); setResult(null);
    const done: SimSummary[] = [];
    try {
      for (let i = 0; i < built.length; i++) {
        setLabel(`${list[i]!.name} (${i + 1}/${built.length})`);
        const s = await runSimulation(built[i]!.cfg!, { signal: ac.signal, onProgress: setProgress });
        done.push(s); await app.saveBacktest(s);
        if (list.length === 1) setResult(s);
      }
      setRuns(done); if (list.length > 1) setResult(done[done.length - 1]!);
    } catch (e) {
      if ((e as Error).name === 'AbortError') setErrors(['Simulation cancelled. Nothing was saved for the cancelled run.']); else setErrors([(e as Error).message]);
      if (done.length) setRuns(done);
    } finally { setRunning(false); abort.current = null; }
  };

  const importJson = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 100_000) throw new Error('File is larger than 100 kB.');
      const o = JSON.parse(await f.text()) as Strategy;
      if (!o || typeof o.name !== 'string' || !o.name.trim() || o.name.length > 80 || !Array.isArray(o.allocation) || !['fixed', 'percent'].includes(o.kind)) throw new Error('Not a valid strategy file.');
      if (o.allocation.length === 0 || o.allocation.length > 100) throw new Error('A strategy needs between 1 and 100 allocations.');
      const known = new Set(PLAYABLE_PROFILES.flatMap((p) => buildPositions(p).map((x) => x.id)));
      for (const a of o.allocation) {
        if (typeof a?.positionId !== 'string' || !known.has(a.positionId)) throw new Error(`Unknown position “${String(a?.positionId).slice(0, 30)}”.`);
        if (!Number.isInteger(a.amountCents) || a.amountCents <= 0 || a.amountCents > 100_000_000) throw new Error('Every amount must be a positive whole number of cents.');
      }
      const prog = o.progression?.type ?? 'none';
      if (!['none', 'martingale', 'reverse-martingale', 'dalembert', 'fibonacci'].includes(prog)) throw new Error('Unknown progression type.');
      const steps = o.progression?.maxSteps ?? 0;
      if (!Number.isInteger(steps) || steps < 0 || steps > 50) throw new Error('Progression steps must be a whole number from 0 to 50.');
      const s: Strategy = { id: `custom-${Date.now().toString(36)}`, name: o.name.trim(), description: typeof o.description === 'string' ? o.description.slice(0, 300) : undefined, kind: o.kind, percentOfBankroll: Number.isFinite(o.percentOfBankroll) ? o.percentOfBankroll : undefined, allocation: o.allocation.map((a) => ({ positionId: a.positionId, amountCents: a.amountCents })), progression: { type: prog, maxSteps: steps } };
      await app.saveStrategy(s); setSelId(s.id); setDraft(structuredClone(s)); setAmountText({}); setErrors([]);
    } catch (e) { setErrors([`Import failed: ${(e as Error).message}`]); }
  };

  return (
    <div className="grid">
      <div className="card">
        <h1>Strategy Lab</h1>
        <p className="muted">Test how a betting plan performs over thousands of virtual sessions. The results are <b>risk statistics, not betting advice</b>: every bet has a house edge, so no plan beats it in the long run.</p>
        <ol className="stepbar" aria-label="Steps"><li>Choose a scenario</li><li>Set virtual funds</li><li>Run</li><li>Review results</li></ol>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))' }}>
        <div className="card">
          <h2><span className="stepn">1</span> Choose a scenario</h2>
          <p className="small muted">A scenario is a set of wagers and how they change after wins and losses. The presets are standard betting patterns; the venues publish none.</p>
          <label>Scenario
            <select aria-label="Strategy" data-testid="lab-strategy" value={selId} onChange={(e) => select(e.target.value)}>
              <optgroup label="Presets">{PRESET_STRATEGIES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
              {app.strategies.length > 0 && <optgroup label="Your strategies">{app.strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
            </select>
          </label>
          {draft.description && <p className="small muted">{draft.description}</p>}
          <details className="adv" data-testid="customise"><summary>Customise this scenario</summary>
          <div className="row" style={{ margin: '.5rem 0' }}>
            <button data-testid="lab-new" onClick={() => { const s = newCustomStrategy(); setSelId(s.id); setDraft(s); setAmountText({}); }}>New custom</button>
            <button data-testid="lab-save" onClick={saveDraft}>Save as custom</button>
            <button disabled={isPreset} onClick={async () => { await app.deleteStrategy(selId); select(PRESET_STRATEGIES[0]!.id); }}>Delete</button>
            <button onClick={() => downloadText(`${draft.name.replace(/\W+/g, '-')}.json`, JSON.stringify(draft, null, 2), 'application/json')}>Export JSON</button>
            <label className="inline"><span className="btn" role="button">Import JSON</span><input type="file" accept="application/json,.json" className="sr-only" aria-label="Import strategy JSON" onChange={(e) => importJson(e.target.files?.[0])} /></label>
          </div>
          <label>Name<input aria-label="Strategy name" data-testid="lab-name" value={draft.name} onChange={(e) => upd({ name: e.target.value })} /></label>
          <div className="row" style={{ marginTop: '.4rem' }}>
            <label>Staking
              <select aria-label="Staking type" value={draft.kind} onChange={(e) => upd({ kind: e.target.value as Strategy['kind'], percentOfBankroll: e.target.value === 'percent' ? draft.percentOfBankroll ?? 1 : undefined })}>
                <option value="fixed">Fixed wager per position</option><option value="percent">Fixed % of current bankroll (split equally)</option>
              </select></label>
            {draft.kind === 'percent' && <label>% of bankroll<input aria-label="Percent of bankroll" style={{ width: '6rem' }} value={draft.percentOfBankroll ?? ''} onChange={(e) => upd({ percentOfBankroll: Number(e.target.value) })} /></label>}
            <label>Progression
              <select aria-label="Progression" data-testid="lab-progression" value={draft.progression.type} disabled={draft.kind === 'percent'} onChange={(e) => upd({ progression: { ...draft.progression, type: e.target.value as Strategy['progression']['type'], maxSteps: draft.progression.maxSteps || 6 } })}>
                <option value="none">None (flat)</option><option value="martingale">Martingale (double after loss)</option><option value="reverse-martingale">Reverse Martingale / Paroli (double after win)</option><option value="dalembert">D’Alembert (+1 unit after loss)</option><option value="fibonacci">Fibonacci</option>
              </select></label>
            {draft.progression.type !== 'none' && <label>Max steps<input aria-label="Progression max steps" style={{ width: '5rem' }} value={draft.progression.maxSteps} onChange={(e) => upd({ progression: { ...draft.progression, maxSteps: Number(e.target.value) } })} /></label>}
          </div>
          <h4 style={{ marginTop: '.7rem' }}>Wager allocation</h4>
          <div className="xscroll"><table data-testid="lab-allocation"><thead><tr><th>Position</th>{draft.kind === 'fixed' && <th>Base wager (A$)</th>}<th /></tr></thead>
            <tbody>{draft.allocation.map((a, i) => (
              <tr key={i}>
                <td><select aria-label={`Position ${i + 1}`} value={a.positionId} onChange={(e) => setAlloc(i, { positionId: e.target.value })}>
                  {!positions.some((p) => p.id === a.positionId) && <option value={a.positionId}>{a.positionId} (not offered here)</option>}
                  {positions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></td>
                {draft.kind === 'fixed' && <td><input aria-label={`Wager ${i + 1}`} style={{ width: '6rem' }} value={amountText[i] ?? String(a.amountCents / 100)} onChange={(e) => { setAmountText({ ...amountText, [i]: e.target.value }); const c = parseDollarsToCents(e.target.value); if (c !== null) setAlloc(i, { amountCents: c }); }} /></td>}
                <td><button className="ghost" aria-label={`Remove position ${i + 1}`} onClick={() => setDraft((d) => ({ ...d, allocation: d.allocation.filter((_, k) => k !== i) }))}>×</button></td>
              </tr>))}</tbody></table></div>
          <button style={{ marginTop: '.4rem' }} data-testid="lab-add-position" onClick={() => setDraft((d) => ({ ...d, allocation: [...d.allocation, { positionId: positions.find((p) => !d.allocation.some((a) => a.positionId === p.id))?.id ?? 'big', amountCents: 100 }] }))}>Add position</button>
          </details>
        </div>

        <div className="card">
          <h2><span className="stepn">2</span> Set virtual funds and run</h2>
          <div className="grid fit-230">
            <label>Starting virtual funds (A$)<input aria-label="Lab bankroll" data-testid="lab-bankroll" inputMode="decimal" value={t.bankroll} onChange={(e) => setT({ ...t, bankroll: e.target.value })} /></label>
            <label>Bets per session<input aria-label="Lab rounds" data-testid="lab-rounds" inputMode="numeric" value={t.rounds} onChange={(e) => setT({ ...t, rounds: e.target.value })} /></label>
            <label>Number of sessions to simulate<select aria-label="Trials" data-testid="lab-trials" value={t.trials} onChange={(e) => setT({ ...t, trials: e.target.value })}>
              {[1000, 10000, 100000, 1000000].map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}</select></label>
          </div>
          <details className="adv" data-testid="lab-advanced"><summary>Advanced settings</summary>
            <div className="grid fit-230" style={{ marginTop: '.5rem' }}>
              <ProfileSelect value={pid} onChange={setPid} label="Game rules" testId="lab-profile" />
              <label>Stop if losses reach (A$, optional)<input aria-label="Loss limit" inputMode="decimal" value={t.loss} onChange={(e) => setT({ ...t, loss: e.target.value })} /></label>
              <label>Stop when ahead by (A$, optional)<input aria-label="Profit target" inputMode="decimal" value={t.target} onChange={(e) => setT({ ...t, target: e.target.value })} /></label>
              <label>Largest total bet per round (A$, optional)<input aria-label="Maximum stake" inputMode="decimal" value={t.maxStake} onChange={(e) => setT({ ...t, maxStake: e.target.value })} /></label>
              <label>Random seed (repeat an experiment exactly)<span className="row"><input aria-label="Seed" data-testid="lab-seed" value={t.seed} onChange={(e) => setT({ ...t, seed: e.target.value })} style={{ flex: 1 }} /><button onClick={() => setT({ ...t, seed: randomSeed() })} aria-label="Random seed">New seed</button></span></label>
            </div>
          </details>
          <ProfileWarning profile={profile} />
          {/* On phones this bar stays at the bottom of the settings card, so Run / Cancel and the progress remain reachable (and above the on-screen keyboard) while fields are edited. */}
          <div className="run-bar">
            <div className="row">
              <button className="primary" data-testid="lab-run" onClick={() => exec([draft])} disabled={running}>Run experiment</button>
              <button data-testid="lab-cancel" onClick={() => abort.current?.abort()} disabled={!running}>Cancel</button>
            </div>
            {running && <div style={{ marginTop: '.4rem' }}><progress value={progress} max={1} aria-label="Simulation progress" data-testid="lab-progress" /><p className="small muted" style={{ margin: 0 }}>{label} — {(progress * 100).toFixed(0)}%</p></div>}
          </div>
          {errors.length > 0 && <ul className="banner err" role="alert" data-testid="lab-errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          <details style={{ marginTop: '.7rem' }}>
            <summary>How the simulation works</summary>
            <ul className="small muted">
              <li>Each round draws three independent fair dice (216 equally likely ordered outcomes); no memory, no streaks, no adaptation to bankroll or bets.</li>
              <li>Trial <i>i</i> uses its own seeded xoshiro128** stream from (seed, i). Interactive play uses a different source: the Web Crypto CSPRNG.</li>
              <li>A session ends at the first of: rounds completed, loss limit (net ≤ −limit), profit target (net ≥ target), or <b>exhausted</b> = the bankroll cannot fund the strategy’s next required stake (stakes are never reduced to “whatever is left”).</li>
              <li>“Profitable session” = ending bankroll above the starting bankroll. “At least one winning round” = some round with positive net. They differ whenever one win does not cover accumulated losses.</li>
              <li>Doubling = bankroll reaches ≥ 2× the start at any point. Max drawdown = largest peak-to-trough fall of the bankroll. Losing streak = consecutive rounds with negative net.</li>
              <li>Probabilities carry Wilson 95% intervals; the mean carries a normal-approximation 95% interval. Wins are by net result per round, so multi-bet rounds can be net-positive while some positions lose.</li>
              <li>A progression’s “win” is a round with positive net; the stake multiplier is capped by max steps, the max-stake field and the profile’s per-position maximum.</li>
            </ul>
          </details>
        </div>
      </div>

      <details className="card adv-card" data-testid="compare-card">
        <summary><h2 style={{ display: 'inline' }}>Compare several scenarios</h2></summary>
        <p className="small muted">Runs every checked strategy with the <b>same</b> bankroll, rounds, limits, profile, trials and seed. Wager exposure differs by strategy, so the table also shows expected loss per A$100 wagered.</p>
        <div className="row">{all.map((s) => (
          <label key={s.id} className="inline"><input type="checkbox" aria-label={`Compare ${s.name}`} checked={checked.has(s.id)} onChange={() => setChecked((c) => { const n = new Set(c); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })} /> {s.name}</label>))}
        </div>
        <div className="row" style={{ marginTop: '.5rem' }}><button data-testid="lab-compare" disabled={running || checked.size < 2} onClick={() => exec(all.filter((s) => checked.has(s.id)))}>Compare {checked.size} checked strategies</button></div>
        {runs.length > 1 && <div style={{ marginTop: '.7rem' }} data-testid="compare-result">
          <ComparisonTable runs={runs} />
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,380px),1fr))', marginTop: '.6rem' }}>
            <LineChart title="Mean bankroll by strategy" series={runs.map((r, i) => ({ name: r.config.strategy.name, colour: SERIES_COLOURS[i % SERIES_COLOURS.length]!, points: r.path.rounds.map((x, k) => ({ x, y: r.path.meanBankrollCents[k]! })) }))} yFormat={dollars} xLabel="Round" />
            <BarChart title="Probability of finishing profitably by strategy" data={runs.map((r, i) => ({ label: `S${i + 1}`, value: r.pProfitableSession.p, colour: SERIES_COLOURS[i % SERIES_COLOURS.length] }))} yFormat={(v) => `${(v * 100).toFixed(0)}%`} desc={runs.map((r, i) => `S${i + 1} = ${r.config.strategy.name}`).join('; ')} />
          </div>
        </div>}
      </details>

      {result ? <div className="card"><h2><span className="stepn">4</span> Results — {result.config.strategy.name}</h2><ResultView s={result} /></div> : <div className="empty">Run an experiment to see results here.</div>}
    </div>
  );
}
