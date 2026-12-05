import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useAuth } from './AuthContext';
import { useLocation } from './LocationContext';
import { useIndustry } from '../hooks/useIndustry';
import { Dialog, DialogDescription, DialogTitle } from './ui/dialog';
import {
  CHORD_TIMEOUT_MS,
  createShortcutState,
  getShortcutHelp,
  handleShortcutKey,
} from '../lib/keyboard-shortcuts';
import {
  filterPaletteItems,
  getAccessibleActions,
  getAccessibleEntries,
  getGotoMap,
  type ActionEntry,
  type PageEntry,
} from '../lib/navigation';

const CreateVisitModal = dynamic(
  () => import('./modals/CreateVisitModal').then((m) => m.CreateVisitModal),
  { ssr: false }
);
const CreateAppointmentModal = dynamic(
  () => import('./modals/CreateAppointmentModal').then((m) => m.CreateAppointmentModal),
  { ssr: false }
);

/** Marks our own dialogs so the "is another dialog open?" check ignores them. */
const OWN_DIALOG_ATTR = { 'data-kbd-dialog': '' } as const;
const FOREIGN_DIALOG_SELECTOR =
  '[aria-modal="true"]:not([data-kbd-dialog]), [role="dialog"]:not([data-kbd-dialog])';
const SEARCH_SELECTOR =
  'input[data-shortcut-search], input[type="search"], input[placeholder*="search" i]';

function findSearchInput(): HTMLInputElement | null {
  const nodes = document.querySelectorAll<HTMLInputElement>(SEARCH_SELECTOR);
  for (const el of Array.from(nodes)) {
    if (el.disabled || el.readOnly || el.closest('[data-kbd-dialog]')) continue;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue;
    return el;
  }
  return null;
}

type PaletteOption =
  | { kind: 'action'; id: string; label: string; keywords?: string[]; action: ActionEntry }
  | { kind: 'page'; id: string; label: string; keywords?: string[]; entry: PageEntry };

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-border bg-surface-container-low px-1.5 py-0.5 font-mono text-[11px] font-semibold text-on-surface-variant dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
      {children}
    </kbd>
  );
}

function PaletteBody({
  onOpenChange,
  pages,
  actions,
  onRunPage,
  onRunAction,
}: {
  onOpenChange: (open: boolean) => void;
  pages: PageEntry[];
  actions: ActionEntry[];
  onRunPage: (entry: PageEntry) => void;
  onRunAction: (action: ActionEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const uid = useId();
  const listId = `${uid}-listbox`;
  const optionId = (i: number) => `${uid}-opt-${i}`;

  const options = useMemo(() => {
    const actionOpts: PaletteOption[] = filterPaletteItems(
      actions.map((a) => ({ ...a, kind: 'action' as const, action: a })),
      query
    ).map((a) => ({ kind: 'action', id: a.id, label: a.label, keywords: a.keywords, action: a.action }));
    const pageOpts: PaletteOption[] = filterPaletteItems(pages, query).map((e) => ({
      kind: 'page',
      id: e.id,
      label: e.label,
      keywords: e.keywords,
      entry: e,
    }));
    return [...actionOpts, ...pageOpts];
  }, [actions, pages, query]);

  useEffect(() => {
    document.getElementById(`${uid}-opt-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [uid, activeIndex, options.length]);

  const run = (opt: PaletteOption | undefined) => {
    if (!opt) return;
    onOpenChange(false);
    if (opt.kind === 'action') onRunAction(opt.action);
    else onRunPage(opt.entry);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const n = options.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (n) setActiveIndex((i) => (i + 1) % n);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (n) setActiveIndex((i) => (i - 1 + n) % n);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        if (n) setActiveIndex(n - 1);
        break;
      case 'Enter':
        e.preventDefault();
        run(options[activeIndex]);
        break;
    }
  };

  const renderGroup = (label: string, match: (opt: PaletteOption) => boolean) => {
    const rows = options
      .map((opt, index) => ({ opt, index }))
      .filter((r) => match(r.opt));
    if (!rows.length) return null;
    const headingId = `${uid}-h-${label}`;
    return (
      <div role="group" aria-labelledby={headingId} className="mb-1">
        <div id={headingId} className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant dark:text-zinc-500">
          {label}
        </div>
        {rows.map(({ opt, index }) => {
          const active = index === activeIndex;
          return (
            <div
              key={opt.id}
              id={optionId(index)}
              role="option"
              aria-selected={active}
              onMouseMove={() => active || setActiveIndex(index)}
              onClick={() => run(opt)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
                active
                  ? 'bg-primary/10 text-primary dark:bg-white/10 dark:text-white'
                  : 'text-on-surface dark:text-zinc-200'
              }`}
            >
              <span className="truncate">{opt.label}</span>
              {opt.kind === 'page' && opt.entry.gKey && (
                <span className="flex shrink-0 items-center gap-1 text-on-surface-variant" aria-hidden="true">
                  <Kbd>G</Kbd>
                  <Kbd>{opt.entry.gKey.toUpperCase()}</Kbd>
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const pageSections: PageEntry['section'][] = ['Navigate', 'Settings', 'Admin'];

  return (
    <>
      <DialogTitle className="sr-only">Command palette</DialogTitle>
      <DialogDescription className="sr-only">
        Type to jump to a page or run an action. Use the arrow keys to move and Enter to select.
      </DialogDescription>
      <div className="flex items-center gap-2 border-b border-border px-4 dark:border-zinc-800">
        <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">search</span>
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded={true}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={options.length ? optionId(activeIndex) : undefined}
          aria-label="Search pages and actions"
          placeholder="Search pages and actions..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          className="h-12 w-full bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant dark:text-white"
        />
        <Kbd>Esc</Kbd>
      </div>
      <div id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
        {renderGroup('Actions', (o) => o.kind === 'action')}
        {pageSections.map((section) =>
          renderGroup(section, (o) => o.kind === 'page' && o.entry.section === section)
        )}
      </div>
      {options.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-on-surface-variant">No results for &ldquo;{query}&rdquo;.</p>
      )}
      <div role="status" aria-live="polite" className="sr-only">
        {options.length} {options.length === 1 ? 'result' : 'results'}
      </div>
    </>
  );
}

function CommandPalette({ open, onOpenChange, ...rest }: React.ComponentProps<typeof PaletteBody> & { open: boolean }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      aria-label="Command palette"
      {...OWN_DIALOG_ATTR}
      className="max-w-xl self-start mt-[12vh] p-0 overflow-hidden"
    >
      {open && <PaletteBody onOpenChange={onOpenChange} {...rest} />}
    </Dialog>
  );
}

function ShortcutHelpDialog({
  open,
  onOpenChange,
  gotoEntries,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gotoEntries: PageEntry[];
}) {
  const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
  const help = getShortcutHelp(gotoEntries, isMac);
  const Row = ({ keys, label }: { keys: string[]; label: string }) => (
    <li className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="text-on-surface dark:text-zinc-200">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {keys.map((k, i) => (
          <React.Fragment key={k + i}>
            {i > 0 && keys[0] === 'G' && <span className="text-xs text-on-surface-variant">then</span>}
            <Kbd>{k}</Kbd>
          </React.Fragment>
        ))}
      </span>
    </li>
  );
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      aria-label="Keyboard shortcuts"
      {...OWN_DIALOG_ATTR}
      className="max-w-lg max-h-[80vh] overflow-y-auto"
    >
      <DialogTitle>Keyboard shortcuts</DialogTitle>
      <DialogDescription className="mt-1">
        Shortcuts are paused while you type in a field.
      </DialogDescription>
      <h4 className="mt-4 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">General</h4>
      <ul className="divide-y divide-border dark:divide-zinc-800">
        {help.general.map((r) => (
          <Row key={r.label} {...r} />
        ))}
      </ul>
      {help.goto.length > 0 && (
        <>
          <h4 className="mt-4 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Go to</h4>
          <ul className="divide-y divide-border dark:divide-zinc-800">
            {help.goto.map((r) => (
              <Row key={r.label} {...r} />
            ))}
          </ul>
        </>
      )}
      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="rounded-xl px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-container"
        >
          Close
        </button>
      </div>
    </Dialog>
  );
}

function KeyboardNavigationInner() {
  const router = useRouter();
  const { user } = useAuth();
  const { activeLocationId } = useLocation();
  const industry = useIndustry();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<ActionEntry['id'] | null>(null);
  const [gPending, setGPending] = useState(false);

  const stateRef = useRef(createShortcutState());
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const entries = useMemo(
    () => getAccessibleEntries(user, { serviceDeskLabel: industry.navLabel }),
    [user, industry.navLabel]
  );
  const actions = useMemo(() => getAccessibleActions(user), [user]);
  const gotoMap = useMemo(
    () => getGotoMap(user, { serviceDeskLabel: industry.navLabel }),
    [user, industry.navLabel]
  );
  const gotoEntries = useMemo(() => entries.filter((e) => e.gKey && gotoMap[e.gKey] === e.href), [entries, gotoMap]);

  const overlayOpenRef = useRef(false);
  useEffect(() => {
    overlayOpenRef.current = paletteOpen || helpOpen;
  }, [paletteOpen, helpOpen]);

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const cmd = handleShortcutKey(stateRef.current, e, {
        target: e.target as HTMLElement | null,
        gotoMap,
        blocked: !!document.querySelector(FOREIGN_DIALOG_SELECTOR),
        overlayOpen: overlayOpenRef.current,
        now: Date.now(),
      });

      if (gTimer.current) clearTimeout(gTimer.current);
      if (cmd?.type === 'pending-goto') {
        setGPending(true);
        gTimer.current = setTimeout(() => setGPending(false), CHORD_TIMEOUT_MS);
        return;
      }
      setGPending(false);
      if (!cmd) return;

      switch (cmd.type) {
        case 'palette':
          e.preventDefault();
          setHelpOpen(false);
          setPaletteOpen((o) => !o);
          break;
        case 'help':
          e.preventDefault();
          setHelpOpen(true);
          break;
        case 'focus-search': {
          const el = findSearchInput();
          if (el) {
            e.preventDefault();
            el.focus();
            el.select();
          }
          break;
        }
        case 'goto':
          e.preventDefault();
          router.push(cmd.href);
          break;
      }
    },
    [gotoMap, router]
  );

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (gTimer.current) clearTimeout(gTimer.current);
    };
  }, [onKeyDown]);

  const defaultLocationId = activeLocationId && activeLocationId !== 'all' ? activeLocationId : undefined;

  return (
    <>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        pages={entries}
        actions={actions}
        onRunPage={(entry) => router.push(entry.href)}
        onRunAction={(a) => setPendingAction(a.id)}
      />
      <ShortcutHelpDialog open={helpOpen} onOpenChange={setHelpOpen} gotoEntries={gotoEntries} />
      {gPending && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-4 left-1/2 z-[160] -translate-x-1/2 rounded-full bg-zinc-900/90 px-4 py-1.5 text-xs font-semibold text-white shadow-lg"
        >
          Go to&hellip; press a key (<Kbd>?</Kbd> for the list)
        </div>
      )}
      {pendingAction === 'new-visit' && (
        <CreateVisitModal isOpen onClose={() => setPendingAction(null)} defaultLocationId={defaultLocationId} />
      )}
      {pendingAction === 'new-appointment' && (
        <CreateAppointmentModal isOpen onClose={() => setPendingAction(null)} />
      )}
    </>
  );
}

/**
 * Global keyboard navigation (command palette, go-to chords, shortcut help,
 * "/" to focus search). Mounted once in AppProviders; renders nothing and
 * registers no listeners outside the authenticated dashboard / super-admin.
 */
export function KeyboardNavigation() {
  const router = useRouter();
  const { user } = useAuth();
  const eligible =
    !!user && (router.pathname.startsWith('/dashboard') || router.pathname.startsWith('/super-admin'));
  if (!eligible) return null;
  return <KeyboardNavigationInner />;
}

export default KeyboardNavigation;
