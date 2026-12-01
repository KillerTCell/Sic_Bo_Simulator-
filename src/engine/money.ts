/** All money is integer cents. These helpers only format; they never do arithmetic on floats. */
export function formatAUD(cents: number, opts: { sign?: boolean; virtual?: boolean } = {}): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const s = `A$${Math.floor(abs / 100).toLocaleString('en-AU')}.${String(abs % 100).padStart(2, '0')}`;
  const sign = neg ? '−' : opts.sign && cents > 0 ? '+' : '';
  return `${sign}${s}${opts.virtual ? ' (virtual)' : ''}`;
}

/** Parse "12.50" / "12" into integer cents, or null if invalid. */
export function parseDollarsToCents(text: string): number | null {
  const m = /^\s*(\d{1,9})(?:\.(\d{1,2}))?\s*$/.exec(text);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
}
