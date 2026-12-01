import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPositions, diceTotal, isTriple, mergeBets, validateBets } from '../engine/core';
import { formatAUD, parseDollarsToCents } from '../engine/money';
import { positionStats } from '../engine/probability';
import type { Bet, Dice, PlayableProfile } from '../engine/types';
import { applyRound, isBudgetExhausted, sessionStats, type RoundMeta, type Session } from '../game/session';
import { validateManualEntry } from '../providers/manual';
import { LIVE_UNAVAILABLE_MESSAGE } from '../providers/live';
import { CryptoRng } from '../rng';
import { getPlayable, getProfile, isPlayable } from '../rules';
import { Board, BoardHint } from './Board';
import { DieSvg } from './dice';
import { DiceStage, Modal, SessionReport, datalabelClass, duration, money, pct, plClass } from './parts';
import { Badge, CasinoVariantSelect, LimitsLine, PayTable, ProfileFacts, ProfileWarning } from './profile';
import { SessionOptions } from './SessionOptions';
import { useApp } from './store';

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function SessionTimer({ session }: { session: Session }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  return <>{duration(Date.now() - Date.parse(session.startedAt))}</>;
}

const MODE_LABELS = { simulated: 'Simulated Results', historical: 'Historical Replay', manual: 'Manual Results', live: 'Verified Live Results' } as const;

function Setup() {
  const app = useApp();
  const { settings, setSettings, datasets } = app;
  const [balanceText, setBalanceText] = useState((settings.startingCents / 100).toString());
  const [error, setError] = useState('');
  const profile = getProfile(settings.profileId);
  const playable = isPlayable(profile) ? profile : null;
  const cents = parseDollarsToCents(balanceText);

  const start = () => {
    setError('');
    try {
      if (!playable) throw new Error('Choose an available game variant.');
      if (cents === null || cents < playable.limits.minBetCents) throw new Error(`Enter a starting virtual balance of at least ${formatAUD(playable.limits.minBetCents)}.`);
      const cap = settings.maxRoundTotalCents;
      if (cap !== null && cap < playable.limits.minBetCents) throw new Error('Maximum total wager per round must be at least the minimum wager, or blank for none.');
      app.begin();
    } catch (e) { setError((e as Error).message); }
  };
  // commit typed values to settings so begin() (which reads settings) sees them
  useEffect(() => { if (cents !== null && cents !== settings.startingCents) setSettings({ startingCents: cents }); }, [cents, settings.startingCents, setSettings]);

  return (
    <div className="setup card" data-testid="setup">
      <h1>Start a virtual session</h1>
      <p className="muted"><b>All money here is virtual and has no monetary value.</b> There are no deposits, withdrawals, payments or casino accounts. Starting a new session is always an explicit action and previous sessions stay in History.</p>
      <div className="grid fit-230">
        <CasinoVariantSelect profileId={settings.profileId} onChange={(id) => setSettings({ profileId: id })} />
        <label>Result source
          <select aria-label="Result source" data-testid="mode-select" value={settings.mode} onChange={(e) => setSettings({ mode: e.target.value as typeof settings.mode })}>
            <option value="simulated">{MODE_LABELS.simulated} — random dice</option>
            <option value="historical">{MODE_LABELS.historical} — your imported data</option>
            <option value="manual">{MODE_LABELS.manual} — dice you enter</option>
            <option value="live" disabled>{MODE_LABELS.live} — unavailable</option>
          </select>
        </label>
        <label>Starting virtual balance (A$, virtual)
          <input aria-label="Starting virtual balance" inputMode="decimal" value={balanceText} onChange={(e) => setBalanceText(e.target.value)} />
        </label>
        <label>Strategy label (for your records)
          <input aria-label="Strategy label" value={settings.strategyLabel} maxLength={80} onChange={(e) => setSettings({ strategyLabel: e.target.value })} />
        </label>
        {settings.mode === 'historical' && (
          <label>Imported dataset
            <select aria-label="Imported dataset" value={settings.datasetId} onChange={(e) => setSettings({ datasetId: e.target.value })}>
              <option value="">— choose —</option>
              {datasets.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.records.length} rounds)</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="row" style={{ marginTop: '.5rem' }}>
        {[5000, 10000, 20000, 50000].map((c) => <button key={c} className="ghost" onClick={() => setBalanceText(String(c / 100))}>A${c / 100}</button>)}
      </div>

      <details style={{ marginTop: '.6rem' }}>
        <summary>Session options (timing, display, limits)</summary>
        <div style={{ marginTop: '.5rem' }}><SessionOptions shooterEnabled={!!playable?.timing.shooter.enabled} minBetCents={playable?.limits.minBetCents ?? 100} /></div>
      </details>

      {playable && <ProfileWarning profile={playable} />}
      <ProfileFacts profile={profile} />
      {settings.mode === 'live' && <p className="banner err">{LIVE_UNAVAILABLE_MESSAGE}</p>}
      <details data-testid="live-status"><summary>Why is “Verified Live Results” unavailable?</summary>
        <p className="small">{LIVE_UNAVAILABLE_MESSAGE} Searches of venue, regulator and manufacturer sources found no official API, WebSocket/SSE feed, licensed provider or dataset for The Star Gold Coast or Brisbane (E080, E084). Third-party “live Sic Bo” trackers show unrelated online live-dealer games (E083). See API_INTEGRATION_STATUS.md. The app never falls back silently to simulated data: the active source is always shown.</p>
      </details>
      {settings.mode === 'historical' && datasets.length === 0 && <p className="banner info">No dataset imported yet. Import a CSV/JSON on the <a href="#/data">Data</a> page first.</p>}
      {settings.mode === 'historical' && <p className="small muted">Historical Replay uses records you supplied, labelled <b>user-supplied (unverified provenance)</b>. Each outcome is revealed only after you confirm your bets, in file order. Because the data already exists it is retrospective and never presented as prospective performance.</p>}
      {settings.mode === 'manual' && <p className="small muted">You enter the three dice after confirming bets. Results are labelled as manually entered and retrospective.</p>}
      {error && <p className="banner err" role="alert">{error}</p>}
      <div className="row"><button className="primary" data-testid="start-session" onClick={start} disabled={settings.mode === 'live' || !playable}>Start session</button></div>
    </div>
  );
}

export function PlayPage() {
  const app = useApp();
  const { session, chips, phase, settings, datasets } = app;
  // The report lives here (not in Table) because Table unmounts the moment the session ends.
  const [report, setReport] = useState<Session | null>(null);
  if (!app.ready) return <div className="empty">Loading…</div>;
  return (
    <>
      {session ? <Table key={session.id} session={session} chips={chips} phase={phase} chipCents={settings.chipCents} datasets={datasets} onReport={setReport} /> : <Setup />}
      {report && (
        <Modal title="Final session report" wide onClose={() => setReport(null)}>
          {report.endReason === 'budget-exhausted' && <p className="banner">The virtual budget is exhausted (below the minimum wager). Sessions never extend credit or top themselves up; start a new session explicitly to continue.</p>}
          {report.endReason === 'dataset-exhausted' && <p className="banner info">All records in the imported dataset have been replayed.</p>}
          <SessionReport session={report} stats={sessionStats(report)} profileRtp={0} />
          <div className="row" style={{ marginTop: '.8rem' }}><button className="primary" data-testid="report-close" onClick={() => setReport(null)}>Close report</button><a className="btn" href="#/history">Open History</a></div>
        </Modal>
      )}
    </>
  );
}

type Local = 'open' | 'shooter' | 'rolling' | 'manual';

function Table({ session, chips, phase, chipCents, datasets, onReport }: { session: Session; chips: Bet[]; phase: 'betting' | 'settled'; chipCents: number; datasets: ReturnType<typeof useApp>['datasets']; onReport: (s: Session) => void }) {
  const app = useApp();
  const { settings } = app;
  const base = getPlayable(session.profileId);
  // The optional round cap is applied on top of the profile's limits (still a configurable default, never a published value).
  const profile: PlayableProfile = useMemo(() => ({ ...base, limits: { ...base.limits, maxRoundTotalCents: settings.maxRoundTotalCents } }), [base, settings.maxRoundTotalCents]);
  const labels = useMemo(() => new Map(buildPositions(profile).map((p) => [p.id, p.label])), [profile]);
  const stats = useMemo(() => new Map(positionStats(profile).map((s) => [s.position.id, s])), [profile]);
  const rng = useRef(new CryptoRng());
  const busy = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const shooter = profile.timing.shooter;

  const last = session.rounds[session.rounds.length - 1] ?? null;
  const [shown, setShown] = useState<Dice | null>(last?.dice ?? null);
  const [local, setLocal] = useState<Local>('open');
  const [shooterLeft, setShooterLeft] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [confirmRepeat, setConfirmRepeat] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const pendingBets = useRef<Bet[]>([]);

  const dataset = session.mode === 'historical' ? datasets.find((d) => d.name === session.datasetName) : undefined;
  const datasetExhausted = session.mode === 'historical' && (!dataset || session.rounds.length >= dataset.records.length);

  const settled = phase === 'settled' && !!last;
  const slip = useMemo(() => mergeBets(settled ? [] : chips), [chips, settled]);
  const pending = slip.reduce((t, b) => t + b.amountCents, 0);
  const available = session.balanceCents - pending;
  const winners = useMemo(() => new Set(settled && last ? last.settlement.winningPositionIds : []), [settled, last]);
  // Terminals clear losing wagers after the result (Sch 16 s7, E014); the option keeps them visible.
  const stakes = useMemo(() => {
    if (settled && last) return new Map(last.bets.filter((b) => settings.keepLosingChips || winners.has(b.positionId)).map((b) => [b.positionId, b.amountCents]));
    return new Map(slip.map((b) => [b.positionId, b.amountCents]));
  }, [settled, last, slip, winners, settings.keepLosingChips]);
  const st = sessionStats(session, pending);
  const slipEdge = useMemo(() => {
    const t = slip.reduce((s, b) => s + b.amountCents, 0);
    if (!t) return null;
    const loss = slip.reduce((s, b) => s - b.amountCents * (stats.get(b.positionId)?.evPerUnit ?? 0), 0);
    return { loss, pct: loss / t };
  }, [slip, stats]);

  const bettingOpen = local === 'open';

  const tryAdd = (id: string, cents = chipCents) => {
    if (!bettingOpen) return;
    const cur = settled ? 0 : slip.find((b) => b.positionId === id)?.amountCents ?? 0;
    if (cents > (settled ? session.balanceCents : available)) { setNotice(`Not enough virtual balance for a ${formatAUD(cents)} chip.`); return; }
    if (cur + cents > profile.limits.maxBetCents) { setNotice(`Maximum wager per position is ${formatAUD(profile.limits.maxBetCents)}.`); return; }
    const cap = profile.limits.maxRoundTotalCents;
    if (cap !== null && (settled ? 0 : pending) + cents > cap) { setNotice(`Maximum total wager per round is ${formatAUD(cap)}.`); return; }
    setNotice(''); app.addChip(id, cents);
  };
  const tryRemove = (id: string) => { if (bettingOpen && !settled) app.removeChip(id); };

  const finishAndReport = (reason: Parameters<typeof app.finish>[0]) => { const ended = app.finish(reason); if (ended) onReport(ended); };

  const settle = (bets: Bet[], dice: Dice | null, meta: RoundMeta) => {
    const next = applyRound(session, profile, bets, dice, meta);
    setShown(dice); app.commitSession(next);
    setLocal('open'); busy.current = false;
    if (isBudgetExhausted(next, profile)) {
      const ended = app.finish('budget-exhausted', next);
      if (ended) onReport(ended);
    }
  };

  /** Result is produced only AFTER the wagers are locked (OLGR RNG standard 4.11): nothing is drawn or read earlier. */
  const roll = async (bets: Bet[]) => {
    try {
      let dice: Dice; let meta: RoundMeta = {};
      if (session.mode === 'historical') {
        const rec = dataset?.records[session.rounds.length];
        if (!rec) { setNotice('Dataset exhausted — no further recorded rounds to replay.'); setLocal('open'); busy.current = false; return; }
        dice = rec.dice; meta = { roundId: rec.roundId, resultTimestamp: rec.timestamp, casino: rec.casino, gameProfile: rec.gameProfile, table: rec.table };
      } else {
        dice = rng.current.dice();
      }
      setShown(null); setLocal('rolling');
      await sleep(reducedMotion() ? 0 : 850);
      settle(bets, dice, meta);
    } catch (e) { setNotice((e as Error).message); setLocal('open'); busy.current = false; }
  };

  const confirm = async () => {
    if (busy.current || !bettingOpen) return;
    const bets = mergeBets(chips);
    if (!bets.length) { setNotice('Place at least one chip before confirming.'); return; }
    const v = validateBets(profile, bets, session.balanceCents);
    if (!v.ok) { setNotice(v.error!); return; }
    busy.current = true; setNotice(''); pendingBets.current = bets;
    // Bets are locked: bring the dice into view (only scrolls if they are off-screen, e.g. below a long board on a phone).
    if (session.mode !== 'manual') stageRef.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    if (session.mode === 'manual') { setLocal('manual'); return; }
    if (shooter.enabled && !settings.autoShoot && session.mode === 'simulated') { setShooterLeft(shooter.windowSeconds ?? 10); setLocal('shooter'); return; }
    await roll(bets);
  };
  const confirmRef = useRef(confirm); confirmRef.current = confirm;

  // Shooter step: press Shoot, or the dice are activated automatically when the window ends (Sch 8(a) s7).
  const shootNow = useCallback(() => { if (local !== 'shooter') return; setLocal('rolling'); void roll(pendingBets.current); }, [local]); // eslint-disable-line react-hooks/exhaustive-deps
  const shootRef = useRef(shootNow); shootRef.current = shootNow;
  useEffect(() => {
    if (local !== 'shooter') return;
    const t = setInterval(() => setShooterLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [local]);
  useEffect(() => { if (local === 'shooter' && shooterLeft <= 0) shootRef.current(); }, [local, shooterLeft]);

  // Optional betting countdown (off by default). At zero the wagering period closes; with chips down the round plays.
  const deadline = useRef<number | null>(null);
  const chipsRef = useRef(app.chips); chipsRef.current = app.chips;   // the timer must see the CURRENT slip, not the one at effect start
  useEffect(() => {
    if (!settings.countdownEnabled || local !== 'open' || datasetExhausted) { deadline.current = null; setRemaining(null); return; }
    const secs = settings.countdownSeconds;
    if (deadline.current === null) deadline.current = Date.now() + secs * 1000;
    const tick = () => {
      const left = (deadline.current ?? Date.now()) - Date.now();
      setRemaining(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0) {
        deadline.current = null;
        if (mergeBets(chipsRef.current).length > 0 && !busy.current) void confirmRef.current();
        else { setNotice('No bets placed — a new betting period has started.'); deadline.current = Date.now() + secs * 1000; }
      }
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [settings.countdownEnabled, settings.countdownSeconds, local, datasetExhausted, session.rounds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const repeatPrevious = () => {
    if (!last) return;
    const total = last.bets.reduce((t, b) => t + b.amountCents, 0);
    if (total > session.balanceCents) { setNotice('Previous bets exceed your available virtual balance.'); setConfirmRepeat(false); return; }
    app.setChips(last.bets.map((b) => ({ ...b })));
    setConfirmRepeat(false); setNotice('');
  };

  const doubleBet = () => {
    if (!slip.length) { setNotice('Place at least one chip before using Double Bet.'); return; }
    const doubled = slip.map((b) => ({ ...b, amountCents: b.amountCents * 2 }));
    const total = doubled.reduce((t, b) => t + b.amountCents, 0);
    const v = validateBets(profile, doubled, session.balanceCents);
    if (!v.ok) { setNotice(`Double Bet not possible: ${v.error}`); return; }
    void total; app.setChips(doubled); setNotice('');
  };

  const rollLabelFor = session.mode === 'manual' ? 'Lock bets' : session.mode === 'historical' ? 'Reveal result' : shooter.enabled && !settings.autoShoot ? 'Confirm bets' : 'Roll';
  const message = !bettingOpen
    ? local === 'shooter' ? `NO MORE BETS — press SHOOT; dice roll automatically in ${Math.max(0, shooterLeft)} s` : local === 'manual' ? 'NO MORE BETS — enter the observed dice' : 'NO MORE BETS — dice rolling…'
    : settled && last ? (last.settlement.void ? `Round ${last.roundNo}: no spin — stakes returned` : `Round ${last.roundNo}: ${last.dice!.join('-')} · total ${diceTotal(last.dice!)} · won ${money(last.settlement.grossReturnCents)}`)
    : pending ? `Bets placed ${money(pending)} — press ${rollLabelFor}` : 'Place your bets';
  const statusPill = !bettingOpen
    ? <span className="betstate closed" data-testid="bet-state">Bets locked</span>
    : <span className="betstate open" data-testid="bet-state">Betting open</span>;
  const timeMeter = local === 'shooter' ? `SHOOT ${Math.max(0, shooterLeft)}` : settings.countdownEnabled && remaining !== null && bettingOpen ? `${remaining} s` : settings.countdownEnabled ? '—' : 'off';

  const rollLabel = session.mode === 'manual' ? 'Lock bets' : session.mode === 'historical' ? 'Reveal result' : shooter.enabled && !settings.autoShoot ? 'Confirm bets' : 'Roll';
  const roundTag = (d: Dice) => (isTriple(d) ? 'Triple' : diceTotal(d) >= 11 ? 'Big' : 'Small');
  const recent = [...session.rounds].reverse().slice(0, 12);

  return (
    <div className="table-view">
      <h1 className="sr-only">Sic Bo table — virtual money</h1>
      <div className="play">
        <div className="p-rail p-rail-t">
          <section className="hud p-hud" aria-label="Round information">
            <div className="hud-id">
              <span className={`datalabel ${datalabelClass(session.mode)}`} data-testid="data-label">{session.dataLabel}</span>
              <b className="hid-name" data-testid="profile-name">{profile.casino} · {profile.variant}</b> <Badge cls={profile.badge} />
              <span className="virtual-flag" data-testid="virtual-flag">VIRTUAL MONEY — no monetary value</span>
            </div>
            {session.retrospective && <p className="banner small">Retrospective mode: outcomes come from existing records. Results here are <b>not</b> prospective betting performance.</p>}
            <ProfileWarning profile={profile} />
            <div className="hud-figs" aria-label="Terminal meters">
              <div className="fig"><span className="l">Virtual balance</span><span className="v num" data-testid="balance">{money(session.balanceCents)}</span></div>
              <div className="fig"><span className="l">Current wager</span><span className="v num" data-testid="pending">{money(pending)}</span></div>
              <div className="fig"><span className="l">Last round returned</span><span className="v num" data-testid="win-meter">{last ? money(last.settlement.grossReturnCents) : '–'}</span></div>
              <div className="fig fig-status"><span className="l">Round status</span>{statusPill}</div>
            </div>
            <details className="sess" data-testid="session-details">
              <summary>Session details</summary>
              <dl className="kv sess-kv">
                <dt>Round</dt><dd className="num" data-testid="round-no">{session.rounds.length + 1}</dd>
                <dt>Time limit</dt><dd className="num" data-testid="time-limit">{timeMeter}</dd>
                <dt>Available to bet</dt><dd className="num" data-testid="available">{money(available)}</dd>
                <dt>Total wagered</dt><dd className="num" data-testid="turnover">{money(st.turnoverCents)}</dd>
                <dt>Previous round net</dt><dd className={`num ${st.lastRoundNetCents ? (st.lastRoundNetCents > 0 ? 'pos' : 'neg') : ''}`} data-testid="prev-pl">{st.lastRoundNetCents === null ? '–' : money(st.lastRoundNetCents, true)}</dd>
                <dt>Session</dt><dd className="num sess-id">{session.id}</dd>
                <dt>Starting balance</dt><dd className="num">{money(session.startingCents)}</dd>
                <dt>Net profit / loss</dt><dd className={`num ${plClass(st.netCents)}`} data-testid="net">{money(st.netCents, true)}</dd>
                <dt>Total returns</dt><dd className="num">{money(st.returnsCents)}</dd>
                <dt>Highest / lowest</dt><dd className="num">{money(st.highestCents)} / {money(st.lowestCents)}</dd>
                <dt>Max drawdown</dt><dd className="num">{money(st.maxDrawdownCents)}</dd>
                <dt>Rounds completed</dt><dd className="num">{st.rounds}</dd>
                <dt>Duration</dt><dd className="num"><SessionTimer session={session} /></dd>
                <dt>Strategy label</dt><dd>{session.strategy}</dd>
              </dl>
              <h4>Previous round</h4>
              {last ? (
                <dl className="kv sess-kv" data-testid="prev-round">
                  <dt>Amount bet</dt><dd className="num" data-testid="prev-bet">{money(last.settlement.totalStakeCents)}</dd>
                  <dt>Result</dt><dd data-testid="prev-result">{last.dice ? `${last.dice.join('-')} (total ${diceTotal(last.dice)})` : 'no spin'}</dd>
                  <dt>Amount won (returned)</dt><dd className="num" data-testid="prev-won">{money(last.settlement.grossReturnCents)}</dd>
                  <dt>Net</dt><dd className={`num ${plClass(last.settlement.netCents)}`}>{money(last.settlement.netCents, true)}</dd>
                </dl>
              ) : <p className="muted small">No round played yet.</p>}
            </details>
          </section>
          <div className="p-stage" ref={stageRef}>
            <DiceStage dice={shown} rolling={local === 'rolling'} />
          </div>
        </div>

        {settled && last && (
          <p className="small p-outcome" role="status" data-testid="round-outcome">
            {last.settlement.void ? 'No spin — stakes returned.' : `Round ${last.roundNo}: ${last.dice!.join('-')} (total ${diceTotal(last.dice!)}${isTriple(last.dice!) ? ', triple' : ''}). Returned ${money(last.settlement.grossReturnCents)} on ${money(last.settlement.totalStakeCents)} wagered · net ${money(last.settlement.netCents, true)}. ${winners.size ? `Winning positions: ${[...winners].map((w) => labels.get(w) ?? w).join(', ')}.` : 'No winning positions on your slip.'}`}
            {last.meta.roundId && <> <span className="muted">Source round {last.meta.roundId}.</span></>}
          </p>
        )}

        <div className="p-board">
          <Board profile={profile} stakes={stakes} winners={winners} settled={settled} disabled={!bettingOpen} onAdd={(id) => tryAdd(id)} onRemove={tryRemove} />
        </div>

        {/* The dock: on phones and portrait tablets it is pinned to the bottom of the screen so the chips and the primary actions stay
            reachable while the board scrolls; on larger screens it dissolves into the page grid (display: contents). */}
        <div className="p-rail p-rail-b">
          <div className="p-dock" role="group" aria-label="Chips and bet actions">
            <div className="msgboard p-msg" role="status" aria-live="polite" data-testid="message-board">{message}</div>
            <div className="p-chips controls">
              <div className="chips" role="group" aria-label="Chip denomination">
                {profile.limits.denominationsCents.map((c, i) => (
                  <button key={c} className="chip" data-tone={i % 6} aria-pressed={chipCents === c} aria-label={`Chip ${formatAUD(c)}`} data-testid={`chip-${c}`} onClick={() => app.setSettings({ chipCents: c })}><span>{c / 100}</span></button>
                ))}
              </div>
              <span className="small denom" data-testid="denomination">Denomination {formatAUD(chipCents)}</span>
            </div>
            <div className="p-actions controls">
              {local === 'shooter'
                ? <button className="primary roll" data-testid="shoot" onClick={shootNow}>Shoot</button>
                : <button className="primary roll" data-testid="confirm" onClick={confirm} disabled={!bettingOpen || slip.length === 0 || datasetExhausted}>{rollLabel}</button>}
              <button data-testid="undo" onClick={() => app.undoChip()} disabled={!bettingOpen || settled || chips.length === 0}>Undo</button>
              <button data-testid="clear" onClick={() => app.clearChips()} disabled={!bettingOpen || settled || chips.length === 0}>Clear</button>
            </div>
            <p className="small p-notice" role="status" aria-live="polite" data-testid="notice">{notice}{datasetExhausted && session.mode === 'historical' ? 'Dataset exhausted — end the session to see the report.' : ''}</p>
          </div>
          <div className="p-more controls">
            <button data-testid="repeat" onClick={() => setConfirmRepeat(true)} disabled={!bettingOpen || !last}>Repeat last bets</button>
            <button data-testid="double" onClick={doubleBet} disabled={!bettingOpen || settled || slip.length === 0}>Double bet</button>
            <button data-testid="game-rules" onClick={() => setShowRules(true)}>Game guide</button>
            <button className="danger" data-testid="end-session" onClick={() => setConfirmEnd(true)} disabled={local !== 'open'}>End session</button>
          </div>
        </div>

        <aside className="p-hist" aria-label="Results">
          <h3>Results</h3>
          {session.rounds.length === 0 ? <p className="muted small">No rounds yet. Place chips and roll.</p> : (
            <div data-testid="history-strip">
              <ol className="hlist">
                {recent.map((r) => (
                  <li key={r.roundNo} className={r.dice && isTriple(r.dice) ? 'trip' : ''}>
                    <span className="rn">#{r.roundNo}</span>
                    {r.dice ? <><span className="mini">{r.dice.map((v, i) => <DieSvg key={i} value={v} tone="red" />)}</span><b className="num tot">{diceTotal(r.dice)}</b><span className="tag">{roundTag(r.dice)}</span></> : <span className="tag">No spin</span>}
                  </li>
                ))}
              </ol>
              <details className="allrounds"><summary>All rounds</summary>
                <div className="scroll" style={{ maxHeight: 260 }}><table data-testid="results-table"><thead><tr><th>#</th><th>Dice</th><th className="r">Total</th><th>Type</th></tr></thead>
                  <tbody>{[...session.rounds].reverse().map((r) => (
                    <tr key={r.roundNo}><td>{r.roundNo}</td><td>{r.dice ? r.dice.join('-') : 'void'}</td><td className="r num">{r.dice ? diceTotal(r.dice) : '–'}</td><td>{r.dice ? roundTag(r.dice) : 'No spin'}</td></tr>
                  ))}</tbody></table></div>
              </details>
              <p className="small muted fine-print">Past results never change the next roll: every roll is independent.</p>
            </div>
          )}
        </aside>

        <details className="p-wagers" open={slip.length > 0}>
          <summary>Your wagers{slip.length ? ` (${slip.length})` : ''}</summary>
          {slip.length === 0 ? <p className="muted small">No chips placed. Pick a chip, then tap betting positions.</p> : (
            <div className="xscroll"><table data-testid="bet-summary"><tbody>
              {slip.map((b) => (
                <tr key={b.positionId}><td>{labels.get(b.positionId)}</td><td className="r num">{money(b.amountCents)}</td><td className="r muted small">{stats.get(b.positionId)!.maxOdds}:1</td>
                  <td className="r"><button className="ghost" aria-label={`Remove all wagers on ${labels.get(b.positionId)}`} onClick={() => app.setChips(chips.filter((c) => c.positionId !== b.positionId))} disabled={!bettingOpen}>×</button></td></tr>
              ))}
            </tbody></table></div>
          )}
          {slipEdge && <p className="small muted" style={{ marginTop: '.5rem' }}>Expected loss on this slip: <b>{formatAUD(Math.round(slipEdge.loss))}</b> ({pct(slipEdge.pct)} of the amount wagered). Every position has a house edge.</p>}
        </details>

        <div className="p-notes"><BoardHint profile={profile} /><LimitsLine profile={profile} /></div>

        {local === 'manual' && <div className="p-manual"><ManualForm profileName={profile.name} onSubmit={(dice, meta) => settle(mergeBets(chips), dice, meta)} onVoid={() => settle(mergeBets(chips), null, { note: 'No spin (declared void by user)' })} onCancel={() => { setLocal('open'); busy.current = false; }} /></div>}
      </div>

      {showRules && (
        <Modal title="Game rules" wide onClose={() => setShowRules(false)}>
          <ProfileFacts profile={profile} open={false} />
          <h3>Pay table (net odds; “N to 1” returns the stake plus N times the stake)</h3>
          <PayTable profile={profile} />
          <h3 style={{ marginTop: '.8rem' }}>How the game works here</h3>
          <ul className="small">
            <li>Place chips on one or more positions. Wagers can be changed until “no more bets”; then none can be placed, changed or withdrawn.</li>
            <li>Big, Small{profile.offered.oddEven ? ', Odd and Even' : ''} <b>lose on any triple</b>. Dice totals win whenever the sum matches, triples included (a triple 2, 3, 4 or 5 wins totals 6, 9, 12, 15). A triple also wins its matching double (paid once).</li>
            <li>A single number pays {profile.payouts.single['1']} / {profile.payouts.single['2']} / {profile.payouts.single['3']} to 1 on one / two / three dice. A two-dice combination pays {profile.payouts.pair} to 1.</li>
            <li>A “no spin” (cocked dice or tumbler fault) voids the round and returns the wagers.</li>
            {shooter.enabled && <li>Shooter-format game: after “no more bets” the shooter presses Shoot; if not pressed within {shooter.windowSeconds} s the dice roll automatically. Real terminals share one tumbler between several players; here you are the only virtual terminal.</li>}
            <li>{profile.bonus.jackpot}</li><li>{profile.bonus.multipliers}</li>
          </ul>
          <div className="row"><a className="btn" href="#/rules">Full evidence and sources</a><button className="primary" onClick={() => setShowRules(false)}>Close</button></div>
        </Modal>
      )}
      {confirmRepeat && last && (
        <Modal title="Repeat previous bets?" onClose={() => setConfirmRepeat(false)}>
          <p>This replaces any chips now on the board with the wagers from round {last.roundNo}. Nothing is placed until you press Confirm Bets.</p>
          <div className="xscroll"><table><tbody>{last.bets.map((b) => <tr key={b.positionId}><td>{labels.get(b.positionId)}</td><td className="r num">{money(b.amountCents)}</td></tr>)}<tr><th>Total</th><th className="r num">{money(last.bets.reduce((t, b) => t + b.amountCents, 0))}</th></tr></tbody></table></div>
          <div className="row" style={{ marginTop: '.8rem' }}><button className="primary" data-testid="repeat-confirm" onClick={repeatPrevious}>Yes, load these bets</button><button onClick={() => setConfirmRepeat(false)}>Cancel</button></div>
        </Modal>
      )}
      {confirmEnd && (
        <Modal title="End this session?" onClose={() => setConfirmEnd(false)}>
          <p>The session is saved to History and you will see its statistical report. Starting another session is a separate, explicit step.</p>
          <p className="small muted">Current virtual balance: {money(session.balanceCents)} · {session.rounds.length} rounds played.</p>
          <div className="row"><button className="danger" data-testid="end-confirm" onClick={() => { setConfirmEnd(false); finishAndReport('user'); }}>End session</button><button onClick={() => setConfirmEnd(false)}>Keep playing</button></div>
        </Modal>
      )}
    </div>
  );
}

function ManualForm({ onSubmit, onVoid, onCancel, profileName }: { onSubmit: (d: Dice, m: RoundMeta) => void; onVoid: () => void; onCancel: () => void; profileName: string }) {
  const app = useApp();
  const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [v, setV] = useState({ d1: '', d2: '', d3: '', observedAt: nowLocal(), casino: app.settings.manualCasino, gameProfile: app.settings.manualGame || profileName, notes: '' });
  const [errors, setErrors] = useState<string[]>([]);
  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => { formRef.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); }, []);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const submit = () => {
    const r = validateManualEntry({ ...v, observedAt: v.observedAt ? new Date(v.observedAt).toISOString() : '' });
    if (!r.ok) { setErrors(r.errors); return; }
    app.setSettings({ manualCasino: r.value.casino, manualGame: r.value.gameProfile });
    onSubmit(r.value.dice, { observedAt: r.value.observedAt, casino: r.value.casino, gameProfile: r.value.gameProfile, table: r.value.table, note: r.value.notes });
  };
  return (
    <div className="card" data-testid="manual-form" ref={formRef}>
      <h3>Enter the observed dice (bets are locked)</h3>
      <p className="small muted">Manually entered results are labelled as such and are retrospective. They are never treated as verified live data.</p>
      <div className="row">
        {(['d1', 'd2', 'd3'] as const).map((k, i) => (
          <label key={k}>Die {i + 1}<input aria-label={`Die ${i + 1}`} data-testid={`manual-${k}`} inputMode="numeric" maxLength={1} style={{ width: '4rem' }} value={v[k]} onChange={set(k)} /></label>
        ))}
        <label>Observed date/time<input aria-label="Observed date and time" type="datetime-local" value={v.observedAt} onChange={set('observedAt')} /></label>
        <label>Casino / venue<input aria-label="Casino" data-testid="manual-casino" value={v.casino} onChange={set('casino')} /></label>
        <label>Game profile<input aria-label="Game profile" value={v.gameProfile} onChange={set('gameProfile')} /></label>
      </div>
      <label>Round notes<textarea aria-label="Round notes" value={v.notes} onChange={set('notes')} /></label>
      {errors.length > 0 && <ul className="banner err" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="row"><button className="primary" data-testid="manual-submit" onClick={submit}>Settle with these dice</button><button onClick={onVoid} data-testid="manual-void">No spin (return stakes)</button><button onClick={onCancel}>Cancel and unlock bets</button></div>
    </div>
  );
}
