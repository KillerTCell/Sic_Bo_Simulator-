// Production static server for the Sic Bo Simulator.
//
// The app is a client-side bundle (React + IndexedDB + Web Workers): it needs no database, session store or API
// credentials. This server only serves the compiled `dist/` folder, so it has NO runtime dependencies.
//
//   PORT       port to listen on (default 10000, Render's default)
//   HOST       interface to bind (default 0.0.0.0, required by Render)
//   DIST_DIR   folder to serve (default ../dist relative to this file)
//
// Every file is read into memory once at start-up and looked up by exact URL path, so request paths never touch
// the file system (no path-traversal surface) and there is no per-request disk I/O.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, extname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zc, gzipSync } from 'node:zlib';

const here = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.map', '.webmanifest']);

// Same policy as the <meta> tag injected at build time, plus header-only directives.
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/** Reads every file under `dir` into memory with ETag and gzip/brotli variants. Keys are URL paths such as "/assets/app.js". */
export function loadAssets(dir) {
  if (!existsSync(join(dir, 'index.html'))) throw new Error(`index.html not found in ${dir} - run "npm run build" first`);
  const assets = new Map();
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      const url = '/' + relative(dir, full).split(sep).join('/');   // portable: always forward slashes
      const body = readFileSync(full);
      const ext = extname(e.name).toLowerCase();
      const compress = COMPRESSIBLE.has(ext) && body.length > 512;
      assets.set(url, {
        body, type: TYPES[ext] ?? 'application/octet-stream', etag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 27)}"`,
        gzip: compress ? gzipSync(body, { level: 9 }) : null,
        br: compress ? brotliCompressSync(body, { params: { [zc.BROTLI_PARAM_QUALITY]: 6 } }) : null,
        // Vite emits content-hashed names under /assets/, so those are safe to cache forever; everything else must revalidate.
        cache: url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
    }
  };
  walk(dir);
  return assets;
}

/** Creates (but does not start) the server. `start()` resolves once listening; `stop()` drains connections. */
export function createApp({ distDir, port = 10000, host = '0.0.0.0', log = console.log } = {}) {
  const dir = distDir ?? join(here, '..', 'dist');
  const assets = loadAssets(dir);
  const startedAt = Date.now();
  let shuttingDown = false;

  const send = (req, res, status, headers, body) => {
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  };

  const handler = (req, res) => {
    const t0 = performance.now();
    const secure = req.headers['x-forwarded-proto'] === 'https';
    const base = { ...SECURITY_HEADERS, ...(secure ? { 'Strict-Transport-Security': 'max-age=15552000' } : {}) };
    let status = 500, path = '/';
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { status = 405; return send(req, res, 405, { ...base, Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }, 'Method Not Allowed'); }
      try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { status = 400; return send(req, res, 400, { ...base, 'Content-Type': 'text/plain; charset=utf-8' }, 'Bad Request'); }

      if (path === '/health') {
        // Cheap by design: no I/O, no calculation, nothing sensitive. 503 while draining so Render stops routing traffic.
        status = shuttingDown ? 503 : 200;
        const body = JSON.stringify({
          status: shuttingDown ? 'shutting-down' : 'ok', service: 'sic-bo-simulator', version: pkg.version,
          mode: 'virtual-money-simulation', liveApi: 'not-configured', uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        });
        return send(req, res, status, { ...base, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body);
      }

      let asset = assets.get(path === '/' ? '/index.html' : path);
      // Extension-less unknown paths get the app shell (harmless for deep links); a missing file with an extension is a real 404.
      if (!asset && !extname(basename(path))) asset = assets.get('/index.html');
      if (!asset) { status = 404; return send(req, res, 404, { ...base, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, 'Not Found'); }

      const headers = { ...base, 'Content-Type': asset.type, 'Cache-Control': asset.cache, ETag: asset.etag, Vary: 'Accept-Encoding' };
      if (req.headers['if-none-match'] === asset.etag) { status = 304; return send(req, res, 304, headers); }
      const accept = String(req.headers['accept-encoding'] ?? '');
      let body = asset.body;
      if (asset.br && /\bbr\b/.test(accept)) { body = asset.br; headers['Content-Encoding'] = 'br'; }
      else if (asset.gzip && /\bgzip\b/.test(accept)) { body = asset.gzip; headers['Content-Encoding'] = 'gzip'; }
      headers['Content-Length'] = body.length;
      status = 200;
      return send(req, res, 200, headers, body);
    } catch (err) {
      log(`ERROR ${req.method} ${path}: ${err?.stack ?? err}`);
      if (!res.headersSent) { status = 500; send(req, res, 500, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Internal Server Error'); } else res.destroy();
    } finally {
      if (path !== '/health') log(`${req.method} ${path} ${status} ${(performance.now() - t0).toFixed(1)}ms`);
    }
  };

  const server = createServer(handler);
  // Longer than the load balancer's idle timeout, otherwise Render can reuse a socket Node has just closed (intermittent 502).
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;
  server.on('clientError', (_err, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); else socket.destroy(); });

  return {
    server, assets,
    start: () => new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => { server.off('error', reject); resolve(server.address()); });
    }),
    stop: (graceMs = 10_000) => new Promise((resolve) => {
      shuttingDown = true;
      const force = setTimeout(() => server.closeAllConnections(), graceMs); force.unref();
      server.close(() => { clearTimeout(force); resolve(); });
      server.closeIdleConnections();
    }),
  };
}

// Run directly: `node server/index.mjs`. In production invoke node itself (as render.yaml does) rather than `npm start`: npm does not
// forward SIGTERM to its child, so the graceful shutdown below would never run.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number.parseInt(process.env.PORT ?? '10000', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error(`Invalid PORT "${process.env.PORT}"`); process.exit(1); }
  const host = process.env.HOST || '0.0.0.0';
  let app;
  try { app = createApp({ distDir: process.env.DIST_DIR, port, host }); } catch (err) { console.error(`Cannot start: ${err.message}`); process.exit(1); }
  app.start().then((addr) => console.log(`Sic Bo Simulator ${pkg.version} listening on http://${addr.address}:${addr.port} (${process.env.NODE_ENV ?? 'development'}), ${app.assets.size} files in memory`))
    .catch((err) => { console.error(`Cannot listen on ${host}:${port}: ${err.message}`); process.exit(1); });

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return; closing = true;
    console.log(`${signal} received: draining connections`);
    app.stop().then(() => { console.log('Shut down cleanly'); process.exit(0); });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  // Crash loudly and let the platform restart the instance rather than limp on in an unknown state.
  process.on('uncaughtException', (err) => { console.error('uncaughtException', err); process.exit(1); });
  process.on('unhandledRejection', (err) => { console.error('unhandledRejection', err); process.exit(1); });
}
