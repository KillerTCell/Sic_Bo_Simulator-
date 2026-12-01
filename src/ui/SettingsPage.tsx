import { getProfile, isPlayable } from '../rules';
import { SessionOptions } from './SessionOptions';
import { StorageNotice } from './parts';
import { useApp } from './store';

export function SettingsPage() {
  const { settings, session, ready } = useApp();
  const profile = getProfile(session?.profileId ?? settings.profileId);
  const playable = isPlayable(profile) ? profile : null;
  if (!ready) return <div className="empty">Loading…</div>;   // wait for stored settings so no field starts from defaults
  return (
    <div className="vstack">
      <h1>Settings</h1>
      <div className="card" data-testid="settings-options">
        <h2>Play options</h2>
        <p className="small muted">These apply immediately, including to a session in progress, and are stored only in this browser. They never change a verified payout or the mathematics.</p>
        <SessionOptions shooterEnabled={!!playable?.timing.shooter.enabled} minBetCents={playable?.limits.minBetCents ?? 100} />
      </div>
      <div className="card">
        <h2>Game rules and sources</h2>
        <p className="small muted">Every payout, its evidence and its verification status are in the <a href="#/rules">Game Guide</a> (under Research &amp; Verification). During play, the <b>Game Rules</b> button opens the pay table for the current profile.</p>
      </div>
      <StorageNotice />
    </div>
  );
}
