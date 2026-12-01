# Deployment guide — Render

This guide deploys **this repository** (`KillerTCell/Sic_Bo_Simulator-`, branch `main`) to [Render](https://render.com). It assumes no prior Render experience.

> **Status:** the project is configured and tested for Render, but **it has not been deployed to Render yet**. See [PRODUCTION_TEST_REPORT.md](PRODUCTION_TEST_REPORT.md) for exactly what was tested and what was not.

## 1. What you are deploying, and which Render service to choose

The simulator is a **client-side app**: React, plus IndexedDB and Web Workers in the visitor's browser. It has no backend, no database, no sessions and no API keys, so there is nothing to run on a server. The compiled `dist/` folder is just files.

| | **Static Site** (recommended) | Web Service (alternative) |
|---|---|---|
| Blueprint | [`render.yaml`](render.yaml) | [`deploy/render.web-service.yaml`](deploy/render.web-service.yaml) |
| Cost | **Free** | Free plan available, with limits (below) |
| Always on | **Yes** — served from Render's CDN | No — free instances **spin down after 15 minutes without traffic** and take about a minute to wake up |
| `/health` endpoint | Not applicable (no process to check) | Yes: `GET /health` |
| Runs your code | No | `server/index.mjs` (zero dependencies) |
| Why choose it | Simplest, cheapest, most reliable | You specifically want a running server or a health endpoint |

**Recommendation: Static Site.** A web service would add a process that can crash, spin down and need health checks, to serve files a CDN serves better. Both options serve exactly the same app.

## 2. One-time preparation (about 5 minutes)

1. Make sure the code you want to deploy is on GitHub, on branch `main`. (This project's maintainer pushes; the assistant that prepared it did **not** push.)
2. Create a Render account at <https://dashboard.render.com> and sign in with GitHub. Free static sites need no payment method.
3. Render will ask to install its **GitHub app**. Grant it access to the `Sic_Bo_Simulator-` repository (you can limit it to that one repository).

Nothing else is required: **no environment variables, no secrets, no database.**

## 3. Deploy as a Static Site (recommended)

### Option A — Blueprint (fewest clicks)

1. In the Render Dashboard click **New +** → **Blueprint**.
2. Choose the repository `KillerTCell/Sic_Bo_Simulator-`.
3. Render finds `render.yaml` on `main` and shows the service it will create: **sic-bo-simulator** (static site). Click **Apply** / **Deploy Blueprint**.
4. Wait for the first deploy to finish (typically a minute or two). Open the `https://sic-bo-simulator-xxxx.onrender.com` URL shown on the service page.

### Option B — manual (same result)

**New +** → **Static Site** → select the repository, then enter:

| Dashboard field | Value |
|---|---|
| Name | `sic-bo-simulator` |
| Branch | `main` |
| Root Directory | *(leave empty — the project is at the repository root)* |
| Build Command | `npm ci --include=dev && npm run build` |
| Publish Directory | `dist` |
| Environment variables | *none* |
| Auto-Deploy | **On Commit** (default) |
| Region / Instance type | *not applicable: static sites are served from a global CDN and have no instance* |

The security headers and long-cache rules in `render.yaml` are applied when you use the Blueprint. With Option B add them under the service's **Headers** tab if you want them (optional; the app also carries its Content-Security-Policy in a `<meta>` tag).

**Why the build command has `--include=dev`:** the build needs TypeScript and Vite, which are *dev* dependencies. Render does not set `NODE_ENV=production` during the build, so `npm ci` installs them anyway; the flag simply makes that explicit and safe.

**Node version:** pinned to `22.12.0` by the `.node-version` file in the repository root (Render reads it). Do not also set `NODE_VERSION` in the dashboard — the dashboard value would override the file.

**Routing:** the app uses hash URLs (`/#/play`, `/#/lab`, …). The part after `#` never reaches the server, so browser refresh and direct links work without any rewrite rule.

## 4. Deploy as a Web Service (alternative)

Use this only if you want the Node server. **New +** → **Web Service** → select the repository, then:

| Dashboard field | Value |
|---|---|
| Name | `sic-bo-simulator` |
| Language / Runtime | **Node** |
| Branch | `main` |
| Root Directory | *(empty)* |
| Region | **Singapore** (closest to Australia; cannot be changed later) |
| Instance Type | **Free** (0.1 CPU, 512 MB) |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `node server/index.mjs` |
| Health Check Path | `/health` |
| Auto-Deploy | **On Commit** |
| Environment variables | *none required* (Render supplies `PORT`, default 10000; sets `NODE_ENV=production` at runtime) |
| Disk / Database | *none* |

Or use the Blueprint: copy `deploy/render.web-service.yaml` over `render.yaml` in the repository root and commit it, then **New + → Blueprint** as in Option A. (Render's docs say the Blueprint file path can be customised during setup; that dashboard option was not verified here.)

**Two important details**

- **Start Command must be `node server/index.mjs`, not `npm start`.** On Linux, `npm start` swallows the `SIGTERM` Render sends on every deploy, so the server's graceful shutdown never runs (tested: exit code 1 under `npm start`, a clean drain and exit code 0 with `node`).
- **Do not set `NODE_ENV` in the dashboard.** Render sets it to `production` at *runtime only*; if you set it yourself it also applies during the build and `npm ci` would skip the build tools.

### Free web service limits (from Render's documentation)

- Spins down after **15 minutes without inbound traffic**; waking takes **about a minute** (visitors see a loading page).
- **750 free instance hours per workspace per month**; hours are not carried over.
- 0.1 CPU and 512 MB RAM; **no persistent disk**; may be restarted at any time; only one instance.
- Rollbacks are limited to a small number of recent deploys.
- Bandwidth and build minutes count against the workspace's monthly allowance (Render does not state numbers on the page).

Because the app does all heavy work in the browser, the server is only ever serving files; in testing the container used about 20 MiB of memory under the whole test suite.

## 5. After the first deploy: verify

1. Open the service URL. You should see **Start a virtual session**; click **Start session**, place a chip, press **Confirm Bets**.
2. Visit **Strategy Lab**, choose 10,000 trials, **Run backtest**.
3. Refresh the page (F5) on `#/lab` — it should stay on the Lab.
4. Web service only: open `https://<your-service>.onrender.com/health` — expect `{"status":"ok",...}`.
5. Open the browser's developer console: there should be no errors.

## 6. Redeploying after you update GitHub

With **Auto-Deploy: On Commit** (the default), every push to `main` rebuilds and redeploys automatically. Static sites update with zero downtime; Render invalidates the CDN cache as soon as the build succeeds.

- **Manual deploy:** service → **Manual Deploy** → *Deploy latest commit* (or *Clear build cache & deploy* if you suspect a stale cache).
- **Skip a deploy:** put `[skip render]` in the commit message.
- **Only deploy after CI passes:** Settings → Auto-Deploy → *After CI Checks Pass* (the repository's GitHub Actions workflow runs type-check, unit tests and build).
- **After changing an environment variable** use *Manual Deploy*; *Restart service* does not pick up new values.

## 7. Reading logs

- **Build logs:** service → **Deploys** → click the deploy. The log shows the exact `npm ci` and `npm run build` output.
- **Runtime logs (web service):** service → **Logs**. Look for `Sic Bo Simulator 2.0.0 listening on http://0.0.0.0:10000`. Health probes are intentionally not logged.
- Static sites have no runtime logs — only build logs.

## 8. Troubleshooting

### Build fails

| Symptom (in the deploy log) | Cause and fix |
|---|---|
| `npm error code EUSAGE … package.json and package-lock.json are not in sync` | The lockfile is out of date. Locally run `npm install`, commit `package-lock.json`, push. |
| `tsc: not found` / `vite: not found` | Dev dependencies were not installed. Use the build command exactly as given (with `--include=dev`) and do not set `NODE_ENV=production` for the build. |
| `The engine "node" is incompatible …` or `SyntaxError: Unexpected token` | Wrong Node version. Make sure `.node-version` is `22.12.0` and that no `NODE_VERSION` variable overrides it. (Vite 7 needs Node 20.19+ or 22.12+.) |
| `Cannot find module './SomeFile'` only on Render | Linux is case-sensitive; Windows is not. Fix the capitalisation of the import to match the file name. (The Linux rehearsal found none.) |
| `Out of memory` | Retry with *Clear build cache & deploy*. The build is small (under a second of compile time); persistent failures mean something else is wrong — read the full log. |
| `Build Minutes Exhausted` | The workspace's monthly pipeline minutes are used up (see Render's billing page). |

### Web service shows 502 or 503

- **503 right after a long idle period (free plan):** the instance is waking up — wait about a minute and refresh. This is normal for free web services.
- **503 persistently:** the service may be suspended (free-plan or billing limits) — check the dashboard banner and **Events**.
- **502:** the instance is failing its health check, or is not listening on the right address. Check **Logs** for the `listening on http://0.0.0.0:…` line. The server must bind `0.0.0.0` and the `PORT` Render provides; this one does by default, so only a changed Start Command or a custom `HOST` value could break it.
- **`Port scan timeout reached`:** the process did not open a port in time or exited. Confirm the Start Command is `node server/index.mjs` and the build log shows a `dist/` folder was produced (the server refuses to start without `dist/index.html` and says so).
- **`HTTP health check failed …`:** the Health Check Path must be `/health` (it returns 200 quickly with no dependencies).

### Site loads but looks wrong

- Hard-refresh (Ctrl+F5) once after a deploy; hashed assets are cached for a year, `index.html` is always revalidated, so a stale page is normally a browser extension or a proxy.
- Blank page with CSP errors in the console: someone changed the `Content-Security-Policy` header or `<meta>`; compare with `render.yaml`.

## 9. Rolling back a failed deploy

A failed **build** never replaces the running site — Render keeps serving the previous deploy. To go back to an earlier *successful* deploy:

1. Service → **Deploys**.
2. Find a recent successful deploy and click **Rollback**.
3. Confirm with **Rollback to this deploy**.

Notes (from Render's documentation): the rollback **disables auto-deploy** for the service — re-enable it under **Settings** when you are ready; only a limited number of recent deploys can be rolled back to; static-site headers and rewrites always use the *current* configuration. To fix permanently, revert the bad commit on GitHub and push.

## 10. What is stored where (and what is not)

| Data | Where | Survives a redeploy / server restart? | Shared between visitors? |
|---|---|---|---|
| Virtual sessions, history, bankroll, custom strategies, backtests, imported data | The visitor's **browser** (IndexedDB) | **Yes** — it never touches the server | **No** — each browser profile has its own wallet |
| Anything server-side | *Nothing* | — | — |

This is deliberate. Render's free filesystem is **ephemeral** (wiped on every deploy, restart and spin-down), so a server-side database file would silently vanish; the app therefore stores nothing there and **says so in the interface** (History page notice and page footer).

Consequences to be aware of: clearing browser data, private windows and browser storage clean-ups delete the data; a different browser or device starts empty; the data is not backed up (the **Export** buttons produce CSV/JSON copies). The History page offers an **Ask the browser to keep it** button that requests persistent storage.

**Options considered for server-side storage, and why they are not used:** *Render Postgres free tier* — the database expires 30 days after creation and the app would need user accounts to keep wallets apart; *SQLite on a persistent disk* — disks are not available on free instances and would prevent zero-downtime deploys; both add complexity and cost for no functional gain, since nothing needs to be shared between users. If you ever want cross-device history, that is a new feature requiring accounts, a database and (for a paid instance) a budget decision first.

## 11. Configuring an authorised live API later, if one ever exists

**Today no authorised live results feed exists** (see [delivery/API_INTEGRATION_STATUS.md](delivery/API_INTEGRATION_STATUS.md)); the simulator runs entirely in mathematical-simulation mode and **no live-API variables are read by the code**, so `SICBO_API_KEY`, `SICBO_API_BASE_URL`, `SICBO_TABLE_ID`, `DATABASE_URL` and `SESSION_SECRET` are deliberately absent from `.env.example`.

If an operator ever grants written authorisation, the safe shape is:

1. A **Web Service** (not the Static Site): a static site cannot keep a secret, because everything in it is public.
2. Add the credentials in the Render Dashboard → service → **Environment** → *Add Environment Variable*, or declare them in `render.yaml` with `sync: false` so Render prompts for the value and it is never committed. Never use `VITE_*` names — Vite embeds those in the public bundle.
3. The server (not the browser) calls the feed and relays only validated events. Route them through the existing `LiveSettlementGuard` in `src/providers/live.ts`, extend the Content-Security-Policy `connect-src` deliberately, and add tests before enabling the *Verified Live Results* option.
4. The feed's data must be labelled with its real source — never as "The Star" unless the operator provides it.

## 12. Files: what must be in the repository

| Must be committed (needed to build and run) | Optional (documentation and tooling; safe to keep or drop) |
|---|---|
| `package.json`, `package-lock.json`, `.node-version`, `tsconfig.json`, `vite.config.ts`, `index.html` | `README.md`, `ARCHITECTURE.md`, this guide, the checklist and the test report |
| `src/` (including `src/rules/sicbo_verified_rules.json` and `evidence_register.json` — the verified rules the app is built from) | `delivery/`, `docs/`, `research/` (the research record; `research/` is also the source the rules JSON is copied from by `npm run sync:research`) |
| `render.yaml` | `deploy/render.web-service.yaml` (only if you use the web-service variant) |
| `server/` (only needed for the web-service variant; harmless otherwise) | `tests/`, `e2e/`, `playwright.config.ts`, `.github/` (quality gates — recommended) |

**Never committed:** `node_modules/`, `dist/`, `.env` files, local databases, logs, test output (all in `.gitignore`). Your original research and delivery documents remain on your computer; the generated report PDF/DOCX and screenshots are git-ignored, not deleted.

## 13. Cost considerations

- **Static Site: free.** It counts against the workspace's monthly bandwidth and build-minute allowance; this app is about 430 KB uncompressed, 84 KB for the first page view, so bandwidth is negligible.
- **Free web service: free**, with spin-down/cold starts and the hour cap above.
- **Paid web service:** an always-on paid instance removes spin-down. Render's current prices are on <https://render.com/pricing>; nothing in this repository provisions a paid resource, and nothing will be created without your action in the Render dashboard.
- **No database, disk or key-value store is required.**
