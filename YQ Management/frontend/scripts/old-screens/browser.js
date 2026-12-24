/**
 * Loaded only by browsers from before 2022 (see _document.tsx): smart TVs,
 * older tablets. Adds what they miss, before the page itself starts.
 */
import 'core-js/actual/global-this';
import 'core-js/actual/array/at';
import 'core-js/actual/array/find-last';
import 'core-js/actual/array/find-last-index';
import 'core-js/actual/array/flat';
import 'core-js/actual/array/flat-map';
import 'core-js/actual/array/to-reversed';
import 'core-js/actual/array/to-sorted';
import 'core-js/actual/object/from-entries';
import 'core-js/actual/object/has-own';
import 'core-js/actual/promise/all-settled';
import 'core-js/actual/promise/any';
import 'core-js/actual/queue-microtask';
import 'core-js/actual/string/at';
import 'core-js/actual/string/match-all';
import 'core-js/actual/string/replace-all';
import 'core-js/actual/structured-clone';
import 'core-js/actual/symbol/description';

if (window.crypto && !crypto.randomUUID) {
  crypto.randomUUID = () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  };
}

if (window.AbortSignal && !AbortSignal.timeout) {
  AbortSignal.timeout = (ms) => {
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  };
}

if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function replaceChildren(...nodes) {
    while (this.lastChild) this.removeChild(this.lastChild);
    this.append(...nodes);
  };
}

// The normal styles sit in cascade layers, which these browsers skip whole.
// Each file has a flattened copy next to it, made by styles.mjs.
if (!('CSSLayerBlockRule' in window)) {
  const added = new Set();
  const addCopies = () => {
    document.querySelectorAll('link[rel="stylesheet"][href*="/_next/static/css/"]').forEach((link) => {
      const href = link.getAttribute('href');
      if (href.includes('.old.css') || added.has(href)) return;
      added.add(href);
      const copy = document.createElement('link');
      copy.rel = 'stylesheet';
      copy.href = href.replace('.css', '.old.css');
      link.after(copy);
    });
  };
  addCopies();
  new MutationObserver(addCopies).observe(document.head, { childList: true });
}

/** Space between items in a row or column, for browsers that only know it in grids. */
function spaceRows() {
  const probe = document.createElement('div');
  probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
  probe.append(document.createElement('div'), document.createElement('div'));
  document.body.append(probe);
  const known = probe.scrollHeight === 1;
  probe.remove();
  if (known) return;

  // The margins an item has of its own; the space is added to them.
  const own = new WeakMap();
  const add = (el, side, space) => {
    if (!own.has(el)) own.set(el, {});
    const margins = own.get(el);
    if (!(side in margins)) margins[side] = parseFloat(getComputedStyle(el)[side]) || 0;
    const value = `${margins[side] + space}px`;
    if (el.style[side] !== value) el.style[side] = value;
  };
  const isText = (node) => node.nodeType === Node.TEXT_NODE;
  const isItem = (node) => {
    if (isText(node)) return Boolean(node.data.trim());
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    const s = getComputedStyle(node);
    return s.display !== 'none' && s.position !== 'absolute' && s.position !== 'fixed';
  };
  const apply = () => {
    document.querySelectorAll('body *').forEach((box) => {
      if (!(box instanceof HTMLElement) || box.childNodes.length < 2) return;
      const style = getComputedStyle(box);
      if (!style.display.endsWith('flex')) return;
      const across = parseFloat(style.columnGap) || 0;
      const down = parseFloat(style.rowGap) || 0;
      if (!across && !down) return;
      const isColumn = style.flexDirection.startsWith('column');
      const wraps = style.flexWrap !== 'nowrap';
      const items = Array.from(box.childNodes).filter(isItem);
      items.forEach((el, i) => {
        if (isText(el)) return;
        const more = i < items.length - 1;
        if (isColumn) add(el, 'marginBottom', more ? down : 0);
        else {
          add(el, 'marginRight', more ? across : 0);
          if (i > 0 && isText(items[i - 1])) add(el, 'marginLeft', across);
          if (wraps) add(el, 'marginBottom', down);
        }
      });
    });
  };
  let waiting = false;
  const later = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      apply();
    });
  };
  new MutationObserver(later).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  document.addEventListener('load', later, true); // a stylesheet that arrives later
  window.addEventListener('resize', later);
  later();
}
if (document.body) spaceRows();
else document.addEventListener('DOMContentLoaded', spaceRows);
