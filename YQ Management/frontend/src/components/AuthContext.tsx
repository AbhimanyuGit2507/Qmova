import { isPublicCustomerPath } from '../lib/public-paths';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import { fetchApi, AuthStorage } from '../lib/api';
import { WorkspaceLoader } from './ui/workspace-loader';
import { claimDevice, deviceUser, readEntry, saveEntry, scopeOf } from '../lib/offline/device-cache';
import { getActions, wipeDevice } from '../lib/offline/store';
import { clearDrafts } from '../lib/clinical-record';
import { isConnectionError, subscribeConnection, isConnected } from '../lib/offline/connection';

/** Remembers who is signed in (no token, no contact details) so a reload offline can still open the board. */
function rememberUser(user: AnyFixMe, onChange: () => void) {
  const scope = scopeOf(user);
  if (!scope) return;
  if (claimDevice(scope)) {
    wipeDevice();
    claimDevice(scope);
    onChange();
  }
  saveEntry('user', deviceUser(user));
}

interface AuthContextType {
  user: AnyFixMe;
  loading: boolean;
  logout: () => void;
  refetch: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  logout: () => {},
  refetch: async () => {},
});

/** Sent by the live connection when this person's access was changed. */
export const ACCESS_CHANGED = 'qmova:access-changed';

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AnyFixMe>(null);
  const [loading, setLoading] = useState(true);
  // Goes up when an owner changed this person's access, to load it again.
  const [accessVersion, setAccessVersion] = useState(0);
  const router = useRouter();
  const queryClient = useQueryClient();
  // What one person or workspace loaded must not greet the next one.
  const forgetScreens = useCallback(() => {
    clearDrafts();
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    // Customer pages have no signed-in user: skip the call that would 401.
    if (isPublicCustomerPath(router.pathname)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no session to load on customer pages
      setUser(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    // `/auth/session` answers 200 `{ user: null }` when signed out, so visitors
    // of the marketing pages do not log a 401.
    fetchApi('/auth/session', { signal: controller.signal })
      .then(({ user: data }) => {
        if (!data) {
          setUser(null);
          setLoading(false);
          if (
            router.pathname.startsWith('/dashboard') ||
            router.pathname.startsWith('/onboarding') ||
            router.pathname.startsWith('/super-admin')
          ) {
            router.push('/login');
          }
          return;
        }
        rememberUser(data, forgetScreens);
        setUser(data);
        setLoading(false);
        if (
          !data?.isDemo &&
          data?.role !== 'SUPER_ADMIN' &&
          (!data?.tenantId || data?.personalSettings?.onboardingCompleted === false) &&
          router.pathname.startsWith('/dashboard')
        ) {
          router.push('/onboarding');
        }
      })
      .catch((err) => {
        if (err?.status === 401 || err?.status === 403) {
          setUser(null);
          setLoading(false);
          if (
            router.pathname.startsWith('/dashboard') ||
            router.pathname.startsWith('/onboarding') ||
            router.pathname.startsWith('/super-admin')
          ) {
            router.push('/login');
          }
        } else {
          // No answer: keep whoever is on screen, or after a reload the last
          // person signed in here, so the saved queue can be shown.
          if (isConnectionError(err)) setUser((prev: AnyFixMe) => prev ?? readEntry('user')?.data ?? null);
          setLoading(false);
        }
      })
      .finally(() => {
        clearTimeout(timeoutId);
      });

    return () => clearTimeout(timeoutId);
  }, [router.pathname, forgetScreens, accessVersion]);

  useEffect(() => {
    const reload = () => setAccessVersion((n) => n + 1);
    window.addEventListener(ACCESS_CHANGED, reload);
    return () => window.removeEventListener(ACCESS_CHANGED, reload);
  }, []);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'qmover_auth_token' && e.newValue === null) {
        setUser(null);
        const currentPath = router.asPath || router.pathname || '';
        const isProtectedRoute = 
          currentPath.startsWith('/dashboard') || 
          currentPath.startsWith('/super-admin') || 
          currentPath.startsWith('/onboarding') ||
          router.pathname?.startsWith('/dashboard') || 
          router.pathname?.startsWith('/super-admin') || 
          router.pathname?.startsWith('/onboarding');

        if (isProtectedRoute) {
          router.push('/login');
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [router]);

  const logout = async () => {
    const unsent = getActions().length;
    if (
      unsent > 0 &&
      !window.confirm(
        `${unsent === 1 ? '1 change has' : `${unsent} changes have`} not been sent yet and will be lost if you sign out now. Sign out anyway?`,
      )
    ) {
      return;
    }
    wipeDevice();
    try {
      await fetchApi('/auth/logout', { method: 'POST' });
    } catch (e: AnyFixMe) {
      console.warn(`Logout error: ${e?.message || 'Unknown error'}`);
    }
    setUser(null);
    forgetScreens();
    AuthStorage.clear();
    router.push('/login');
  };

  const refetch = async () => {
    try {
      const { user: data } = await fetchApi('/auth/session');
      if (data) rememberUser(data, forgetScreens);
      setUser(data);
      if (!data && router.pathname.startsWith('/dashboard')) router.push('/login');
    } catch (err: AnyFixMe) {
      if (err?.status === 401 || err?.status === 403) {
        setUser(null);
      }
    }
  };

  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  });

  // Opened without a connection: check the real session as soon as there is one.
  useEffect(() => {
    if (isPublicCustomerPath(router.pathname)) return;
    let wasConnected = isConnected();
    return subscribeConnection(() => {
      const now = isConnected();
      if (now && !wasConnected) void refetchRef.current();
      wasConnected = now;
    });
  }, [router.pathname]);

  const pathname = router.pathname || '';
  const isProtectedRoute = 
    pathname.startsWith('/dashboard') || 
    pathname.startsWith('/super-admin') || 
    pathname.startsWith('/onboarding');

  return (
    <AuthContext.Provider value={{ user, loading, logout, refetch }}>
      {loading && isProtectedRoute ? (
        <WorkspaceLoader label="Loading workspace..." />
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
