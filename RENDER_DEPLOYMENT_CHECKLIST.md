# Render deployment checklist

Work top to bottom. Items marked ✅ were done and verified during preparation; items marked ☐ are **yours** (they need your GitHub and Render accounts). Details: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## A. Already done (verified)

- ✅ Clean install and production build succeed on **Linux** (Node 22.12.0) and Windows: `npm ci --include=dev && npm run build`
- ✅ 176 unit tests and the type-check pass on Linux
- ✅ Production server binds `0.0.0.0`, honours `PORT` (default 10000), serves `/health`, shuts down gracefully on SIGTERM
- ✅ All 186 browser tests (including the responsive, Firefox, WebKit and device-emulation suites) pass against the production server running in a Linux container with free-tier limits (0.1 CPU, 512 MB); restart recovery verified
- ✅ `render.yaml` and `deploy/render.web-service.yaml` validate against Render's published JSON schema
- ✅ Node version pinned (`.node-version` = `22.12.0`); `package-lock.json` committed; `npm audit`: 0 vulnerabilities
- ✅ No secrets or local paths in the repository or the built bundle; `.env.example` documents that no variables are needed
- ✅ Browser storage model documented and disclosed in the interface; nothing relies on the server filesystem
- ✅ Works with no live API (simulation mode is the default; no outbound requests)
- ✅ Changes are committed locally — **not pushed**

## B. Before you push

- ☐ Review `git log` and `git diff origin/main` — the new commits are on your machine only.
- ☐ Decide: **Static Site** (recommended, free, always on) or **Web Service** (free tier spins down after 15 minutes).
- ☐ If you choose the Web Service, copy `deploy/render.web-service.yaml` over `render.yaml` and commit.
- ☐ Push to GitHub (`git push origin main`). The repository's GitHub Actions workflow should go green (type-check, unit tests, build).

## C. In Render (about 5 minutes)

- ☐ Sign in at <https://dashboard.render.com> with GitHub.
- ☐ Install Render's GitHub app and grant it the `Sic_Bo_Simulator-` repository.
- ☐ **New + → Blueprint** → select the repository → branch `main` → review → **Apply**. (Manual equivalent: guide §3 Option B or §4.)
- ☐ Confirm the settings the Blueprint shows:

| Setting | Static Site | Web Service |
|---|---|---|
| Name | `sic-bo-simulator` | `sic-bo-simulator` |
| Branch | `main` | `main` |
| Root directory | empty | empty |
| Build command | `npm ci --include=dev && npm run build` | same |
| Publish directory / Start command | `dist` | `node server/index.mjs` |
| Health check path | — | `/health` |
| Region / instance | — (CDN) | Singapore / Free |
| Environment variables | none | none |
| Auto-deploy | On Commit | On Commit |

- ☐ **Do not** add `NODE_ENV` or `NODE_VERSION` variables.
- ☐ Wait for the deploy to turn **Live**.

## D. After the first deploy

- ☐ Open the service URL: the page loads and shows *Start a virtual session*.
- ☐ Start a session, place a chip, **Confirm Bets** → dice roll and the balance updates.
- ☐ Strategy Lab → 10,000 trials → **Run backtest** completes.
- ☐ Reload on `#/lab` → stays on the Lab.
- ☐ History page shows the *Where your data is kept* notice.
- ☐ Web Service only: `/health` returns `{"status":"ok",…}`.
- ☐ Browser console has no errors.
- ☐ Record the result in [PRODUCTION_TEST_REPORT.md](PRODUCTION_TEST_REPORT.md) §7 ("Live Render deployment") — until then it correctly says *not deployed*.

## E. Optional

- ☐ Settings → Auto-Deploy → *After CI Checks Pass* to deploy only when GitHub Actions is green.
- ☐ Add a custom domain (Static Sites include a small number per workspace; see Render's pricing).
- ☐ Add `LICENSE` (none is included — that is your decision).

## F. If something goes wrong

| Problem | First step |
|---|---|
| Build failed | Service → Deploys → click the deploy → read the log; see guide §8 |
| 502 / 503 (web service) | Logs; free instances need about a minute to wake after idling |
| Bad release | Service → Deploys → previous successful deploy → **Rollback** (this disables auto-deploy; re-enable in Settings) |
| Need to stop a deploy | Deploys → **Cancel deploy** |
