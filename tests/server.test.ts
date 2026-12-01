import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createApp, loadAssets } from '../server/index.mjs';

// A throw-away dist folder, so these tests do not depend on a prior build.
const dist = mkdtempSync(join(tmpdir(), 'sicbo-dist-'));
const big = 'console.log("x");\n'.repeat(200);
mkdirSync(join(dist, 'assets'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Sic Bo</title><div id="root"></div>');
writeFileSync(join(dist, 'assets', 'index-abc123.js'), big);
writeFileSync(join(dist, 'assets', 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));

const logs: string[] = [];
const app = createApp({ distDir: dist, port: 0, host: '127.0.0.1', log: (l) => logs.push(l) });
let port = 0;

type Res = { status: number; headers: Record<string, string | string[] | undefined>; body: Buffer };
const get = (path: string, opts: { method?: string; headers?: Record<string, string> } = {}) => new Promise<Res>((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers: opts.headers }, (res) => {
    const chunks: Buffer[] = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
  });
  req.on('error', reject); req.end();
});

beforeAll(async () => { port = (await app.start()).port; });
afterAll(async () => { await app.stop(500); rmSync(dist, { recursive: true, force: true }); });

describe('production server', () => {
  it('starts with no environment configuration and no API credentials', () => {
    expect(port).toBeGreaterThan(0);
    expect(app.assets.has('/index.html')).toBe(true);
  });

  it('GET /health is fast, healthy, JSON, uncached and exposes nothing sensitive', async () => {
    const t0 = performance.now();
    const r = await get('/health');
    expect(performance.now() - t0).toBeLessThan(500);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/json');
    expect(r.headers['cache-control']).toBe('no-store');
    const j = JSON.parse(r.body.toString());
    expect(j).toMatchObject({ status: 'ok', service: 'sic-bo-simulator', mode: 'virtual-money-simulation', liveApi: 'not-configured' });
    expect(Object.keys(j).sort()).toEqual(['liveApi', 'mode', 'service', 'status', 'uptimeSeconds', 'version']);
    expect(JSON.stringify(j)).not.toMatch(/key|secret|token|password|C:\\|\/home\//i);
    expect((await get('/health', { method: 'HEAD' })).status).toBe(200);
  });

  it('serves the app shell with revalidation and the security headers', async () => {
    for (const p of ['/', '/index.html']) {
      const r = await get(p);
      expect(r.status).toBe(200);
      expect(r.headers['content-type']).toContain('text/html');
      expect(r.headers['cache-control']).toBe('no-cache');
      expect(r.headers['content-security-policy']).toContain("default-src 'none'");
      expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['x-frame-options']).toBe('DENY');
      expect(r.headers['referrer-policy']).toBe('no-referrer');
    }
  });

  it('hashed assets are cached for a year and compressed on request', async () => {
    const plain = await get('/assets/index-abc123.js');
    expect(plain.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(plain.headers['content-type']).toContain('text/javascript');
    expect(plain.body.toString()).toBe(big);
    const gz = await get('/assets/index-abc123.js', { headers: { 'Accept-Encoding': 'gzip' } });
    expect(gz.headers['content-encoding']).toBe('gzip'); expect(gz.headers.vary).toBe('Accept-Encoding');
    expect(gunzipSync(gz.body).toString()).toBe(big);
    expect(gz.body.length).toBeLessThan(plain.body.length / 5);
    const br = await get('/assets/index-abc123.js', { headers: { 'Accept-Encoding': 'br, gzip' } });
    expect(br.headers['content-encoding']).toBe('br');
    expect((await get('/assets/logo.png', { headers: { 'Accept-Encoding': 'gzip' } })).headers['content-encoding']).toBeUndefined();
  });

  it('supports conditional requests (ETag / 304)', async () => {
    const first = await get('/assets/index-abc123.js');
    const again = await get('/assets/index-abc123.js', { headers: { 'If-None-Match': String(first.headers.etag) } });
    expect(again.status).toBe(304); expect(again.body.length).toBe(0);
  });

  it('refresh and deep links: extension-less unknown paths return the app shell; missing files are 404', async () => {
    const deep = await get('/rules/anything');
    expect(deep.status).toBe(200); expect(deep.body.toString()).toContain('<div id="root">');
    const missing = await get('/assets/missing-file.js');
    expect(missing.status).toBe(404); expect(missing.headers['cache-control']).toBe('no-store');
    expect(missing.body.toString()).toBe('Not Found');
  });

  it('only GET and HEAD are allowed', async () => {
    const r = await get('/', { method: 'POST' });
    expect(r.status).toBe(405); expect(r.headers.allow).toBe('GET, HEAD');
  });

  it('cannot be tricked into reading outside dist (traversal, encoded, malformed)', async () => {
    for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/assets/../../package.json', '/%2e%2e%2f%2e%2e%2fetc%2fpasswd']) {
      const r = await get(p);
      expect(r.body.toString(), p).not.toMatch(/"name"|root:/);
    }
    expect((await get('/%E0%A4%A')).status).toBe(400);                  // malformed percent-encoding
    expect((await get('/package.json')).status).toBe(404);              // exists in the repo, not in dist
  });

  it('logs requests but not health probes, and never logs headers or bodies', () => {
    expect(logs.some((l) => l.includes('GET / 200'))).toBe(true);
    expect(logs.some((l) => l.includes('/health'))).toBe(false);
  });

  it('refuses to start without a build, with a clear message', () => {
    expect(() => loadAssets(join(dist, 'assets'))).toThrow(/index\.html not found.*npm run build/);
  });
});

describe('graceful shutdown', () => {
  it('stops accepting connections after stop()', async () => {
    const d = createApp({ distDir: dist, port: 0, host: '127.0.0.1', log: () => undefined });
    const p = (await d.start()).port;
    const probe = () => new Promise<number>((resolve) => { const r = request({ host: '127.0.0.1', port: p, path: '/health', agent: false, headers: { Connection: 'close' } }, (res) => { res.resume(); resolve(res.statusCode!); }); r.on('error', () => resolve(0)); r.end(); });
    expect(await probe()).toBe(200);
    const stopped = d.stop(500);
    await stopped;
    expect(await probe()).toBe(0);      // listener closed: connection refused
  });
});
