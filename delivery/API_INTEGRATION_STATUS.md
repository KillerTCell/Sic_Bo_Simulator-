# API integration status

## Verdict

**There is no authorised live result feed for The Star Gold Coast or The Star Brisbane, so Verified Live Results mode is unavailable.** The app shows it as a disabled option with the reason, always displays the active data source, and never falls back silently to simulated data.

## What was searched (research phase, 2026-11-30, public sources only)

| Target | Finding | Evidence |
|---|---|---|
| Official public API, WebSocket/SSE feed, data licence or research programme from The Star (Gold Coast, Brisbane) | None found | E080, E084, E085 |
| Regulator (Queensland OLGR) | Publishes rules and standards, not results | E016, E017 |
| Manufacturer / supplier | No public data service for Star terminals | E050–E056 |
| Third-party "live Sic Bo" trackers | They track unrelated online live-dealer games; they are **not** Star data and are not used | E083 |
| Public historical dataset | None | E084 |

Nothing private was accessed, no authentication was bypassed, no one was contacted and nothing was purchased.

## What the app does instead

| Mode | Status |
|---|---|
| Simulated Results | Available — Web Crypto dice, drawn only after bets lock |
| Historical Replay | Available — user-supplied CSV/JSON, labelled |
| Manual Results | Available — user-typed dice, labelled |
| Verified Live Results | **Disabled**, with an explanation on the setup screen and in the Rules & Sources page |

## The safety layer (exists, never connected)

`src/providers/live.ts` contains `LiveSettlementGuard`, the checks any genuine authorised feed would have to pass: matching venue/table/provider, valid dice, sequence ordering, duplicate and already-settled rounds, results stamped before bets locked, stale or future timestamps, and gap detection. `LIVE_FEED_AVAILABLE` is the constant `false`. The guard is exercised **only with mocked events** in `tests/session.test.ts`; it has never talked to a real feed and no endpoint is configured.

## If an authorised feed is ever granted

1. Get written authorisation from the operator and keep it with the project.
2. Put credentials **only** in a server-side process environment — never in `src/`, never in `VITE_*` variables (Vite embeds those in the public bundle), never in logs or documents. [.env.example](../.env.example) lists placeholder names.
3. Add a small server that holds the credentials and relays validated events; the browser talks to that server only. The Content-Security-Policy (`connect-src 'self'`) in `vite.config.ts` would need that origin allowed deliberately.
4. Route events through `LiveSettlementGuard`, add the source to the data-label type, and test against a recorded fixture before enabling the option.
5. Keep third-party or unrelated feeds out: an unverified feed must never be labelled "Star".

## Startup for each case

| Case | Instructions |
|---|---|
| Authorised API mode | Not available. There is nothing to start or configure. |
| No-API mode (the only mode) | `delivery\START_SICBO.bat`, or `npm install`, `npm run build`, `npm run preview`, then open http://localhost:4173. No environment variables are needed. |
