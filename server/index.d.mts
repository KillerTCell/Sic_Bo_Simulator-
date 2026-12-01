import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Asset { body: Buffer; type: string; etag: string; gzip: Buffer | null; br: Buffer | null; cache: string }
export function loadAssets(dir: string): Map<string, Asset>;
export interface AppOptions { distDir?: string; port?: number; host?: string; log?: (line: string) => void }
export function createApp(options?: AppOptions): {
  server: Server;
  assets: Map<string, Asset>;
  start(): Promise<AddressInfo>;
  stop(graceMs?: number): Promise<void>;
};
