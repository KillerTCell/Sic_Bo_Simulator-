import { useEffect, useRef, useState } from 'react';
import { formatAUD, parseDollarsToCents } from '../engine/money';
import { useApp } from './store';

/**
 * Timing, display and limit options. One component used by the session set-up screen and the Settings page, so both always
 * agree. Every option takes effect immediately and is stored in this browser.
 */
export function SessionOptions({ shooterEnabled, minBetCents }: { shooterEnabled: boolean; minBetCents: number }) {
  const { settings, setSettings } = useApp();
  const [capText, setCapText] = useState(settings.maxRoundTotalCents === null ? '' : String(settings.maxRoundTotalCents / 100));
  const edited = useRef(false);   // never write a value the user has not typed (e.g. a blank field before stored settings have loaded)
  const blank = capText.trim() === '';
  const capCents = blank ? null : parseDollarsToCents(capText);
  const capInvalid = !blank && (capCents === null || capCents < minBetCents);
  // Commit only valid values so the engine never sees a half-typed number.
  useEffect(() => {
    if (!edited.current || capInvalid) return;
    if (capCents !== settings.maxRoundTotalCents) setSettings({ maxRoundTotalCents: capCents });
  }, [capInvalid, capCents, settings.maxRoundTotalCents, setSettings]);

  return (
    <>
      <div className="grid fit-240">
        <label className="inline"><input type="checkbox" data-testid="opt-countdown" checked={settings.countdownEnabled} onChange={(e) => setSettings({ countdownEnabled: e.target.checked })} /> Betting countdown (off by default)</label>
        <label>Countdown length (seconds)<input aria-label="Countdown seconds" data-testid="opt-countdown-seconds" inputMode="numeric" disabled={!settings.countdownEnabled} value={settings.countdownSeconds} onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (Number.isFinite(n) && n >= 1 && n <= 600) setSettings({ countdownSeconds: n }); }} /></label>
        {shooterEnabled && <label className="inline"><input type="checkbox" data-testid="opt-autoshoot" checked={settings.autoShoot} onChange={(e) => setSettings({ autoShoot: e.target.checked })} /> Roll immediately (skip the shooter step)</label>}
        <label className="inline"><input type="checkbox" data-testid="opt-keep-losing" checked={settings.keepLosingChips} onChange={(e) => setSettings({ keepLosingChips: e.target.checked })} /> Keep losing wagers on the layout after settlement</label>
        <label>Max total wager per round (A$, blank = none)<input aria-label="Max total wager per round" data-testid="opt-round-cap" inputMode="decimal" value={capText} aria-invalid={capInvalid} onChange={(e) => { edited.current = true; setCapText(e.target.value); }} /></label>
      </div>
      {capInvalid && <p className="banner err small" role="alert">Maximum total wager per round must be a dollar amount of at least the minimum wager ({formatAUD(minBetCents)}), or blank for none.</p>}
      <p className="small muted">The betting-window length is not published for the Star venues (E070); the countdown length is yours to set and is unverified. Terminals must display a countdown (Sch 16 s5(4)); when it expires with chips down, the round plays. It is off by default to avoid pressure.</p>
    </>
  );
}
