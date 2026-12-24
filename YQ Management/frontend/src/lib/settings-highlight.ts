import { SETTINGS_SEARCH_ITEMS } from './settings-search';

const HIGHLIGHT_CLASSES = [
  'ring-2',
  'ring-primary',
  'ring-offset-2',
  'ring-offset-canvas',
  'transition-shadow',
  'duration-300',
];

function normText(s: string | null | undefined): string {
  return (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The card around it, unless that is taller than the screen: then the line itself. */
function cardOf(el: HTMLElement): HTMLElement {
  const card = el.closest<HTMLElement>('[class*="rounded-xl"]');
  return card && card.offsetHeight < window.innerHeight * 0.7 ? card : el;
}

function findTargetElement(root: Element, highlightId: string): HTMLElement | null {
  const explicit = root.querySelector<HTMLElement>(`[data-setting-id="${CSS.escape(highlightId)}"]`);
  if (explicit) return explicit;

  const entry = SETTINGS_SEARCH_ITEMS.find((i) => i.id === highlightId);
  const needle = normText(entry?.targetLabel || entry?.title || highlightId.replace(/-/g, ' '));
  if (!needle) return null;

  // 1. Exact/substring match on accessible labels (switches, selects, buttons)
  const ariaEls = root.querySelectorAll<HTMLElement>('[aria-label]');
  for (const el of ariaEls) {
    const label = normText(el.getAttribute('aria-label'));
    if (label === needle || label.includes(needle)) {
      return (
        el.closest<HTMLElement>('[class*="rounded-lg"], [class*="rounded-xl"], tr') || el
      );
    }
  }

  // 2. Field <label> match -> return wrapping Field/row container
  const labels = root.querySelectorAll<HTMLElement>('label');
  for (const lbl of labels) {
    const txt = normText(lbl.textContent);
    if (txt === needle || txt.startsWith(needle)) {
      const row = lbl.closest<HTMLElement>('[class*="rounded-lg"]');
      return row || lbl.parentElement || lbl;
    }
  }

  // 3. Section headings (h2, h3, h4) -> highlight card or section container
  const headings = root.querySelectorAll<HTMLElement>('h2, h3, h4');
  for (const h of headings) {
    const txt = normText(h.textContent);
    if (txt === needle || txt.includes(needle)) return cardOf(h);
  }

  // 4. A row in a card, named by a plain line of text
  for (const line of root.querySelectorAll<HTMLElement>('p')) {
    if (normText(line.textContent) === needle) return cardOf(line);
  }

  return null;
}

/**
 * Finds and spotlights a target setting inside `main`, waiting briefly for async data/tabs to mount.
 * Returns a cleanup callback to cancel pending observers/timers.
 */
export function spotlightSettingById(highlightId: string): () => void {
  if (typeof document === 'undefined' || !highlightId) return () => {};

  let cancelled = false;
  let clearHighlightTimer: number | null = null;
  let retryInterval: number | null = null;
  let maxWaitTimer: number | null = null;
  let observer: MutationObserver | null = null;
  let settleTimer: number | null = null;
  let activeEl: HTMLElement | null = null;

  const cleanup = () => {
    cancelled = true;
    observer?.disconnect();
    if (retryInterval !== null) window.clearInterval(retryInterval);
    if (maxWaitTimer !== null) window.clearTimeout(maxWaitTimer);
    if (clearHighlightTimer !== null) window.clearTimeout(clearHighlightTimer);
    if (settleTimer !== null) window.clearTimeout(settleTimer);
    if (activeEl) {
      activeEl.classList.remove(...HIGHLIGHT_CLASSES);
      activeEl = null;
    }
  };

  const tryLocate = (): boolean => {
    if (cancelled) return true;
    const root = document.querySelector('main') || document.body;
    const el = findTargetElement(root, highlightId);
    if (!el) return false;

    observer?.disconnect();
    if (retryInterval !== null) window.clearInterval(retryInterval);
    if (maxWaitTimer !== null) window.clearTimeout(maxWaitTimer);

    activeEl = el;
    const show = () => el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    show();
    // What loads above it later pushes it away again.
    settleTimer = window.setTimeout(show, 900);
    el.classList.add(...HIGHLIGHT_CLASSES);

    clearHighlightTimer = window.setTimeout(() => {
      el.classList.remove(...HIGHLIGHT_CLASSES);
      if (activeEl === el) activeEl = null;
    }, 2400);

    return true;
  };

  // Defer 1 frame so Next.js/tab swaps settle before inspecting DOM
  const raf = window.requestAnimationFrame(() => {
    if (tryLocate()) return;

    const root = document.querySelector('main') || document.body;
    observer = new MutationObserver(() => {
      tryLocate();
    });
    observer.observe(root, { childList: true, subtree: true });

    retryInterval = window.setInterval(() => {
      tryLocate();
    }, 180);

    maxWaitTimer = window.setTimeout(() => {
      observer?.disconnect();
      if (retryInterval !== null) window.clearInterval(retryInterval);
    }, 2500);
  });

  return () => {
    window.cancelAnimationFrame(raf);
    cleanup();
  };
}
