import React, { createContext, useContext, useState, useCallback, useMemo, useSyncExternalStore } from 'react';

export type CopilotContextType = 'service' | 'location' | 'operations' | 'analytics' | 'onboarding' | 'dashboard' | 'journey';

interface UIContextType {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean, options?: { persist?: boolean }) => void;
  isCopilotOpen: boolean;
  toggleCopilot: () => void;
  setCopilotOpen: (open: boolean) => void;
  copilotContext: CopilotContextType;
  setCopilotContext: (ctx: CopilotContextType) => void;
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

  const toggleCopilot = useCallback(() => {
    setIsCopilotOpen(prev => !prev);
  }, []);

  const setCopilotOpen = useCallback((open: boolean) => {
    setIsCopilotOpen(open);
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
    }),
    [isSidebarCollapsed, toggleSidebar, setSidebarCollapsed, isCopilotOpen, toggleCopilot, setCopilotOpen, copilotContext]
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
