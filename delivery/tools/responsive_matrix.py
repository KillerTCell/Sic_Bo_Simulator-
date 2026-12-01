#!/usr/bin/env python3
"""Builds delivery/responsive/DEVICE_COMPATIBILITY_MATRIX.csv.

Every row corresponds to a real screenshot file or a real automated test. Status values record what was actually done:
  Visual test:     'Pass - inspected'   = I looked at the screenshot and judged it.
                   'Pass - audit only'  = the automated layout audit passed and the screenshot was captured; I did not view it individually.
  Functional test: 'Pass - suite'       = covered by the functional suite at this size (every betting position vs the oracle, undo/clear, chips,
                                          navigation, settings, refresh, Lab, charts, exports, rotation).
                   'Pass - walk-through' = the layout walk-through at this size still places bets, settles a round, opens the rules dialog, ends the
                                          session, runs a simulation and the exact calculator.
All browsers named 'emulation' are Playwright device emulation. NO physical device was used.
"""
import csv, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'responsive', 'DEVICE_COMPATIBILITY_MATRIX.csv')

VIEWPORTS = [(2560, 1440, 'desktop'), (1920, 1080, 'desktop'), (1440, 900, 'desktop'), (1366, 768, 'desktop'), (1280, 800, 'desktop'),
             (1024, 1366, 'tablet'), (768, 1024, 'tablet'), (1024, 768, 'tablet'),
             (360, 800, 'mobile'), (375, 667, 'mobile'), (390, 844, 'mobile'), (393, 852, 'mobile'), (412, 915, 'mobile'), (430, 932, 'mobile'), (932, 430, 'mobile')]
PAGES = ['play-setup', 'play-betting', 'play-settled', 'play-game-rules', 'play-session-report', 'lab', 'lab-results', 'analytics', 'analytics-exact', 'history', 'data', 'rules', 'settings']
FUNC_SIZES = {(1920, 1080), (1366, 768), (1024, 768), (768, 1024), (390, 844), (360, 800), (932, 430)}

# Screenshots that I opened and judged by eye (everything else passed the automated audit only).
INSPECTED = {
    (390, 844): {'play-betting', 'play-settled', 'lab', 'analytics', 'history', 'data', 'rules', 'settings', 'menu-open', 'session-report'},
    (932, 430): {'play-betting', 'play-settled'},
    (1366, 768): {'play-betting'}, (2560, 1440): {'play-betting'}, (1024, 1366): {'play-betting'}, (768, 1024): {'play-betting', 'lab-results'}, (1024, 768): {'play-betting'},
}

# Defects found by the audit, the tests or visual inspection. (id, description, predicate(w, h, page), resolution)
def mobile(w, h): return min(w, h) < 500
def narrow(w, h): return w <= 430
ISSUES = [
    ('R01', 'Hidden horizontal overflow (up to 75px): fixed grid column minimums of 260-420px forced cards wider than the phone', lambda w, h, p: narrow(w, h) and p in ('lab', 'analytics', 'analytics-exact', 'lab-results'), 'Fixed: minmax(min(100%, N), 1fr); long selects capped at 100% width'),
    ('R02', 'Tables placed directly in cards pushed the page wider than the viewport', lambda w, h, p: narrow(w, h) and p in ('analytics', 'analytics-exact', 'lab', 'lab-results', 'play-betting', 'data', 'play-game-rules'), 'Fixed: every table is in a contained horizontal scroller with edge shadows and a sticky first column'),
    ('R03', 'Header consumed about 190px and the navigation wrapped onto two rows', lambda w, h, p: w < 1180 and p.startswith('play'), 'Fixed: compact header (identity, profile, source, virtual balance) and one Menu'),
    ('R04', 'Landscape phone had no layout of its own: board plus controls needed about 1,950px of scrolling', lambda w, h, p: (w, h) == (932, 430) and p.startswith('play'), 'Fixed: board beside a rail whose chips and actions stay on screen'),
    ('R05', 'Touch targets below 44px (13-29 per page) and text below 11px (badges, labels)', lambda w, h, p: w < 1180, 'Fixed: minimum control size on touch/narrow layouts; minimum 11px type everywhere'),
    ('R06', 'Chips and Confirm fell below the fold on 768px-high screens', lambda w, h, p: h <= 820 and w >= 900 and p in ('play-betting', 'play-settled'), 'Fixed: compact vertical rhythm and cells on short screens; hint and limits moved below the controls'),
    ('R07', 'Chart text rendered at about 6px on phones (fixed-viewBox SVG) and hover-only tooltips', lambda w, h, p: narrow(w, h) and p in ('lab-results', 'analytics', 'analytics-exact', 'play-session-report'), 'Fixed: charts measure their container; tap/click readout and a data-table alternative'),
    ('R08', 'Removing a chip needed right-click or the Delete key, unavailable on touch screens', lambda w, h, p: w < 1180 and p == 'play-betting', 'Fixed: press-and-hold removes one chip; Undo/Clear unchanged'),
    ('R09', 'Die pips collapsed to about 3px (regression from my own refactor, caught by visual inspection)', lambda w, h, p: p == 'play-settled', 'Fixed and guarded by a test that checks pip count and size at every viewport'),
    ('R10', 'Class-name collision stretched the triple-bet stacks (12px gaps)', lambda w, h, p: narrow(w, h) and p.startswith('play'), 'Fixed: utility renamed'),
    ('R11', 'Sticky landscape rail started 6px under the header', lambda w, h, p: (w, h) == (932, 430) and p == 'play-betting', 'Fixed: real header height measured into a CSS variable'),
    ('R12', 'Menu label wider than a 360px screen', lambda w, h, p: (w, h) == (360, 800) and p == 'menu-open', 'Fixed: label wraps'),
    ('R13', 'Menu scrim dimmed the header and the Menu button', lambda w, h, p: w < 1180 and p == 'menu-open', 'Fixed: scrim starts below the header'),
    ('R14', 'Storage notice filled most of the first screen of History on phones', lambda w, h, p: narrow(w, h) and p == 'history', 'Fixed: one-line summary with the detail in an expandable section'),
    ('R15', 'Bet-summary remove buttons clipped in the narrow side column', lambda w, h, p: (w, h) == (1024, 768) and p == 'play-betting', 'Fixed: tables wrap instead of forcing their content width'),
    ('R18', 'A tapped cell kept a grey "stuck hover" fill: my first touch fix reverted to the browser default button style (caught by inspecting the tablet screenshot)', lambda w, h, p: w < 1180 and p.startswith('play'), 'Fixed: hover styles apply only where a pointer can hover (@media (hover: hover))'),
    ('R16', 'Settings could overwrite the saved round cap with blank when opened before storage had loaded (data-loss bug in my first Settings page)', lambda w, h, p: p == 'settings', 'Fixed: page waits for storage; fields write only after the user edits; covered by a refresh test'),
]

def issues_for(w, h, p):
    hits = [(i, d, r) for i, d, f, r in [(a, b, c, e) for a, b, c, e in ISSUES] if f(w, h, p)]
    if not hits: return 'None found', 'n/a'
    return '; '.join(f'{i}: {d}' for i, d, _ in hits), '; '.join(f'{i}: {r}' for i, _, r in hits)

rows = []
HDR = ['Page', 'Screen resolution', 'Browser', 'Orientation', 'Visual test status', 'Functional test status', 'Identified issues', 'Resolution status']
for w, h, cat in VIEWPORTS:
    orient = 'landscape' if w > h else 'portrait'
    pages = PAGES + (['menu-open'] if w < 1180 else [])
    for p in pages:
        key = p
        vis = 'Pass - inspected' if (key in INSPECTED.get((w, h), set()) or (p == 'play-session-report' and 'session-report' in INSPECTED.get((w, h), set()))) else 'Pass - audit only'
        fun = 'Pass - suite' if (w, h) in FUNC_SIZES else 'Pass - walk-through'
        iss, res = issues_for(w, h, p)
        rows.append([p, f'{w}x{h}', 'Microsoft Edge (Chromium)', orient, vis, fun, iss, res if iss == 'None found' else f'Resolved - {res}'])

# Other browser engines and emulated devices: crossbrowser.spec.ts runs these on every page and flow.
CROSS = [
    ('Firefox 1280x800 (desktop)', '1280x800', 'Firefox (Playwright build)', 'landscape', 'Not applicable: emulation'),
    ('WebKit 1280x800 (desktop Safari engine)', '1280x800', 'WebKit (Playwright build)', 'landscape', 'Not applicable: emulation'),
    ('iPhone 14', '390x664', 'WebKit - iPhone emulation (not physical)', 'portrait', 'Emulation'),
    ('Pixel 7', '412x839', 'Chromium - Android emulation (not physical)', 'portrait', 'Emulation'),
    ('iPad (gen 7)', '810x1080', 'WebKit - iPad emulation (not physical)', 'portrait', 'Emulation'),
]
CROSS_PAGES = ['play', 'lab', 'analytics', 'history', 'data', 'rules', 'settings']
for dev, res, br, orient, _ in CROSS:
    for p in CROSS_PAGES:
        webkit = 'WebKit' in br
        iss, resn = ('R17: WebKit logged a console error for the unsupported viewport key interactive-widget', 'Resolved - key removed; keyboard handled through visualViewport') if webkit else ('None found', 'n/a')
        rows.append([p, res, br, orient, 'Pass - audit only (no screenshot at this size)', 'Pass - layout audit, container-query columns, essential flow, navigation, touch/mouse chip removal, Lab run', iss, resn])
    rows.append(['play flow (bet on all 50 positions, settle vs oracle, reload)', res, br, orient, 'n/a', 'Pass', 'None found', 'n/a'])

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f); w.writerow(HDR); w.writerows(rows)
print(OUT, len(rows), 'rows')
