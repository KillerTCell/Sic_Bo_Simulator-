import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Bet, DataSource } from '../engine/types';
import { endSession, startSession, type EndReason, type Session } from '../game/session';
import { DEFAULT_PROFILE_ID, getPlayable, resolveProfileId } from '../rules';
import { db } from '../storage/db';
import type { HistoricalRecord } from '../providers/historical';
import type { ManualObservation } from '../providers/manual';
import type { SimSummary } from '../sim/summary';
import type { Strategy } from '../strategy/types';
import { randomSeed } from '../rng';

export interface Settings {
  profileId: string;
  mode: DataSource;
  startingCents: number;
  chipCents: number;
  strategyLabel: string;
  datasetId: string;
  manualCasino: string;
  manualGame: string;
  /** Optional betting countdown (duration unpublished; default off, no artificial urgency). */
  countdownEnabled: boolean;
  countdownSeconds: number;
  /** Skip the shooter step on shooter-format games (roll as soon as bets are confirmed). */
  autoShoot: boolean;
  /** Keep losing wagers visible after settlement (terminals clear them). */
  keepLosingChips: boolean;
  /** Optional cap on the TOTAL wager per round (real value unknown). */
  maxRoundTotalCents: number | null;
}

export interface Dataset {
  id: string;
  name: string;
  fileName: string;
  importedAt: string;
  provenance: 'user-supplied (unverified)';
  records: HistoricalRecord[];
  issueCount: number;
}

export interface BacktestRecord { id: string; createdAt: string; summary: SimSummary }

export const DEFAULT_SETTINGS: Settings = {
  profileId: DEFAULT_PROFILE_ID, mode: 'simulated', startingCents: 10_000, chipCents: 100, strategyLabel: 'Manual / discretionary',
  datasetId: '', manualCasino: '', manualGame: '',
  countdownEnabled: false, countdownSeconds: 30, autoShoot: false, keepLosingChips: false, maxRoundTotalCents: null,
};

interface Active { session: Session; chips: Bet[]; phase: 'betting' | 'settled' }

export interface AppApi {
  ready: boolean;
  storageError: string | null;
  settings: Settings;
  setSettings: (p: Partial<Settings>) => void;
  session: Session | null;
  chips: Bet[];
  phase: 'betting' | 'settled';
  setPhase: (p: 'betting' | 'settled') => void;
  begin: () => Session;
  addChip: (positionId: string, cents?: number) => void;
  removeChip: (positionId: string) => void;
  undoChip: () => void;
  clearChips: () => void;
  setChips: (b: Bet[]) => void;
  commitSession: (s: Session) => void;
  /** Ends the active session. Pass `latest` when the session was updated in the same tick (state not yet re-rendered). */
  finish: (reason: EndReason, latest?: Session) => Session | null;
  history: Session[];
  datasets: Dataset[];
  saveDataset: (d: Dataset) => Promise<void>;
  deleteDataset: (id: string) => Promise<void>;
  manual: ManualObservation[];
  saveManual: (m: ManualObservation) => Promise<void>;
  deleteManual: (id: string) => Promise<void>;
  strategies: Strategy[];
  saveStrategy: (s: Strategy) => Promise<void>;
  deleteStrategy: (id: string) => Promise<void>;
  backtests: BacktestRecord[];
  saveBacktest: (b: SimSummary) => Promise<void>;
  deleteBacktest: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
}

const Ctx = createContext<AppApi | null>(null);
export const useApp = (): AppApi => { const v = useContext(Ctx); if (!v) throw new Error('AppProvider missing'); return v; };

const byDate = <T extends { startedAt?: string; importedAt?: string; recordedAt?: string; createdAt?: string }>(a: T, b: T) =>
  (b.startedAt ?? b.importedAt ?? b.recordedAt ?? b.createdAt ?? '').localeCompare(a.startedAt ?? a.importedAt ?? a.recordedAt ?? a.createdAt ?? '');

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [active, setActive] = useState<Active | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [manual, setManual] = useState<ManualObservation[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [backtests, setBacktests] = useState<BacktestRecord[]>([]);
  const loaded = useRef(false);

  const fail = useCallback((e: unknown) => setStorageError(`Local storage problem: ${(e as Error)?.message ?? e}. Data may not persist across refreshes.`), []);

  useEffect(() => {
    (async () => {
      try {
        const [s, a, h, d, m, st, b] = await Promise.all([
          db.kvGet<Settings>('settings'), db.kvGet<Active>('active'), db.getAll<Session>('sessions'), db.getAll<Dataset>('datasets'),
          db.getAll<ManualObservation>('manual'), db.getAll<Strategy>('strategies'), db.getAll<BacktestRecord>('backtests'),
        ]);
        if (s) setSettingsState({ ...DEFAULT_SETTINGS, ...s, profileId: resolveProfileId(s.profileId) });
        if (a && !a.session.endedAt && resolveProfileId(a.session.profileId) === a.session.profileId) setActive({ ...a, phase: a.phase === 'settled' ? 'settled' : 'betting' });
        setHistory(h.sort(byDate)); setDatasets(d.sort(byDate)); setManual(m.sort(byDate)); setStrategies(st); setBacktests(b.sort(byDate));
      } catch (e) { fail(e); }
      loaded.current = true;
      setReady(true);
    })();
  }, [fail]);

  useEffect(() => { if (loaded.current) db.kvSet('settings', settings).catch(fail); }, [settings, fail]);
  useEffect(() => {
    if (!loaded.current) return;
    (active ? db.kvSet('active', active) : db.kvDel('active')).catch(fail);
  }, [active, fail]);

  const setSettings = useCallback((p: Partial<Settings>) => setSettingsState((s) => ({ ...s, ...p })), []);

  const begin = useCallback((): Session => {
    const profile = getPlayable(settings.profileId);
    const ds = datasets.find((d) => d.id === settings.datasetId);
    if (settings.mode === 'live') throw new Error('Verified live results are unavailable.');
    if (settings.mode === 'historical' && !ds) throw new Error('Choose an imported dataset first.');
    const s = startSession({
      profile, mode: settings.mode, startingCents: settings.startingCents, strategy: settings.strategyLabel.trim() || 'Manual / discretionary',
      datasetName: settings.mode === 'historical' ? ds!.name : undefined, seed: settings.mode === 'simulated' ? randomSeed() : undefined,
    });
    setActive({ session: s, chips: [], phase: 'betting' });
    return s;
  }, [settings, datasets]);

  const patch = (fn: (a: Active) => Active) => setActive((a) => (a ? fn(a) : a));
  const addChip = useCallback((positionId: string, cents?: number) => patch((a) => ({ ...a, phase: 'betting', chips: [...(a.phase === 'settled' ? [] : a.chips), { positionId, amountCents: cents ?? settings.chipCents }] })), [settings.chipCents]);
  const removeChip = useCallback((positionId: string) => patch((a) => {
    const i = a.chips.map((c) => c.positionId).lastIndexOf(positionId);
    return i < 0 ? a : { ...a, chips: a.chips.filter((_, k) => k !== i) };
  }), []);
  const undoChip = useCallback(() => patch((a) => ({ ...a, chips: a.chips.slice(0, -1) })), []);
  const clearChips = useCallback(() => patch((a) => ({ ...a, chips: [] })), []);
  const setChips = useCallback((b: Bet[]) => patch((a) => ({ ...a, chips: b, phase: 'betting' })), []);
  const setPhase = useCallback((p: 'betting' | 'settled') => patch((a) => ({ ...a, phase: p })), []);
  const commitSession = useCallback((s: Session) => patch((a) => ({ ...a, session: s, chips: [], phase: 'settled' })), []);

  const finish = useCallback((reason: EndReason, latest?: Session): Session | null => {
    if (!active) return null;
    const ended = endSession(latest ?? active.session, reason);
    setActive(null);
    setHistory((h) => [ended, ...h.filter((x) => x.id !== ended.id)]);
    db.put('sessions', ended).catch(fail);
    return ended;
  }, [active, fail]);

  const crud = <T extends { id: string }>(store: 'datasets' | 'manual' | 'strategies' | 'sessions' | 'backtests', set: (f: (x: T[]) => T[]) => void) => ({
    save: async (v: T) => { set((x) => [v, ...x.filter((y) => y.id !== v.id)]); await db.put(store, v).catch(fail); },
    del: async (id: string) => { set((x) => x.filter((y) => y.id !== id)); await db.del(store, id).catch(fail); },
  });

  const api = useMemo<AppApi>(() => {
    const ds = crud<Dataset>('datasets', setDatasets), mn = crud<ManualObservation>('manual', setManual), st = crud<Strategy>('strategies', setStrategies), se = crud<Session>('sessions', setHistory), bt = crud<BacktestRecord>('backtests', setBacktests);
    return {
      ready, storageError, settings, setSettings, session: active?.session ?? null, chips: active?.chips ?? [], phase: active?.phase ?? 'betting', setPhase,
      begin, addChip, removeChip, undoChip, clearChips, setChips, commitSession, finish, history,
      datasets, saveDataset: ds.save, deleteDataset: ds.del, manual, saveManual: mn.save, deleteManual: mn.del,
      strategies, saveStrategy: st.save, deleteStrategy: st.del, backtests,
      saveBacktest: (summary) => bt.save({ id: `B-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString(), summary }),
      deleteBacktest: bt.del, deleteSession: se.del,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, storageError, settings, active, history, datasets, manual, strategies, backtests, begin, addChip, removeChip, undoChip, clearChips, setChips, commitSession, finish, setPhase, setSettings]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
