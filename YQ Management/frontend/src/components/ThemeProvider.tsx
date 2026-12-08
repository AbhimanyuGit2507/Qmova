import React, { createContext, useContext, useEffect, useCallback, useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  resolvedTheme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

const THEME_CHANGE_EVENT = 'yq-theme-change';

function readStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = localStorage.getItem('theme');
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
  } catch {
    // Ignore storage read errors in restricted environments.
  }
  return 'light';
}

function resolveTheme(t: Theme): ResolvedTheme {
  if (typeof window === 'undefined') return t === 'dark' ? 'dark' : 'light';
  if (t === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return t;
}

function readResolvedTheme(): ResolvedTheme {
  return resolveTheme(readStoredTheme());
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onMediaChange = () => {
    if (readStoredTheme() === 'system') callback();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === 'theme') callback();
  };

  window.addEventListener(THEME_CHANGE_EVENT, callback);
  window.addEventListener('storage', onStorage);
  media.addEventListener('change', onMediaChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
    window.removeEventListener('storage', onStorage);
    media.removeEventListener('change', onMediaChange);
  };
}

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, readStoredTheme, () => 'light');
  const resolvedTheme = useSyncExternalStore<ResolvedTheme>(subscribeTheme, readResolvedTheme, () => 'light');

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.style.colorScheme = resolvedTheme;

    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? 'dark light' : 'light dark');
    }
  }, [resolvedTheme]);

  const setTheme = useCallback((t: Theme) => {
    try {
      localStorage.setItem('theme', t);
    } catch {
      // Ignore storage write errors in restricted environments.
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
