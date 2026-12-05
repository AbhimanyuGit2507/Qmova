/**
 * Pure keyboard shortcut engine (no React). The UI layer feeds KeyboardEvent
 * -like objects in and acts on the returned command.
 *
 *   Cmd/Ctrl+K   command palette (works while typing, like every palette)
 *   ?            shortcut help
 *   /            focus the page search
 *   g then <key> go-to (second key must follow within CHORD_TIMEOUT_MS)
 */

export const CHORD_TIMEOUT_MS = 1200;

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
}

export type ShortcutCommand =
  | { type: 'palette' }
  | { type: 'help' }
  | { type: 'focus-search' }
  | { type: 'goto'; href: string }
  | { type: 'pending-goto' };

export interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/** True for elements the user is typing into (shortcuts must not fire). */
export function isTypingTarget(target: TargetLike | null | undefined): boolean {
  if (!target) return false;
  const tag = (target.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target.getAttribute?.('type') || 'text').toLowerCase();
    // buttons / checkboxes etc. are not text entry
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(type);
  }
  if (target.isContentEditable) return true;
  const ce = target.getAttribute?.('contenteditable');
  if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
  const role = target.getAttribute?.('role');
  return role === 'textbox' || role === 'combobox' || role === 'searchbox';
}

export interface ShortcutContext {
  target: TargetLike | null | undefined;
  gotoMap: Record<string, string>;
  /** A blocking dialog (other than the palette itself) is open. */
  blocked: boolean;
  /** Palette / help already open: only Cmd+K toggling is handled by the UI. */
  overlayOpen: boolean;
  now: number;
}

export interface ShortcutState {
  gAt: number | null;
}

export function createShortcutState(): ShortcutState {
  return { gAt: null };
}

export function isPaletteCombo(e: KeyLike): boolean {
  return (e.metaKey || e.ctrlKey) === true && !e.altKey && e.key.toLowerCase() === 'k';
}

/**
 * Resolve a keydown to a command. Mutates `state` (chord progress).
 * Returns null when the key is not ours (caller must not preventDefault).
 */
export function handleShortcutKey(
  state: ShortcutState,
  e: KeyLike,
  ctx: ShortcutContext
): ShortcutCommand | null {
  if (e.isComposing || e.defaultPrevented) {
    state.gAt = null;
    return null;
  }

  if (isPaletteCombo(e)) {
    state.gAt = null;
    return ctx.blocked ? null : { type: 'palette' };
  }

  // Everything below is a bare (or shift-only) key.
  if (e.ctrlKey || e.metaKey || e.altKey) {
    state.gAt = null;
    return null;
  }
  if (e.repeat) return null;

  const key = e.key;
  const pendingFresh = state.gAt !== null && ctx.now - state.gAt <= CHORD_TIMEOUT_MS;
  state.gAt = null;

  if (ctx.blocked || ctx.overlayOpen || isTypingTarget(ctx.target)) return null;

  if (pendingFresh) {
    const href = ctx.gotoMap[key.toLowerCase()];
    if (href && key.length === 1) return { type: 'goto', href };
    // Not a known second key: fall through so e.g. "g ?" still opens help.
  }

  if (key === '?') return { type: 'help' };
  if (key === '/') return { type: 'focus-search' };
  if (key === 'g' && !e.shiftKey) {
    state.gAt = ctx.now;
    return { type: 'pending-goto' };
  }
  return null;
}

export interface ShortcutHelpRow {
  keys: string[];
  label: string;
}

export function getShortcutHelp(
  gotoEntries: { gKey?: string; label: string }[],
  isMac: boolean
): { general: ShortcutHelpRow[]; goto: ShortcutHelpRow[] } {
  const mod = isMac ? 'Cmd' : 'Ctrl';
  return {
    general: [
      { keys: [mod, 'K'], label: 'Open command palette' },
      { keys: ['?'], label: 'Show keyboard shortcuts' },
      { keys: ['/'], label: 'Focus search on this page' },
      { keys: ['Esc'], label: 'Close dialog' },
    ],
    goto: gotoEntries
      .filter((e) => e.gKey)
      .map((e) => ({ keys: ['G', e.gKey!.toUpperCase()], label: e.label })),
  };
}
