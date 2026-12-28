import React, { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { toast, Toaster } from 'sonner';

import { AuthProvider } from './AuthContext';
import { ThemeProvider } from './ThemeProvider';
import { TrackingProvider } from './TrackingProvider';
import { SocketProvider } from './SocketProvider';
import { LocationProvider } from './LocationContext';
import { MaintenanceOverlay } from './MaintenanceOverlay';
import { ErrorBoundary } from './ErrorBoundary';
import { OfflineSync } from './offline/OfflineSync';
import { UIProvider } from "./UIContext";
import { setApiRouter } from '../lib/api';
import CookieConsent from './CookieConsent';
import dynamic from 'next/dynamic';

const KeyboardNavigation = dynamic(() => import('./KeyboardNavigation').then(mod => mod.KeyboardNavigation), { ssr: false });

function AppRouterSetter() {
  const router = useRouter();

  useEffect(() => {
    setApiRouter(router);
  }, [router]);

  useEffect(() => {
    const handleRouteChangeError = (err: Error & { cancelled?: boolean }, url: string) => {
      if (err.cancelled) return;
      const isChunkLoadError = 
        err.name === 'ChunkLoadError' || 
        err.message?.includes('Failed to fetch dynamically imported module') ||
        err.message?.includes('Loading chunk');

      if (isChunkLoadError) {
        window.location.href = url;
      }
    };
    router.events.on('routeChangeError', handleRouteChangeError);
    return () => {
      router.events.off('routeChangeError', handleRouteChangeError);
    };
  }, [router]);
  return null;
}

function RouteAwareCookieConsent() {
  const router = useRouter();
  const path = router.asPath || router.pathname || '';
  const isDisplayOrKiosk =
    path.startsWith('/kiosk') ||
    path.startsWith('/tv') ||
    path.startsWith('/public/display') ||
    path.includes('/tv/');
  if (isDisplayOrKiosk) return null;
  return <CookieConsent />;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Offline, a load must fail (and say so) instead of waiting silently.
            networkMode: 'always',
            staleTime: 20_000,
            gcTime: 5 * 60_000,
            retry: (failureCount, error) => {
              if (error && typeof error === 'object' && 'status' in error) {
                const status = Number((error as { status: number }).status);
                if (status === 0 || (status >= 400 && status < 500)) return false;
              }
              return failureCount < 1;
            },
            refetchOnWindowFocus: false,
          },
          // Never hold a save in memory until the connection is back: it would
          // be lost on reload. Queue actions have their own saved line.
          mutations: { networkMode: 'always' },
        },
      }),
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && ('workbox' in window) && (window as unknown as { workbox: unknown }).workbox !== undefined) {
      const wb = (window as unknown as { workbox: unknown }).workbox as { messageSkipWaiting: () => void, addEventListener: (event: string, cb: () => void) => void, removeEventListener?: (event: string, cb: () => void) => void };
      const handleUpdate = () => {
        toast('A new version of the app is available.', {
          duration: Infinity,
          action: {
            label: 'Update Now',
            onClick: () => {
              wb.addEventListener('controlling', () => {
                window.location.reload();
              });
              wb.messageSkipWaiting();
              
              // Fallback in case controlling event is missed
              setTimeout(() => {
                window.location.reload();
              }, 1500);
            }
          }
        });
      };
      wb.addEventListener('waiting', handleUpdate);
      return () => {
        wb.removeEventListener?.('waiting', handleUpdate);
      };
    }
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <LocationProvider>
              <SocketProvider>
                <TrackingProvider>
                  <UIProvider>
                    <AppRouterSetter />
                    <OfflineSync />
                    {children}
                    <RouteAwareCookieConsent />
                    <KeyboardNavigation />
                  </UIProvider>
                </TrackingProvider>
              </SocketProvider>
            </LocationProvider>
          </AuthProvider>
          {/* At the top: the bottom corners hold the buttons people press next. */}
          <Toaster position="top-center" richColors closeButton />
          <MaintenanceOverlay />
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
