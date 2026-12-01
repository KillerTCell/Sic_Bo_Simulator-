import type { Browser, BrowserContext, Page } from '@playwright/test';

export type Category = 'desktop' | 'tablet' | 'mobile';
export interface VP { w: number; h: number; cat: Category; label: string }

/** Every viewport the brief requires. Orientation follows from the dimensions. */
export const VIEWPORTS: VP[] = [
  { w: 2560, h: 1440, cat: 'desktop', label: 'large desktop' },
  { w: 1920, h: 1080, cat: 'desktop', label: 'standard desktop' },
  { w: 1440, h: 900, cat: 'desktop', label: 'laptop' },
  { w: 1366, h: 768, cat: 'desktop', label: 'smaller laptop' },
  { w: 1280, h: 800, cat: 'desktop', label: 'compact desktop' },
  { w: 1024, h: 1366, cat: 'tablet', label: 'large tablet portrait' },
  { w: 768, h: 1024, cat: 'tablet', label: 'standard tablet portrait' },
  { w: 1024, h: 768, cat: 'tablet', label: 'tablet landscape' },
  { w: 360, h: 800, cat: 'mobile', label: 'small Android' },
  { w: 375, h: 667, cat: 'mobile', label: 'smaller iPhone' },
  { w: 390, h: 844, cat: 'mobile', label: 'standard iPhone' },
  { w: 393, h: 852, cat: 'mobile', label: 'modern smartphone' },
  { w: 412, h: 915, cat: 'mobile', label: 'large Android' },
  { w: 430, h: 932, cat: 'mobile', label: 'large iPhone' },
  { w: 932, h: 430, cat: 'mobile', label: 'mobile landscape' },
];

export const isTouch = (v: VP) => v.cat !== 'desktop';
export const isLandscape = (v: VP) => v.w > v.h;
/** Phones in landscape have too little height for the full board without scrolling; their layout is a separate design. */
export const isLandscapePhone = (v: VP) => v.cat === 'mobile' && isLandscape(v);
/** Below this width the navigation is collapsed into the menu button. */
export const hasMenu = (v: VP) => v.w < 1180;

export async function openContext(browser: Browser, v: VP): Promise<BrowserContext> {
  const touch = isTouch(v);
  return browser.newContext({ viewport: { width: v.w, height: v.h }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
}

/** Collects everything that should never happen while using the app. */
export function watchProblems(page: Page): string[] {
  const out: string[] = [];
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') out.push(`console.error: ${m.text()}`); });
  page.on('requestfailed', (r) => out.push(`request failed: ${r.url()} (${r.failure()?.errorText})`));
  page.on('response', (r) => { if (r.status() >= 400) out.push(`HTTP ${r.status()}: ${r.url()}`); });
  return out;
}

/**
 * Layout invariants for the page as currently rendered. Returns human-readable problems (empty = good).
 * Compared against the CONFIGURED viewport width: in mobile emulation the browser silently zooms out to fit overflowing content,
 * so window.innerWidth cannot be trusted to detect overflow.
 */
export async function auditLayout(page: Page, v: VP): Promise<string[]> {
  return page.evaluate(([vw]) => {
    const W = vw as number;
    const issues: string[] = [];
    const vis = (e: Element) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const sw = document.documentElement.scrollWidth;
    if (sw > W + 1) issues.push(`page scrolls horizontally: scrollWidth ${sw} > viewport ${W}`);
    const contained = '.scroll, .xscroll, svg, .modal, .nav-scrim';
    const describe = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.getAttribute('data-testid') ? `[${e.getAttribute('data-testid')}]` : ''}.${String((e as HTMLElement).className || '').split(' ')[0]}`;
    const beyond = [...document.querySelectorAll('body *')].filter((e) => vis(e) && !e.closest(contained) && (e.getBoundingClientRect().right > W + 1 || e.getBoundingClientRect().left < -1));
    if (beyond.length) issues.push(`${beyond.length} element(s) extend past the viewport edge: ${beyond.slice(0, 3).map((e) => `${describe(e)} right=${Math.round(e.getBoundingClientRect().right)}`).join('; ')}`);
    const tiny = [...document.querySelectorAll('body *')].filter((e) => vis(e) && !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim()) && parseFloat(getComputedStyle(e).fontSize) < 11);
    if (tiny.length) issues.push(`${tiny.length} text element(s) smaller than 11px: ${tiny.slice(0, 3).map(describe).join('; ')}`);
    const h1 = document.querySelector('main h1:not(.sr-only)'); const bar = document.querySelector('.topbar');
    if (h1 && bar && vis(h1) && h1.getBoundingClientRect().top < bar.getBoundingClientRect().bottom - 1 && scrollY === 0) issues.push('page heading is hidden under the sticky header');
    return issues;
  }, [v.w]);
}

/** Size of the element in CSS px (null if not rendered). */
export async function sizeOf(page: Page, testId: string) {
  return page.getByTestId(testId).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }).catch(() => null);
}

/** Primary Play controls must be visible, inside the viewport, receive clicks (not covered by another element) and be touch-sized. */
export async function checkPlayControls(page: Page, v: VP): Promise<string[]> {
  const issues: string[] = [];
  const ids = ['confirm', 'undo', 'clear', 'end-session', 'game-rules', 'chip-100', 'chip-500', 'chip-10000'];
  for (const id of ids) {
    const loc = page.getByTestId(id);
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 4000 });
      await loc.click({ trial: true, timeout: 4000 });       // fails if another element would receive the click (overlap) or it is off-screen
    } catch (e) { issues.push(`${id} cannot be clicked: ${(e as Error).message.split('\n')[0]}`); continue; }
    const b = await sizeOf(page, id);
    if (!b) { issues.push(`${id} not rendered`); continue; }
    if (b.left < -0.5 || b.right > v.w + 0.5) issues.push(`${id} outside the viewport horizontally (${Math.round(b.left)}..${Math.round(b.right)})`);
    if (isTouch(v) && (b.h < 43.5 || b.w < 43.5)) issues.push(`${id} touch target ${Math.round(b.w)}x${Math.round(b.h)} is below 44x44`);
  }
  return issues;
}

/** Every betting position must be a comfortable touch target on touch screens. */
export async function checkBoardTargets(page: Page, v: VP): Promise<string[]> {
  if (!isTouch(v)) return [];
  const small = await page.locator('[data-testid^="pos-"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-testid'), w: r.width, h: r.height }; }).filter((b) => b.w < 43.5 || b.h < 43.5));
  return small.length ? [`${small.length} betting position(s) below 44x44: ${small.slice(0, 4).map((b) => `${b.id} ${Math.round(b.w)}x${Math.round(b.h)}`).join(', ')}`] : [];
}

/** Sticky elements (header, dock, rail) must never cover each other. Scrolls to the middle of the page first. */
export async function checkStickyOverlap(page: Page): Promise<string[]> {
  await page.evaluate(() => scrollTo(0, Math.max(0, (document.documentElement.scrollHeight - innerHeight) / 2)));
  await page.waitForTimeout(100);
  return page.evaluate(() => {
    const issues: string[] = [];
    const rect = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); if (s.display === 'contents' || s.display === 'none') return null; const r = e.getBoundingClientRect(); return r.height > 0 ? r : null; };
    const bar = rect('.topbar'), dock = rect('.p-dock'), rail = rect('.p-rail-b');
    if (bar && dock && dock.top < bar.bottom - 1) issues.push(`sticky dock (${Math.round(dock.top)}) overlaps the header (bottom ${Math.round(bar.bottom)})`);
    if (bar && rail && rail.top < bar.bottom - 1) issues.push(`sticky rail (${Math.round(rail.top)}) overlaps the header (bottom ${Math.round(bar.bottom)})`);
    if (bar && dock && dock.bottom > innerHeight + 1) issues.push(`dock extends below the screen (${Math.round(dock.bottom)} > ${innerHeight})`);
    if (dock && dock.height > innerHeight * 0.45) issues.push(`dock covers ${Math.round((dock.height / innerHeight) * 100)}% of the screen`);
    return issues;
  });
}
