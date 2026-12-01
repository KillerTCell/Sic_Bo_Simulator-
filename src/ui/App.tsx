import { Suspense, lazy, useEffect, useState } from 'react';
import { PlayPage } from './PlayPage';
import { useApp } from './store';

// Play is the landing page and stays in the main bundle; the other pages load on first visit to keep the initial download small.
const LabPage = lazy(() => import('./LabPage').then((m) => ({ default: m.LabPage })));
const AnalyticsPage = lazy(() => import('./AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const HistoryPage = lazy(() => import('./HistoryPage').then((m) => ({ default: m.HistoryPage })));
const DataPage = lazy(() => import('./DataPage').then((m) => ({ default: m.DataPage })));
const RulesPage = lazy(() => import('./RulesPage').then((m) => ({ default: m.RulesPage })));

const ROUTES = [
  { path: '/play', label: 'Play' },
  { path: '/lab', label: 'Strategy Lab' },
  { path: '/analytics', label: 'Probability' },
  { path: '/history', label: 'History' },
  { path: '/data', label: 'Data' },
  { path: '/rules', label: 'Rules & Sources' },
] as const;

function useRoute(): string {
  const get = () => (location.hash.replace(/^#/, '') || '/play').split('?')[0]!;
  const [r, setR] = useState(get);
  useEffect(() => { const f = () => setR(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

export function App() {
  const route = useRoute();
  const { storageError } = useApp();
  const page = ROUTES.find((r) => r.path === route) ?? ROUTES[0];
  useEffect(() => { document.title = `${page.label} · Sic Bo Strategy Simulator (virtual money)`; }, [page]);
  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand"><b>◆</b> Sic Bo Simulator <span className="muted small">Queensland rules</span></div>
          <nav className="nav" aria-label="Main navigation">
            {ROUTES.map((r) => <a key={r.path} href={`#${r.path}`} aria-current={r.path === page.path ? 'page' : undefined} data-testid={`nav-${r.path.slice(1)}`}>{r.label}</a>)}
          </nav>
          <span className="vm-pill" title="No real-money functionality exists in this application">Virtual money · educational only</span>
        </div>
      </header>
      <main className="wrap" id="main">
        {storageError && <p className="banner err" role="alert">{storageError}</p>}
        <Suspense fallback={<p className="muted" role="status">Loading…</p>}>
          {page.path === '/play' && <PlayPage />}
          {page.path === '/lab' && <LabPage />}
          {page.path === '/analytics' && <AnalyticsPage />}
          {page.path === '/history' && <HistoryPage />}
          {page.path === '/data' && <DataPage />}
          {page.path === '/rules' && <RulesPage />}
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
