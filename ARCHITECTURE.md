# ARCHITECTURE.md

## Overview

A single-page, **local-only** application: React 18 + TypeScript (strict) + Vite. No server, no accounts, no network calls at runtime. All state is in the browser (IndexedDB). Heavy work (Monte Carlo) runs in Web Workers.

```
src/
  rules/        profiles generated from sicbo_verified_rules.json + evidence_register.json (67 entries), validated at load
  engine/       types, outcome enumeration, positions, settlement, probability + variance, exact session DP (exact.ts), money
  rng/          CSPRNG, seeded xoshiro128**, statistics toolkit, statistical battery
  game/         session & bankroll model (pure functions), CSV/JSON export
  providers/    historical importer, manual entry, live-feed safety guard (mocked tests only; feed itself unavailable)
  strategy/     strategy model, presets, config validation
  sim/          Monte Carlo trial engine, summary statistics, worker, worker pool runner
  storage/      IndexedDB wrapper + file download helper
  ui/           React pages and components (Play, Lab, Probability, History, Data, Rules)
tests/          Vitest unit / property / statistical tests
e2e/            Playwright tests (desktop + five viewport projects: 1920, 1440, 1280, 768, 390)
scripts/        generators for the payout and statistical validation reports
```

## Key design decisions

| Decision | Reason |
|---|---|
| **Rules as data** (`src/rules/sicbo_verified_rules.json`) | Payouts are never hard-coded in logic; every field carries a classification and evidence IDs that must resolve in the register. Refresh from `research/` with `npm run sync:research`. |
| **Pay table compiled once**: `Int16Array[position × 216 + outcome]` of net multipliers | One representation drives settlement, exact probabilities/EV, **and** the Monte Carlo hot loop, so they cannot disagree. Built by calling the same `winningOdds` function used for single settlements. |
| **Integer cents everywhere** | No floating-point money. Odds are integers, so settlement is exact. Floats appear only in probabilities/statistics. |
| **Pure session functions** (`applyRound`, `reconcile`) | Wallet invariants (never negative, gross − stake = net, chained balances) are testable without UI. |
| **Result drawn after bet lock** | In the UI, the CSPRNG/dataset record is read only inside the confirm handler after bets are locked; a ref guard prevents double settlement. |
| **Two RNGs** | `CryptoRng` (Web Crypto) for interactive play; `SeededRng` (xoshiro128**) for reproducible backtests. Both use rejection sampling for exact uniformity. |
| **Per-trial seeded streams** | Trial *i* uses stream `(seed, i)`, so results are identical regardless of worker count or chunking (tested). |
| **Workers** | `runSimulation` splits trials across up to min(cores−1, 8) workers, reports progress, supports cancel (terminate) via `AbortSignal`; results come back as transferable typed arrays and are merged in trial order. |
| **Live feed behind a guard** | See `delivery/API_INTEGRATION_STATUS.md`. |

## Data flow (interactive play)

UI chips → `Bet[]` log → `validateBets` → lock → provider (`CryptoRng.dice()` / next dataset record / manual form) → `applyRound` → `settleRound` → new immutable `Session` → store → IndexedDB (`active`) → on end, archived in `sessions`.

## Production serving

`server/index.mjs` (Node built-ins only) serves the compiled `dist/` folder: every file is read into memory at start-up and looked up by exact URL path (no per-request file-system access, so no path-traversal surface), with ETag/304, gzip/brotli, immutable caching for hashed `/assets/*`, security headers, `GET /health`, `PORT`/`HOST` configuration, and a graceful SIGTERM shutdown. It must be started with `node server/index.mjs` rather than `npm start` on Linux (npm swallows SIGTERM). The same `dist/` can instead be hosted as a Render Static Site (the recommended deployment; see `DEPLOYMENT_GUIDE.md`). Pages other than Play are code-split and loaded on first visit.

## Persistence

The deployed app stores **nothing on the server**: all data is per browser profile, which also keeps visitors' wallets separate. IndexedDB database `sicbo-simulator` with stores `sessions`, `datasets`, `manual`, `strategies`, `backtests`, `kv` (settings and the active session incl. un-confirmed chips). Everything is JSON-serialisable.

## Deviations from the suggested stack (and why)

| Suggested | Used | Why |
|---|---|---|
| Tailwind CSS | One hand-written CSS file | No build plugin or dependency for a ~300-line design system; easier to keep visual direction consistent. |
| Recharts | Small SVG chart components (`ui/charts.tsx`) | Only bar and line charts are needed; removes a large dependency; fully accessible (title/desc). |
| Node + Fastify backend, SQLite | None (browser-only, IndexedDB) | The app needs no secrets, no live feed and no multi-user state. A backend would add attack surface and install friction with no functional gain. |
| Playwright | Playwright (using installed Microsoft Edge via `channel`) | As suggested; avoids a browser download. |

### Migration path to SQLite / PostgreSQL (documented, not built)

1. Keep the `Session`, `Dataset`, `ManualObservation`, `Strategy`, `BacktestRecord` JSON shapes as the API contract.
2. Add a Fastify service exposing `GET/PUT/DELETE /sessions|datasets|manual|strategies|backtests` backed by SQLite (`better-sqlite3`) — one table per store with `id TEXT PRIMARY KEY, started_at, mode, profile_id, json TEXT` plus indexed filter columns (mode, profile_id, started_at). PostgreSQL: same schema with `jsonb`.
3. Replace the methods in `src/storage/db.ts` (`put/getAll/del/kv*`) with `fetch` calls; the rest of the UI uses only those methods.
4. Any live-feed credentials go in that service's environment variables (see `delivery/.env.example`), never in frontend code.

## Security notes

* No real-money functionality, payment, deposit, withdrawal, or account code exists.
* No secrets, no network requests at runtime (verified by e2e observation). The production build ships a strict Content-Security-Policy (`default-src 'none'`, `connect-src 'self'`, no `unsafe-eval`), injected by `vite.config.ts`.
* All imported data (CSV/JSON/manual) is validated and sanitised before use; React escapes rendered text; no `dangerouslySetInnerHTML`; exports are generated as Blobs.
* Dependency versions are locked by `package-lock.json`; no postinstall scripts are required.
