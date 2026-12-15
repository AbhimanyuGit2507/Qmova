import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  getAccessibleEntries,
  getGotoMap,
  type ActionEntry,
  type PageEntry,
} from '../lib/navigation';
import { recordGlobalRecent } from '../lib/global-search';
import { GlobalCommandPalette } from './shell/GlobalCommandPalette';

const CreateVisitModal = dynamic(
  () => import('./modals/CreateVisitModal').then((m) => m.CreateVisitModal),
  { ssr: false }
);
const CreateAppointmentModal = dynamic(
  () => import('./modals/CreateAppointmentModal').then((m) => m.CreateAppointmentModal),
  { ssr: false }
);
const VisitSheet = dynamic(
  () => import('./visit-sheet/VisitSheet').then((m) => m.VisitSheet),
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

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-border bg-surface-container-low px-1.5 py-0.5 font-mono text-[11px] font-semibold text-on-surface-variant dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
      {children}
    </kbd>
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
  const [activeVisit, setActiveVisit] = useState<AnyFixMe | null>(null);
  const [gPending, setGPending] = useState(false);

  const stateRef = useRef(createShortcutState());
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const entries = useMemo(
    () => getAccessibleEntries(user, { serviceDeskLabel: industry.navLabel }),
    [user, industry.navLabel]
  );
  const gotoMap = useMemo(
    () => getGotoMap(user, { serviceDeskLabel: industry.navLabel }),
    [user, industry.navLabel]
  );
  const gotoEntries = useMemo(() => entries.filter((e) => e.gKey && gotoMap[e.gKey] === e.href), [entries, gotoMap]);

  // Record direct dashboard page navigation into MRU header search history.
  useEffect(() => {
    const match = entries.find((e) => {
      if (e.section === 'Settings') return false;
      const base = e.href.split('?')[0];
      return base === router.pathname;
    });
    if (match) {
      recordGlobalRecent({
        id: `page:${match.id}`,
        title: match.label,
        kind: 'page',
        scope: 'pages',
        breadcrumb: [match.section === 'Admin' ? 'Platform' : 'Workspace'],
        href: match.href,
        gKey: match.gKey,
      });
    }
  }, [router.pathname, entries]);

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
      <GlobalCommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        user={user}
        serviceDeskLabel={industry.navLabel}
        onNavigate={(href, external) => {
          if (external) window.open(href, '_blank', 'noopener,noreferrer');
          else router.push(href);
        }}
        onRunAction={(actionId) => setPendingAction(actionId)}
        onOpenVisit={(visit) => setActiveVisit(visit)}
      />
      {activeVisit && <VisitSheet key={activeVisit.id} visit={activeVisit} onClose={() => setActiveVisit(null)} />}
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
