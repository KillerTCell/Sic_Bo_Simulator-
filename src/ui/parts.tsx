import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { DataSource, Dice } from '../engine/types';
import { diceTotal } from '../engine/core';
import { formatAUD } from '../engine/money';
import { persistenceState, requestPersistence, type PersistenceState } from '../storage/db';
import type { Session, SessionStats } from '../game/session';
import { LineChart } from './charts';

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

export function DieFace({ value, rolling }: { value: number | null; rolling?: boolean }) {
  return (
    <div className={`die${value === null ? ' empty' : ''}${rolling ? ' rolling' : ''}`} role="img" aria-label={value === null ? 'Die not yet rolled' : `Die showing ${value}`}>
      {value !== null && Array.from({ length: 9 }, (_, i) => (PIPS[value]!.includes(i) ? <i key={i} style={{ gridArea: `${Math.floor(i / 3) + 1} / ${(i % 3) + 1}` }} /> : null))}
    </div>
  );
}

export function DiceStage({ dice, rolling, status }: { dice: Dice | null; rolling: boolean; status: ReactNode }) {
  return (
    <div className="stage" aria-live="polite">
      <div className="tumbler" aria-label="Dice tumbler window"><div className="dice-row">{[0, 1, 2].map((i) => <DieFace key={i} value={dice ? dice[i]! : null} rolling={rolling} />)}</div></div>
      <div className="result-total"><small>Total</small><span data-testid="dice-total">{dice && !rolling ? diceTotal(dice) : '–'}</span></div>
      {status}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus(); };
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} style={wide ? { maxWidth: 960 } : undefined}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export const Stat = ({ label, value, tone, testId }: { label: string; value: ReactNode; tone?: 'pos' | 'neg'; testId?: string }) => (
  <div className="stat"><div className="l">{label}</div><div className={`v ${tone ?? ''}`} data-testid={testId}>{value}</div></div>
);

export const money = (c: number, sign = false) => formatAUD(c, { sign });
export const plClass = (c: number) => (c > 0 ? 'pos' : c < 0 ? 'neg' : '');
export const pct = (p: number, d = 2) => `${(p * 100).toFixed(d)}%`;

export function SourcePill({ mode }: { mode: DataSource }) {
  const m = { simulated: ['sim', 'Simulated'], historical: ['hist', 'Historical (user-supplied)'], manual: ['man', 'Manual entry'], live: ['ok', 'Live'] }[mode];
  return <span className={`pill ${m[0]}`}>{m[1]}</span>;
}

export function datalabelClass(mode: DataSource) { return mode === 'simulated' ? 'sim' : mode === 'historical' ? 'hist' : 'man'; }

export function duration(ms: number): string {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m ${s % 60}s` : m ? `${m}m ${s % 60}s` : `${s}s`;
}

export function BalanceChart({ session }: { session: Session }) {
  const pts = [{ x: 0, y: session.startingCents }, ...session.rounds.map((r) => ({ x: r.roundNo, y: r.balanceAfterCents }))];
  return <LineChart title="Virtual balance by round" series={[{ name: 'Balance', colour: '#cfa84c', points: pts }]} yFormat={(v) => `A$${(v / 100).toFixed(0)}`} xLabel="Round" yMin={0} />;
}

export function SessionReport({ session, stats, profileRtp }: { session: Session; stats: SessionStats; profileRtp?: number }) {
  const rtp = stats.turnoverCents ? stats.returnsCents / stats.turnoverCents : null;
  return (
    <div data-testid="session-report">
      <p className={`datalabel ${datalabelClass(session.mode)}`}>{session.dataLabel}</p>
      {session.retrospective && <p className="banner">Results in this session were supplied from existing records. The statistics below describe a replay and are <b>not</b> prospective betting performance.</p>}
      <div className="stats">
        <Stat label="Rounds" value={stats.rounds} />
        <Stat label="Total wagered (virtual)" value={money(stats.turnoverCents)} />
        <Stat label="Total returns (virtual)" value={money(stats.returnsCents)} />
        <Stat label="Net profit / loss" value={money(stats.netCents, true)} tone={stats.netCents > 0 ? 'pos' : stats.netCents < 0 ? 'neg' : undefined} />
        <Stat label="Starting → final" value={`${money(session.startingCents)} → ${money(session.balanceCents)}`} />
        <Stat label="Highest / lowest" value={`${money(stats.highestCents)} / ${money(stats.lowestCents)}`} />
        <Stat label="Max drawdown" value={`${money(stats.maxDrawdownCents)} (${pct(stats.maxDrawdownPct, 1)})`} />
        <Stat label="Duration" value={duration(stats.durationMs)} />
        <Stat label="Winning rounds" value={`${stats.winningRounds} / ${stats.rounds - stats.voidRounds}`} />
        <Stat label="Realised return" value={rtp === null ? '–' : pct(rtp)} />
      </div>
      {rtp !== null && profileRtp !== undefined && (
        <p className="small muted" style={{ marginTop: '.5rem' }}>Realised return {pct(rtp)} of turnover over {stats.rounds} rounds is one small sample; it will differ from the long-run average and says nothing about the next round.</p>
      )}
      {session.rounds.length > 0 && <BalanceChart session={session} />}
    </div>
  );
}

/** Says plainly where data lives: this browser's IndexedDB, not a server. Never promises permanence. */
export function StorageNotice() {
  const [state, setState] = useState<PersistenceState | null>(null);
  useEffect(() => { void persistenceState().then(setState); }, []);
  return (
    <div className="banner info small" data-testid="storage-notice" role="note">
      <b>Where your data is kept.</b> Sessions, strategies, backtests and imported data are stored <b>only in this browser on this device</b> (IndexedDB), never on a server.
      {state === 'persistent' && <> <span data-testid="persist-state">The browser has agreed to keep this data.</span></>}
      {state === 'best-effort' && <> <span data-testid="persist-state">The browser may remove it if the device runs low on space.</span></>}
      {state === 'unsupported' && <> <span data-testid="persist-state">This browser cannot promise to keep the data.</span></>}
      <details className="notice-more"><summary>More about storage</summary>
        <p>Nothing is sent to a server, so each person, browser and device has its own separate virtual wallet and history, and nothing is shared or backed up. Clearing site data, using a private window or a browser storage clean-up can delete it permanently — use <b>Export</b> to keep a copy.</p>
      </details>
      {state === 'best-effort' && <button data-testid="persist-request" onClick={() => void requestPersistence().then(setState)}>Ask the browser to keep it</button>}
    </div>
  );
}
