import { useMemo, useState } from 'react';
import { diceTotal } from '../engine/core';
import { sessionsToCsv, sessionsToJson } from '../game/export';
import { sessionStats, type Session } from '../game/session';
import { ALL_PROFILES } from '../rules';
import { summaryToCsv } from '../sim/summary';
import { downloadText } from '../storage/db';
import { ComparisonTable } from './LabPage';
import { Modal, SessionReport, SourcePill, StorageNotice, money, pct, plClass } from './parts';
import { useApp } from './store';

function SessionsTab() {
  const { history, deleteSession } = useApp();
  const [source, setSource] = useState('all');
  const [profile, setProfile] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Session | null>(null);
  const rows = useMemo(() => history.filter((s) =>
    (source === 'all' || s.mode === source) && (profile === 'all' || s.profileId === profile) &&
    (!q.trim() || `${s.id} ${s.strategy ?? ''} ${s.profileName} ${s.datasetName ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))), [history, source, profile, q]);
  return (
    <div className="card">
      <div className="row">
        <label>Search<input aria-label="Search sessions" data-testid="history-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ID, strategy, profile…" /></label>
        <label>Result source<select aria-label="Filter by source" data-testid="history-source" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="all">All sources (kept separate in the table)</option><option value="simulated">Simulated</option><option value="historical">Historical (user-supplied)</option><option value="manual">Manual entry</option><option value="live">Verified live</option></select></label>
        <label>Rules profile<select aria-label="Filter by profile" value={profile} onChange={(e) => setProfile(e.target.value)}>
          <option value="all">All profiles</option>{ALL_PROFILES.filter((p) => p.status === 'selectable').map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}</select></label>
        <span style={{ marginLeft: 'auto' }} className="row">
          <button data-testid="export-csv" disabled={!rows.length} onClick={() => downloadText('sicbo-sessions.csv', sessionsToCsv(rows), 'text/csv')}>Export CSV</button>
          <button data-testid="export-json" disabled={!rows.length} onClick={() => downloadText('sicbo-sessions.json', sessionsToJson(rows), 'application/json')}>Export JSON</button>
        </span>
      </div>
      {rows.length === 0 ? <div className="empty" style={{ marginTop: '.8rem' }} data-testid="no-sessions">{history.length ? 'No sessions match these filters.' : 'No completed sessions yet. Finish a session on the Play page and it appears here.'}</div> : (
        <div className="scroll tall" style={{ marginTop: '.8rem' }}><table data-testid="sessions-table">
          <thead><tr><th>Started</th><th>Session</th><th>Source</th><th>Rules profile</th><th>Strategy</th><th className="r">Rounds</th><th className="r">Turnover</th><th className="r">Net</th><th className="r">Final</th><th /></tr></thead>
          <tbody>{rows.map((s) => { const st = sessionStats(s); return (
            <tr key={s.id}><td>{new Date(s.startedAt).toLocaleString('en-AU')}</td><td className="mono">{s.id}</td><td><SourcePill mode={s.mode} /></td><td>{s.profileName}<br /><span className="muted small">{s.profileVersion}</span></td><td>{s.strategy}</td>
              <td className="r num">{st.rounds}</td><td className="r num">{money(st.turnoverCents)}</td><td className={`r num ${plClass(st.netCents)}`}>{money(st.netCents, true)}</td><td className="r num">{money(s.balanceCents)}</td>
              <td className="row"><button onClick={() => setOpen(s)} aria-label={`View session ${s.id}`}>View</button><button className="danger" aria-label={`Delete session ${s.id}`} onClick={() => { if (confirm('Delete this saved session permanently?')) deleteSession(s.id); }}>Delete</button></td></tr>
          ); })}</tbody></table></div>
      )}
      {open && (
        <Modal title={`Session ${open.id}`} wide onClose={() => setOpen(null)}>
          <p className="small muted">{open.profileName} · {open.profileVersion} · seed {open.seed ?? 'n/a'} · {open.datasetName ? `dataset ${open.datasetName} · ` : ''}started {new Date(open.startedAt).toLocaleString('en-AU')}{open.endedAt ? `, ended ${new Date(open.endedAt).toLocaleString('en-AU')} (${open.endReason})` : ''}</p>
          <SessionReport session={open} stats={sessionStats(open)} profileRtp={0} />
          <h3 style={{ marginTop: '.8rem' }}>Every wager, result and settlement</h3>
          <div className="scroll"><table><thead><tr><th>#</th><th>Dice</th><th>Wagers</th><th className="r">Stake</th><th className="r">Return</th><th className="r">Net</th><th className="r">Balance</th></tr></thead>
            <tbody>{open.rounds.map((r) => <tr key={r.roundNo}><td>{r.roundNo}</td><td>{r.dice ? `${r.dice.join('-')} (${diceTotal(r.dice)})` : 'void'}</td><td className="small">{r.bets.map((b) => `${b.positionId} ${money(b.amountCents)}`).join(', ')}</td><td className="r num">{money(r.settlement.totalStakeCents)}</td><td className="r num">{money(r.settlement.grossReturnCents)}</td><td className={`r num ${plClass(r.settlement.netCents)}`}>{money(r.settlement.netCents, true)}</td><td className="r num">{money(r.balanceAfterCents)}</td></tr>)}</tbody></table></div>
          <div className="row" style={{ marginTop: '.8rem' }}><button onClick={() => downloadText(`${open.id}.csv`, sessionsToCsv([open]), 'text/csv')}>Export this session (CSV)</button><button onClick={() => downloadText(`${open.id}.json`, sessionsToJson([open]), 'application/json')}>Export (JSON)</button><button onClick={() => setOpen(null)}>Close</button></div>
        </Modal>
      )}
    </div>
  );
}

function BacktestsTab() {
  const { backtests, deleteBacktest } = useApp();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chosen = backtests.filter((b) => sel.has(b.id));
  const mismatched = chosen.length > 1 && chosen.some((b) => b.summary.config.startingCents !== chosen[0]!.summary.config.startingCents || b.summary.config.rounds !== chosen[0]!.summary.config.rounds || b.summary.config.profileId !== chosen[0]!.summary.config.profileId);
  return (
    <div className="card">
      <p className="muted small">Saved Monte Carlo backtests from the Strategy Lab. They are statistical simulations (SIMULATED RESULTS), never live or historical casino outcomes.</p>
      {backtests.length === 0 ? <div className="empty" data-testid="no-backtests">No backtests saved yet. Run one in the Strategy Lab.</div> : (
        <div className="scroll tall"><table data-testid="backtests-table">
          <thead><tr><th /><th>Run</th><th>Strategy</th><th>Profile</th><th className="r">Trials × rounds</th><th>Seed</th><th className="r">Mean end</th><th className="r">P(profit)</th><th className="r">P(exhausted)</th><th /></tr></thead>
          <tbody>{backtests.map((b) => { const s = b.summary; return (
            <tr key={b.id}><td><input type="checkbox" aria-label={`Select backtest ${s.config.strategy.name}`} checked={sel.has(b.id)} onChange={() => toggle(b.id)} /></td><td>{new Date(b.createdAt).toLocaleString('en-AU')}</td><td>{s.config.strategy.name}</td><td>{s.profileName}</td>
              <td className="r num">{s.trials.toLocaleString()} × {s.config.rounds}</td><td className="mono">{s.config.seed}</td><td className="r num">{money(Math.round(s.meanEndingCents))}</td><td className="r num">{pct(s.pProfitableSession.p, 1)}</td><td className="r num">{pct(s.pExhausted.p, 1)}</td>
              <td className="row"><button onClick={() => downloadText(`backtest-${b.id}.csv`, summaryToCsv(s), 'text/csv')}>CSV</button><button onClick={() => downloadText(`backtest-${b.id}.json`, JSON.stringify(s, null, 2), 'application/json')}>JSON</button><button className="danger" aria-label={`Delete backtest ${s.config.strategy.name}`} onClick={() => { deleteBacktest(b.id); setSel((x) => { const n = new Set(x); n.delete(b.id); return n; }); }}>Delete</button></td></tr>
          ); })}</tbody></table></div>
      )}
      {chosen.length > 1 && (
        <div style={{ marginTop: '.8rem' }}>
          <h3>Comparison of {chosen.length} selected backtests</h3>
          {mismatched && <p className="banner small">These runs use different bankrolls, round counts or rules profiles, so they are not like-for-like. Compare strategies on equal terms from the Strategy Lab’s Compare button.</p>}
          <ComparisonTable runs={chosen.map((c) => c.summary)} />
        </div>
      )}
    </div>
  );
}

export function HistoryPage() {
  const [tab, setTab] = useState<'sessions' | 'backtests'>('sessions');
  return (
    <div>
      <h1>History</h1>
      <StorageNotice />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'sessions'} onClick={() => setTab('sessions')} data-testid="tab-sessions">Play sessions</button>
        <button role="tab" aria-selected={tab === 'backtests'} onClick={() => setTab('backtests')} data-testid="tab-backtests">Strategy backtests</button>
      </div>
      {tab === 'sessions' ? <SessionsTab /> : <BacktestsTab />}
    </div>
  );
}
