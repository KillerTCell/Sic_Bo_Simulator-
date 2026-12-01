# Responsive changelog

Checkpoint before the work: git tag `pre-responsive-refinement` (restore with `git checkout pre-responsive-refinement`). The work is one local commit on top of it; nothing was pushed.

## Preserved (unchanged)

Verified rules and payouts, the settlement engine, the exact solver, the RNG, the Strategy Lab and analytics logic, session storage, data importers, the Render configuration and the visual identity (palette, gold/ivory/navy, shapes, type). No game mechanic or number changed; the suite proves settlement still equals the independent oracle at every tested screen size.

## Added

**Shell**
- Compact mobile/tablet header: app identity, selected game profile, data-source tag (SIM / HIST / MANUAL), virtual balance, Menu button. The balance and tag come from the active session.
- One navigation element that is inline on wide screens and a menu below 1180px; closes on navigation, on Escape and when the scrim is tapped.
- **Settings page** (route `#/settings`) with the play options (countdown, roll-immediately, keep losing wagers, round cap) and the storage notice. The options live in one shared component, also used by the set-up screen.
- Fluid root type size (15px → 18px on very large monitors), content width capped, safe-area insets, `100dvh`, `viewport-fit=cover`.

**Play page**
- Rebuilt as named regions on one grid: meters, dice stage, board, dock (message board, chips, Confirm/Undo/Clear), secondary actions, notes, side cards. The same markup is arranged per screen: two columns ≥ 1000px; one column with a **sticky bottom dock** below 900px; a **board-plus-rail landscape layout** on short landscape screens; compact cells on screens under 820px high.
- Board sizing by **container queries** (board width, not screen width): terminal layout, medium reflow, phone layout.
- Press-and-hold removes one chip on touch screens (right-click and Delete still work; Undo and Clear unchanged); updated on-screen hint.
- Dice are brought into view after Confirm if they were off-screen; the manual-result form scrolls into view.
- Larger, readable dice at every size (pips scale with the die).

**Charts and tables**
- Charts measure their container and draw at real pixel size (11.5px text), thin their labels, resize with the window, answer a tap/click with a readout and offer "Show values as a table".
- Every table sits in a contained horizontal scroller with edge shadows; wide tables keep their first column visible.
- Strategy Lab: Run / Cancel / progress bar stay at the bottom of the settings card on phones and lift above the on-screen keyboard (visual-viewport based).

**Accessibility and touch**
- Controls are at least 44×44 on touch and narrow layouts; inputs are 16px so iOS does not zoom; minimum text 11px everywhere; touch highlight and press feedback; no interaction relies on hover.

## Changed

- Credit meter label shortened to "Credit (virtual)".
- Storage notice shows one line with the detail in an expandable section.
- Board hint and limits line moved below the controls so chips and actions stay together on short screens.
- Viewport meta: removed the unsupported `interactive-widget` key (WebKit logged a console error for it).
- Playwright: removed the old 5-viewport spec; projects are now `desktop`, `responsive`, `firefox`, `webkit`, `iphone-safari`, `android-chrome`, `ipad`.

## Fixed

R01–R18 in `RESPONSIVE_TEST_REPORT.md` §5, including hidden 75px overflow on phones, collapsed dice pips, a Settings data-loss bug found by the refresh test, and WebKit's console error.

## Tests added (86 new e2e tests; 176 unit tests unchanged)

`responsive-matrix.spec.ts` (15 viewports + audit control + keyboard), `responsive-functional.spec.ts` (7 sizes × 5 flows + rotation + resize), `crossbrowser.spec.ts` (6 tests × 5 browser projects), shared `layout.ts` audit helpers.
