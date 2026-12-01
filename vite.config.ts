import { defineConfig } from "vitest/config";
import react from '@vitejs/plugin-react';

// Strict CSP for the production build (the app is fully self-contained: no network, no third-party scripts, no eval).
// Not applied in `vite dev`, whose HMR client needs inline scripts. 'unsafe-inline' is needed for style attributes only.
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'";

export default defineConfig({
  plugins: [
    react(),
    { name: 'inject-csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
  ],
  // Local ports are configurable: `PORT=3000 npm run dev`, or `npm run dev -- --port 3000`. (Production uses server/index.mjs.)
  server: { port: Number(process.env.PORT) || 5173 },
  preview: { port: Number(process.env.PORT) || 4173 },
  worker: { format: 'es' },
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
  },
});
