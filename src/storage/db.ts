/**
 * Local persistence (IndexedDB). Everything stays in the user's browser: no server, no accounts, no network.
 * See ARCHITECTURE.md for the documented migration path to SQLite/PostgreSQL behind an HTTP API.
 */
export const STORES = ['sessions', 'datasets', 'manual', 'strategies', 'backtests', 'kv'] as const;
export type StoreName = (typeof STORES)[number];

const DB_NAME = 'sicbo-simulator';
const DB_VERSION = 1;
let conn: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (conn) return conn;
  conn = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, s === 'kv' ? undefined : { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { conn = null; reject(req.error ?? new Error('IndexedDB unavailable')); };
  });
  return conn;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const db = {
  put: <T extends { id: string }>(store: Exclude<StoreName, 'kv'>, value: T) => run(store, 'readwrite', (s) => s.put(value)).then(() => undefined),
  getAll: <T>(store: Exclude<StoreName, 'kv'>) => run<T[]>(store, 'readonly', (s) => s.getAll()),
  del: (store: Exclude<StoreName, 'kv'>, id: string) => run(store, 'readwrite', (s) => s.delete(id)).then(() => undefined),
  kvGet: <T>(key: string) => run<T | undefined>('kv', 'readonly', (s) => s.get(key)),
  kvSet: (key: string, value: unknown) => run('kv', 'readwrite', (s) => s.put(value, key)).then(() => undefined),
  kvDel: (key: string) => run('kv', 'readwrite', (s) => s.delete(key)).then(() => undefined),
};

export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type PersistenceState = 'persistent' | 'best-effort' | 'unsupported';

/** Whether the browser has promised not to evict this site's data under storage pressure. */
export async function persistenceState(): Promise<PersistenceState> {
  if (!navigator.storage?.persisted) return 'unsupported';
  try { return (await navigator.storage.persisted()) ? 'persistent' : 'best-effort'; } catch { return 'unsupported'; }
}

/** Asks the browser to keep the data (some browsers prompt the user, so call this only from a user action). */
export async function requestPersistence(): Promise<PersistenceState> {
  if (!navigator.storage?.persist) return 'unsupported';
  try { await navigator.storage.persist(); } catch { /* best effort */ }
  return persistenceState();
}
