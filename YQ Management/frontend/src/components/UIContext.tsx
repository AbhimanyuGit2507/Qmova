import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';

export type CopilotContextType = 'service' | 'location' | 'operations' | 'analytics' | 'onboarding' | 'dashboard' | 'journey';

const COPILOT_THREADS_KEY = 'qmova_copilot_threads_v1';

function readStoredCopilotThreads(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(COPILOT_THREADS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

interface UIContextType {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean, options?: { persist?: boolean }) => void;
  isCopilotOpen: boolean;
  toggleCopilot: () => void;
  setCopilotOpen: (open: boolean) => void;
  copilotContext: CopilotContextType;
  setCopilotContext: (ctx: CopilotContextType) => void;
  /** Remember active Copilot threadId per scope/page key across close/reopen/navigation. */
  getCopilotThreadId: (threadKey: string) => string | undefined;
  setCopilotThreadId: (threadKey: string, threadId: string) => void;
  /** Docked right-pane coordination (< 1536px): Copilot & VisitSheet share the right slot. */
  registerVisitCloseHandler: (fn: (() => void) | null) => void;
  notifyVisitPaneOpened: () => void;
}

const noSubscribe = () => () => {};

const UIContext = createContext<UIContextType | undefined>(undefined);

export function UIProvider({ children }: { children: React.ReactNode }) {
  // The saved choice until the user (or a page) changes it in this session.
  const savedCollapsed = useSyncExternalStore(
    noSubscribe,
    () => localStorage.getItem('qmova_sidebar_collapsed') === 'true',
    () => false,
  );
  const [collapsedOverride, setCollapsedOverride] = useState<boolean | null>(null);
  const isSidebarCollapsed = collapsedOverride ?? savedCollapsed;
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [copilotContext, setCopilotContext] = useState<CopilotContextType>('dashboard');
  const [copilotThreads, setCopilotThreads] = useState<Record<string, string>>(readStoredCopilotThreads);
  const visitCloseRef = useRef<(() => void) | null>(null);

  const toggleSidebar = useCallback(() => {
    const next = !isSidebarCollapsed;
    localStorage.setItem('qmova_sidebar_collapsed', String(next));
    setCollapsedOverride(next);
  }, [isSidebarCollapsed]);

  const setSidebarCollapsed = useCallback((collapsed: boolean, options?: { persist?: boolean }) => {
    setCollapsedOverride(collapsed);
    if (options?.persist !== false) {
      localStorage.setItem('qmova_sidebar_collapsed', String(collapsed));
    }
  }, []);

  const isNarrowForDualPane = () =>
    typeof window !== 'undefined' && window.innerWidth < 1536;

  const toggleCopilot = useCallback(() => {
    setIsCopilotOpen((prev) => {
      const next = !prev;
      if (next && isNarrowForDualPane()) {
        visitCloseRef.current?.();
      }
      return next;
    });
  }, []);

  const setCopilotOpen = useCallback((open: boolean) => {
    if (open && isNarrowForDualPane()) {
      visitCloseRef.current?.();
    }
    setIsCopilotOpen(open);
  }, []);

  const getCopilotThreadId = useCallback(
    (threadKey: string) => copilotThreads[threadKey],
    [copilotThreads],
  );

  const setCopilotThreadId = useCallback((threadKey: string, nextThreadId: string) => {
    setCopilotThreads((prev) => {
      if (prev[threadKey] === nextThreadId) return prev;
      const updated = { ...prev, [threadKey]: nextThreadId };
      try {
        localStorage.setItem(COPILOT_THREADS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }, []);

  const registerVisitCloseHandler = useCallback((fn: (() => void) | null) => {
    visitCloseRef.current = fn;
  }, []);

  const notifyVisitPaneOpened = useCallback(() => {
    if (isNarrowForDualPane()) {
      setIsCopilotOpen(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      isSidebarCollapsed,
      toggleSidebar,
      setSidebarCollapsed,
      isCopilotOpen,
      toggleCopilot,
      setCopilotOpen,
      copilotContext,
      setCopilotContext,
      getCopilotThreadId,
      setCopilotThreadId,
      registerVisitCloseHandler,
      notifyVisitPaneOpened,
    }),
    [
      isSidebarCollapsed,
      toggleSidebar,
      setSidebarCollapsed,
      isCopilotOpen,
      toggleCopilot,
      setCopilotOpen,
      copilotContext,
      getCopilotThreadId,
      setCopilotThreadId,
      registerVisitCloseHandler,
      notifyVisitPaneOpened,
    ],
  );

  return (
    <UIContext.Provider value={value}>
      {children}
    </UIContext.Provider>
  );
}

export function useUI() {
  const context = useContext(UIContext);
  if (context === undefined) {
    throw new Error('useUI must be used within a UIProvider');
  }
  return context;
}
