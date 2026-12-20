import { isPublicCustomerPath } from '../lib/public-paths';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { fetchApi, AuthStorage } from '../lib/api';
import { WorkspaceLoader } from './ui/workspace-loader';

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

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AnyFixMe>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const ssoToken = params.get('token');
      if (ssoToken) {
        AuthStorage.set(ssoToken);
        const cleanUrl = window.location.pathname + (window.location.hash || '');
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }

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
          // Keep loading as false but do not clear user/redirect on network/502 errors
          setLoading(false);
        }
      })
      .finally(() => {
        clearTimeout(timeoutId);
      });

    return () => clearTimeout(timeoutId);
  }, [router.pathname]);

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
    try {
      await fetchApi('/auth/logout', { method: 'POST' });
    } catch (e: AnyFixMe) {
      console.warn(`Logout error: ${e?.message || 'Unknown error'}`);
    }
    setUser(null);
    AuthStorage.clear();
    router.push('/login');
  };

  const refetch = async () => {
    try {
      const { user: data } = await fetchApi('/auth/session');
      setUser(data);
    } catch (err: AnyFixMe) {
      if (err?.status === 401 || err?.status === 403) {
        setUser(null);
      }
    }
  };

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
