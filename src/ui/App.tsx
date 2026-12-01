import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatAUD } from '../engine/money';
import { getProfile } from '../rules';
import { PlayPage } from './PlayPage';
import { useApp } from './store';

// Play is the landing page and stays in the main bundle; the other pages load on first visit to keep the initial download small.
const LabPage = lazy(() => import('./LabPage').then((m) => ({ default: m.LabPage })));
const AnalyticsPage = lazy(() => import('./AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const HistoryPage = lazy(() => import('./HistoryPage').then((m) => ({ default: m.HistoryPage })));
const DataPage = lazy(() => import('./DataPage').then((m) => ({ default: m.DataPage })));
const RulesPage = lazy(() => import('./RulesPage').then((m) => ({ default: m.RulesPage })));
const SettingsPage = lazy(() => import('./SettingsPage').then((m) => ({ default: m.SettingsPage })));

// Five primary destinations. Probability and Data are sections inside Strategy Lab and History (same pages, same deep links).
const PRIMARY = [
  { path: '/play', label: 'Play' },
  { path: '/lab', label: 'Strategy Lab' },
  { path: '/history', label: 'History' },
  { path: '/rules', label: 'Game Guide' },
  { path: '/settings', label: 'Settings' },
] as const;
const SECONDARY = [{ path: '/analytics', label: 'Odds & Probability', group: '/lab' }, { path: '/data', label: 'Results Data', group: '/history' }] as const;
const GROUPS: Record<string, { path: string; label: string }[]> = {
  '/lab': [{ path: '/lab', label: 'Experiments' }, { path: '/analytics', label: 'Odds & Probability' }],
  '/history': [{ path: '/history', label: 'Sessions & Backtests' }, { path: '/data', label: 'Results Data' }],
};
const groupOf = (path: string) => SECONDARY.find((r) => r.path === path)?.group ?? path;

const MODE_NAME = { simulated: 'Simulation mode', historical: 'Historical replay', manual: 'Manual entry', live: 'Live results' } as const;
const SOURCE_TAG = { simulated: ['sim', 'SIM'], historical: ['hist', 'HIST'], manual: ['man', 'MANUAL'], live: ['ok', 'LIVE'] } as const;

function useRoute(): string {
  const get = () => (location.hash.replace(/^#/, '') || '/play').split('?')[0]!;
  const [r, setR] = useState(get);
  useEffect(() => { const f = () => setR(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

export function App() {
  const route = useRoute();
  const { storageError, session } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  // Publish the real header height so sticky regions (landscape rail, scroll targets) sit exactly below it at any size.
  useLayoutEffect(() => {
    const el = headerRef.current; if (!el) return;
    const set = () => document.documentElement.style.setProperty('--hdr-h', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    if (typeof ResizeObserver === 'undefined') { addEventListener('resize', set); return () => removeEventListener('resize', set); }
    const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect();
  }, []);
  const page = [...PRIMARY, ...SECONDARY].find((r) => r.path === route) ?? PRIMARY[0];
  const group = groupOf(page.path);
  // On-screen keyboard: lift sticky bottom bars (chips dock, Lab run bar) above it. visualViewport works in iOS Safari and Chrome.
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const set = () => { const covered = window.innerHeight - vv.height - vv.offsetTop; document.documentElement.style.setProperty('--kb', covered > 80 ? `${Math.round(covered)}px` : '0px'); };
    set(); vv.addEventListener('resize', set); vv.addEventListener('scroll', set);
    return () => { vv.removeEventListener('resize', set); vv.removeEventListener('scroll', set); };
  }, []);
  useEffect(() => { document.title = `${page.label} · Sic Bo Strategy Simulator (virtual money)`; }, [page]);
  // The menu is just the same <nav> collapsed on narrow screens: close it on navigation and on Escape.
  useEffect(() => { setMenuOpen(false); }, [route]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); menuBtn.current?.focus(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const source = session ? SOURCE_TAG[session.mode] : null;
  return (
    <>
      <header className="topbar" ref={headerRef}>
        <div className="topbar-in">
          <div className="brand"><b>◆</b> <span className="brand-name">Sic Bo<span className="brand-more"> Simulator</span></span> <span className="muted small brand-sub">Queensland rules</span></div>
          {session && source && (
            <a className="hdr-status" href="#/play" aria-label={`Current session: ${getProfile(session.profileId).short}, ${session.dataLabel}, virtual balance ${formatAUD(session.balanceCents)}`} data-testid="hdr-status">
              <span className="hdr-profile">{getProfile(session.profileId).short}</span>
              <span className="hdr-line"><span className={`pill ${source[0]}`}>{source[1]}</span><span className="hdr-balance num" data-testid="hdr-balance">{formatAUD(session.balanceCents)}</span><span className="hdr-v">virtual</span></span>
            </a>
          )}
          <button ref={menuBtn} type="button" className="menu-btn" aria-expanded={menuOpen} aria-controls="site-nav" data-testid="menu-button" onClick={() => setMenuOpen((o) => !o)}>
            <span aria-hidden="true" className="menu-icon" /> Menu
          </button>
          <nav className={`nav${menuOpen ? ' open' : ''}`} id="site-nav" aria-label="Main navigation">
            {PRIMARY.map((r) => <a key={r.path} href={`#${r.path}`} aria-current={r.path === group ? 'page' : undefined} data-testid={`nav-${r.path.slice(1)}`}>{r.label}</a>)}
            <span className="nav-more" aria-hidden="true">More</span>
            {SECONDARY.map((r) => <a key={r.path} className="nav-secondary" href={`#${r.path}`} aria-current={r.path === page.path ? 'page' : undefined} data-testid={`nav-${r.path.slice(1)}`}>{r.label}</a>)}
            <span className="vm-pill vm-in-menu">All money here is virtual · no real-money features</span>
          </nav>
          <span className="vm-pill" title="No real-money functionality exists in this application">{session ? <><span className="vm-long">{MODE_NAME[session.mode]} · virtual money</span><span className="vm-short">{MODE_NAME[session.mode]}</span></> : <><span className="vm-long">Virtual money · educational only</span><span className="vm-short">Virtual money</span></>}</span>
        </div>
        {menuOpen && <div className="nav-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      </header>
      <main className="wrap" id="main">
        {storageError && <p className="banner err" role="alert">{storageError}</p>}
        {GROUPS[group] && <nav className="subnav" aria-label="Section">{GROUPS[group]!.map((r) => <a key={r.path} href={`#${r.path}`} aria-current={r.path === page.path ? 'page' : undefined} data-testid={`sub-${r.path.slice(1)}`}>{r.label}</a>)}</nav>}
        <Suspense fallback={<p className="muted" role="status">Loading…</p>}>
          {page.path === '/play' && <PlayPage />}
          {page.path === '/lab' && <LabPage />}
          {page.path === '/analytics' && <AnalyticsPage />}
          {page.path === '/history' && <HistoryPage />}
          {page.path === '/data' && <DataPage />}
          {page.path === '/rules' && <RulesPage />}
          {page.path === '/settings' && <SettingsPage />}
        </Suspense>
      </main>
      <footer className="footer">
        Educational and research tool using virtual money only — no deposits, withdrawals, payments or casino accounts. Not affiliated with The Star or any casino operator.
        Your sessions and settings are kept only in this browser on this device — not on a server.
        Every casino game has a house edge; no betting pattern or past result changes future odds. If gambling is a problem for you or someone you know, call Gambling Help on 1800 858 858.
      </footer>
    </>
  );
}
