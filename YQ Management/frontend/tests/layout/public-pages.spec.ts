import { test, expect } from '@playwright/test';
import { INDUSTRY_PACKS } from '../../src/content/industries';

const PAGES = [
  '/', '/features', '/pricing', '/demo', '/book-demo', '/about', '/contact', '/blog', '/docs',
  '/trust', '/login', '/register', ...INDUSTRY_PACKS.map((p) => `/for/${p.slug}`),
];
const WIDTHS = [320, 390, 768, 1024, 1280, 1333, 1536, 1920, 2560];

/**
 * Text that runs past the screen or past a parent that clips it. The page itself
 * clips sideways overflow, so comparing scrollWidth with the window finds nothing.
 */
function cutOffText(): string[] {
  const found: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    const parent = node.parentElement;
    if (!text || !parent?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;

    let left = 0;
    let right = window.innerWidth;
    let meant = false; // a scroller, an ellipsis or screen-reader text
    for (let el: HTMLElement | null = parent; el && el !== document.documentElement; el = el.parentElement) {
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const scrolls = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
      if (r.width <= 1 || scrolls || style.textOverflow === 'ellipsis') {
        meant = true;
        break;
      }
      if (/hidden|clip/.test(style.overflowX)) {
        left = Math.max(left, r.left);
        right = Math.min(right, r.right);
      }
      if (style.position === 'fixed') break;
    }
    if (!meant && (box.right > right + 2 || box.left < left - 2)) {
      found.push(`"${text.slice(0, 40)}" spans ${Math.round(box.left)} to ${Math.round(box.right)}, room is ${Math.round(left)} to ${Math.round(right)}`);
    }
  }
  return found;
}

// Animations stay on: some rules only apply then, and that is what visitors see.
test.use({ contextOptions: { reducedMotion: 'no-preference' } });

for (const path of PAGES) {
  test(`${path} cuts off no text at any width`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('qmova_cookie_consent', '{"essential":true}'));
    await page.goto(path, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: Math.min(1200, Math.max(640, Math.round(width * 0.58))) });
      await expect.poll(() => page.evaluate(cutOffText), { message: `${path} at ${width}px`, timeout: 4000 }).toEqual([]);
    }
  });
}

test('the home headline and buttons sit inside the first screen', async ({ page }) => {
  for (const [width, height] of [[1333, 760], [1366, 650], [1536, 864], [1920, 1080], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/', { waitUntil: 'load' });
    for (const target of [page.locator('h1'), page.getByRole('link', { name: 'Try the demo' }).first()]) {
      const box = (await target.boundingBox())!;
      expect(box.x, `${width}px`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(width);
      expect(box.y + box.height, `${width}px`).toBeLessThanOrEqual(height);
    }
  }
});
