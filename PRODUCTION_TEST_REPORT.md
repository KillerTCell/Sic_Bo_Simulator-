# Production test report

Date of testing: 2026-12-01. All figures below come from real runs on this machine. Nothing was skipped or weakened to obtain a pass.

## 1. What was verified, and what was not

| Level of assurance | Status | Evidence |
|---|---|---|
| **Tested successfully in a local production environment** (Windows 11, Node 20.18, `node server/index.mjs`, `NODE_ENV=production`, port 10000, clean clone) | ✅ Yes | §3 |
| **Tested successfully in a Linux environment** (Docker Desktop → Linux container, Debian 12 "bookworm", **Node 22.12.0**, kernel 6.6 / WSL2, amd64, 0.1 CPU / 512 MB) | ✅ Yes — *with the limits in §2* | §4 |
| **Configuration validated for Render** | ✅ Partly — both Blueprints validate against Render's published JSON schema, with a negative control; the Render CLI's own `render blueprints validate` was **not** run (not installed; may require login) | §5 |
| **Successfully deployed to Render** | ❌ **No.** No deployment was attempted. Nothing was pushed to GitHub and no Render account or service was touched | §7 |

## 2. Limits of the Linux rehearsal (read this)

The container is **Linux with the same Node version Render will use** (`.node-version` = 22.12.0) and the same commands (`npm ci --include=dev && npm run build`), but it is **not Render's actual build or runtime environment** (Render uses its own Ubuntu-based images, buildpack and load balancer). Not reproduced: Render's TLS/CDN, load-balancer timeouts, its injected environment variables, real memory pressure on shared hosts, and cold starts. Case-sensitive imports, Linux native dependencies, file permissions and signal handling **were** exercised. The browser used for the end-to-end tests was Microsoft Edge on Windows, connecting to the container over `localhost`.

## 3. Local production run (Windows)

Clean `git clone` of the committed repository (no `node_modules`), then:

| Step | Result |
|---|---|
| `npm ci --include=dev` | 110 packages in 3 s (EBADENGINE warning only because this PC has Node 20.18 and Vite 7 prefers 20.19+; Render uses 22.12.0) |
| `npm run build` | type-check passes, build in 0.7 s; `dist/`: 11 files, 427 KB |
| Start `PORT=10000 NODE_ENV=production node server/index.mjs` | logs `listening on http://0.0.0.0:10000 (production), 11 files in memory` |
| Bind interface | listening on **0.0.0.0:10000**; also answers on the machine's LAN address |
| `GET /health` | 200 `{"status":"ok","service":"sic-bo-simulator","version":"2.0.0","mode":"virtual-money-simulation","liveApi":"not-configured",…}` |
| Browser tests against it (`PW_BASE_URL=http://localhost:10000`) | **103 passed**, 1 skipped (restart recovery, which needs a restart command) |
| Restart recovery (`PW_RESTART_CMD` kills and restarts the server) | **passed** — the browser kept the virtual session and chips |
| Server log | 577 × 200, 11 × 304, 5 × 404, 1 × 405 (all deliberately provoked by tests); empty stderr; no 5xx |

Graceful shutdown **cannot be exercised on Windows** (Windows cannot deliver SIGTERM to Node); it was tested on Linux (§4).

## 4. Linux run (Docker)

Fresh clone → image built from `node:22.12.0-bookworm-slim` with the Render commands:

| Step | Result |
|---|---|
| `node -v` / `.node-version` | v22.12.0 / 22.12.0 |
| `npm ci --include=dev` | 111 packages in 16 s; no engine warnings |
| `npm run build` | passes (case-sensitive file system: no import-casing errors) |
| `npm run typecheck && npm test` | **176 unit tests passed** (7 files) |
| Container run | `--cpus=0.1 --memory=512m` (Render free instance), `NODE_ENV=production PORT=10000` |
| Listening socket (`/proc/net/tcp`) | `0.0.0.0:10000` |
| Full browser suite from Windows Edge against the container | **104 passed, 1 skipped**; the skipped restart test then **passed on its own** (`docker restart`) — **all 105 tests pass** |
| Server resources under the whole suite | about **17–20 MiB** of 512 MiB, ~0 % CPU |
| Server log | 0 errors, 0 × 5xx, empty stderr |
| `/health` latency (20 requests, includes client overhead) | median 8.7 ms, max 51.5 ms |
| Served first page (HTML + entry JS + CSS), brotli | **83.5 KB** (was 107 KB gzip for JS alone before code splitting) |

### Defect found by the Linux rehearsal — fixed

| | |
|---|---|
| **Defect** | With `startCommand: npm start`, `docker stop` (SIGTERM) gave **exit code 1** and the server's graceful shutdown never ran: npm sits between the platform and Node and does not forward the signal. |
| **Fix** | The web-service Blueprint now uses `startCommand: node server/index.mjs`; the server comment and guide explain why. |
| **Re-test** | `docker stop`: **0.4 s, exit code 0**, log shows `SIGTERM received: draining connections` then `Shut down cleanly`; `docker restart` during the browser test shows the same, and the app recovers. |

## 5. Render configuration validation

| Check | Result |
|---|---|
| `render.yaml` (Static Site) vs `https://render.com/schema/render.yaml.json` (JSON Schema 2020-12, 46,603 bytes, downloaded only to a scratch folder) | **VALID** |
| `deploy/render.web-service.yaml` | **VALID** |
| Negative control (invalid `plan`, misspelt `healthcheck`) | correctly **INVALID** — the validator can fail |
| Fields checked by hand against the Blueprint documentation | static: `runtime: static`, `staticPublishPath`, `headers`, `autoDeployTrigger`; web: `runtime: node`, `plan: free`, `region`, `healthCheckPath`, `startCommand`; no unsupported `plan`/`region` on the static service |
| Render CLI `render blueprints validate` | **not run** (see §1) |
| Documentation read (2026-12-01) | web-services, blueprint-spec, static-sites, free, disks, health-checks, deploys, rollbacks, troubleshooting-deploys, node-version, environment-variables, redirects-rewrites, static-site-headers |

## 6. Other production checks

| Requirement | Result |
|---|---|
| Binds `0.0.0.0`, uses `PORT`, configurable local ports | ✅ (`HOST`, `PORT`, `DIST_DIR`; Vite dev/preview ports from `PORT` or `--port`) |
| No dependence on Vite dev server in production | ✅ `server/index.mjs` has **no dependencies** (Node built-ins only) |
| Direct navigation and refresh | ✅ all six routes tested (hash routing); extension-less unknown paths also return the app shell; missing files return 404 |
| Private files not exposed | ✅ the server serves only an in-memory map of `dist/` files; tests request `/package.json`, `/server/index.mjs`, `/.env`, `/.git/config`, `/render.yaml` and encoded traversal paths: none leak |
| Server errors handled gracefully | ✅ 405, 400 (bad encoding) and 404 are unit-tested; the generic 500 handler and the `uncaughtException`/`unhandledRejection` handlers (which exit so the platform restarts the instance) are covered by code review only |
| HTTPS | Terminated by Render; the server sends HSTS only when `X-Forwarded-Proto` is https |
| Security headers | ✅ CSP (with `frame-ancestors 'none'`), nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP; asserted on the real server |
| Caching | ✅ `/assets/*` immutable 1 year; HTML `no-cache`; ETag/304 verified; brotli/gzip verified |
| Works without live-API credentials | ✅ no environment variables are read for data; default mode is *Simulated Results*; live mode is disabled with an explanation; test asserts zero cross-origin requests |
| Windows-specific production dependencies | ✅ none: no backslash paths, drive letters, `.bat`, PowerShell or `%VAR%` in `src/`, `server/`, `scripts/`, configs (scanned). `delivery/START_SICBO.bat` is a local convenience and is not used by Render. Paths in the server are built with `path.join`/URL APIs and URL keys use forward slashes |
| Secrets | ✅ scan of tracked files and of the built bundle: no keys, tokens, passwords, local paths or personal identifiers |
| Dependencies | ✅ `npm audit`: 0 vulnerabilities; lockfile committed; `engines` and `.node-version` set |
| Unsupported Node versions | `engines`: `>=20.19.0 <25`; pinned 22.12.0. This PC's Node 20.18 produces only a warning |
| Database / migrations | none exist or are needed |

### Performance and constrained conditions

| Check | Result |
|---|---|
| Initial JavaScript (entry bundle) | 107 kB → **83 kB gzip** (pages other than Play load on first visit); whole app 427 KB uncompressed |
| Server under free-tier limits (0.1 CPU / 512 MB) | ~20 MiB memory; full suite incl. 100,000-session simulations passes |
| Monte Carlo on a weak visitor device (Chromium CPU throttled 6×) | 100,000 sessions complete; no main-thread task ≥ 1 s (simulations run in Web Workers); a 1,000,000-session run can be cancelled. *Note: DevTools CPU throttling slows the page's main thread; the Worker is less affected, so this shows the UI stays responsive, not worker speed.* Benchmark: 1,000,000 sessions × 100 rounds in 2–3 s on one thread |
| Server CPU/memory consumed by simulations | none — they run in the browser, never on the server |

## 7. Live Render deployment

**Not performed.** Fill this section in after you deploy: date, service type, URL, the result of the checks in `RENDER_DEPLOYMENT_CHECKLIST.md` §D, and the first-deploy build time.

## 8. Final test totals (current commit)

| Suite | Result |
|---|---|
| Type-check | 0 errors |
| Unit tests (`npm test`) | **176 passed** (7 files; 11 are new server tests) |
| Browser tests, default (`npm run test:e2e`, builds and previews the app) | **99 passed**, 6 skipped (the production-only specs, which need `PW_BASE_URL`) |
| Browser tests against the production server on Windows | 103 passed + restart recovery passed (run before the constrained-CPU spec was added) |
| Browser tests against the production server on Linux (container) | **105 of 105 passed** (104 + restart recovery run alone) |
| `npm audit` | 0 vulnerabilities |

## 9. Known deployment limitations

- Not deployed; Render's own environment was not reproduced exactly (§2).
- Free web services spin down after 15 minutes idle and take about a minute to wake; the Static Site does not.
- Data is stored only in each visitor's browser (by design, and disclosed in the app); there is no server-side persistence on free hosting.
- Pages other than Play are fetched on first visit, so a visitor who goes offline before opening them cannot open them (the offline test pre-visits the pages it needs).
- `render blueprints validate` (the CLI) was not run; schema validation was used instead.
- No `LICENSE` file is included.

## 10. Re-test after the responsive redesign (2026-12-01)

The redesign changed the UI and CSS only (no server, no Blueprint, no dependency). It was re-tested exactly as in §4:

| Check | Result |
|---|---|
| Fresh clone → `npm ci --include=dev && npm run build` on Linux (Node 22.12.0) | pass; entry JS 85.4 kB gzip, CSS 6.8 kB gzip |
| `npm run typecheck && npm test` on Linux | 176 unit tests pass |
| Container at 0.1 CPU / 512 MB; browser suites (Edge desktop, responsive, Firefox, WebKit, iPhone/iPad/Pixel emulation) against it | **185 passed, 1 skipped** (restart recovery); restart recovery **passed alone** → **186 of 186** |
| Server log | 0 errors, 0 × 5xx; memory ≈ 17 MiB |
| First page on a phone (brotli) | 87.5 KB in 3 requests; Strategy Lab adds 13.4 KB on demand |
| `render.yaml` and `deploy/render.web-service.yaml` | re-validated against Render's JSON schema: both valid |

Still **not deployed to Render** and not pushed to GitHub. Totals for the current commit: type-check 0 errors; unit 176; browser 180 passed + 6 production-only specs (which pass on the Linux server); `npm audit` unchanged (0).

A later one-line CSS fix (hover styles only on hover-capable devices) was verified with the full suites against the production server on Windows (185 passed, 1 skipped = the restart test); the Docker run was not repeated for it.
