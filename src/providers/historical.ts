import { isValidDice } from '../engine/core';
import type { Dice } from '../engine/types';

export interface HistoricalRecord {
  roundId: string;
  timestamp: string;
  casino: string;
  gameProfile: string;
  table: string;
  dice: Dice;
  dataSource: string;
  /** 1-based position in the imported file (original sequence preserved). */
  seq: number;
}

export interface ImportIssue {
  line: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface ImportResult {
  records: HistoricalRecord[];
  issues: ImportIssue[];
  rowsRead: number;
  rowsRejected: number;
  duplicatesRemoved: number;
}

export const REQUIRED_FIELDS = ['roundId', 'timestamp', 'casino', 'gameProfile', 'dice1', 'dice2', 'dice3', 'dataSource'] as const;

const ALIASES: Record<string, string> = {
  roundid: 'roundId', round_id: 'roundId', round: 'roundId', id: 'roundId',
  timestamp: 'timestamp', time: 'timestamp', datetime: 'timestamp', date: 'timestamp',
  casino: 'casino', venue: 'casino',
  gameprofile: 'gameProfile', game_profile: 'gameProfile', game: 'gameProfile', profile: 'gameProfile',
  table: 'table', tableid: 'table', table_id: 'table', tableidentifier: 'table',
  dice1: 'dice1', die1: 'dice1', d1: 'dice1', dice_1: 'dice1',
  dice2: 'dice2', die2: 'dice2', d2: 'dice2', dice_2: 'dice2',
  dice3: 'dice3', die3: 'dice3', d3: 'dice3', dice_3: 'dice3',
  datasource: 'dataSource', data_source: 'dataSource', source: 'dataSource',
};

/** RFC-4180-ish CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

type RawRow = Record<string, unknown>;

function normaliseRow(raw: RawRow): RawRow {
  const out: RawRow = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = ALIASES[k.trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? ALIASES[k.trim().toLowerCase().replace(/[\s_-]+/g, '')];
    if (key) out[key] = v;
  }
  // allow dice as array / "1-2-3" in a single "dice" field of JSON rows
  const dice = raw['dice'] ?? raw['Dice'] ?? raw['result'];
  if (Array.isArray(dice) && dice.length === 3) { out['dice1'] = dice[0]; out['dice2'] = dice[1]; out['dice3'] = dice[2]; }
  return out;
}

function validateRows(rows: RawRow[], lineOf: (i: number) => number): ImportResult {
  const issues: ImportIssue[] = [];
  const records: HistoricalRecord[] = [];
  const seenIds = new Map<string, number>();
  const seenFull = new Set<string>();
  let rejected = 0, dups = 0;
  let prevTs = -Infinity;
  rows.forEach((r0, i) => {
    const line = lineOf(i);
    const r = normaliseRow(r0);
    const missing = REQUIRED_FIELDS.filter((f) => r[f] === undefined || String(r[f]).trim() === '');
    if (missing.length) { issues.push({ line, severity: 'error', message: `Missing required field(s): ${missing.join(', ')}` }); rejected++; return; }
    const dv = [r['dice1'], r['dice2'], r['dice3']].map((x) => (typeof x === 'number' ? x : /^\d+$/.test(String(x).trim()) ? Number(String(x).trim()) : NaN));
    if (!isValidDice(dv)) { issues.push({ line, severity: 'error', message: `Invalid dice values (${dv.join(',')}): each die must be an integer 1–6` }); rejected++; return; }
    const ts = Date.parse(String(r['timestamp']));
    if (Number.isNaN(ts)) { issues.push({ line, severity: 'error', message: `Malformed timestamp "${String(r['timestamp'])}" (expected ISO 8601)` }); rejected++; return; }
    const roundId = String(r['roundId']).trim();
    const fullKey = `${roundId}|${dv.join('')}|${ts}`;
    if (seenFull.has(fullKey)) { issues.push({ line, severity: 'warning', message: `Exact duplicate of an earlier row (round ${roundId}); removed` }); dups++; return; }
    if (seenIds.has(roundId)) { issues.push({ line, severity: 'error', message: `Round ID "${roundId}" repeats line ${seenIds.get(roundId)} with different data; rejected` }); rejected++; return; }
    if (ts < prevTs) issues.push({ line, severity: 'warning', message: 'Timestamp is earlier than the previous row; original file order is preserved' });
    prevTs = Math.max(prevTs, ts);
    seenIds.set(roundId, line); seenFull.add(fullKey);
    records.push({
      roundId, timestamp: new Date(ts).toISOString(), casino: String(r['casino']).trim(), gameProfile: String(r['gameProfile']).trim(),
      table: String(r['table'] ?? '').trim(), dice: dv, dataSource: String(r['dataSource']).trim(), seq: records.length + 1,
    });
  });
  if (records.length === 0 && rows.length > 0) issues.push({ line: 0, severity: 'error', message: 'No valid records were found.' });
  return { records, issues, rowsRead: rows.length, rowsRejected: rejected, duplicatesRemoved: dups };
}

export function parseHistoricalCsv(text: string): ImportResult {
  const rows = parseCsvText(text);
  if (rows.length < 2) return { records: [], issues: [{ line: 0, severity: 'error', message: 'CSV needs a header row and at least one data row.' }], rowsRead: 0, rowsRejected: 0, duplicatesRemoved: 0 };
  const header = rows[0]!;
  const objs: RawRow[] = rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
  const res = validateRows(objs, (i) => i + 2);
  const known = new Set(header.map((h) => ALIASES[h.trim().toLowerCase().replace(/[\s_-]+/g, '')] ?? ALIASES[h.trim().toLowerCase().replace(/[\s-]+/g, '_')]));
  const miss = REQUIRED_FIELDS.filter((f) => !known.has(f));
  if (miss.length) res.issues.unshift({ line: 1, severity: 'error', message: `Header lacks required column(s): ${miss.join(', ')}` });
  return res;
}

export function parseHistoricalJson(text: string): ImportResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch (e) {
    return { records: [], issues: [{ line: 0, severity: 'error', message: `Invalid JSON: ${(e as Error).message}` }], rowsRead: 0, rowsRejected: 0, duplicatesRemoved: 0 };
  }
  const arr = Array.isArray(data) ? data : (data as { records?: unknown })?.records;
  if (!Array.isArray(arr)) return { records: [], issues: [{ line: 0, severity: 'error', message: 'JSON must be an array of records or {"records": [...]}.' }], rowsRead: 0, rowsRejected: 0, duplicatesRemoved: 0 };
  const objs = arr.map((x) => (x && typeof x === 'object' ? (x as RawRow) : {}));
  return validateRows(objs, (i) => i + 1);
}

export function parseHistorical(fileName: string, text: string): ImportResult {
  return /\.json$/i.test(fileName) || text.trimStart().startsWith('[') || text.trimStart().startsWith('{') ? parseHistoricalJson(text) : parseHistoricalCsv(text);
}

export const CSV_TEMPLATE = 'roundId,timestamp,casino,gameProfile,table,dice1,dice2,dice3,dataSource\nEXAMPLE-0001,2026-01-01T12:00:00Z,Example Casino,Example profile,T1,1,4,6,user observation\n';
