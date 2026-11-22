import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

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

const UIContext = createContext<UIContextType | undefined>(undefined);

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [copilotContext, setCopilotContext] = useState<CopilotContextType>('dashboard');

  useEffect(() => {
    const saved = localStorage.getItem('qmova_sidebar_collapsed');
    if (saved) setIsSidebarCollapsed(saved === 'true');
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed(prev => {
      const newState = !prev;
      localStorage.setItem('qmova_sidebar_collapsed', String(newState));
      return newState;
    });
  }, []);

  const setSidebarCollapsed = useCallback((collapsed: boolean, options?: { persist?: boolean }) => {
    setIsSidebarCollapsed(collapsed);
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
