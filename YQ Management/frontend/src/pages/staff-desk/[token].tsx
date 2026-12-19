import React, { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useAuth } from '../../components/AuthContext';
import { LayoutDashboard } from 'lucide-react';

export default function StaffDeskRedirect() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    if (user?.role === 'STAFF') {
      // Authenticated staff practitioner lands directly on their unified station desk
      router.replace('/dashboard/my-desk');
    } else {
      // Unauthenticated visitor is directed to the standard Qmova login
      router.replace('/login');
    }
  }, [user, loading, router]);

  return (
    <>
      <Head>
        <title>Redirecting to Unified Staff Desk | Qmova</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-on-surface">
        <div className="max-w-sm rounded-2xl border border-border bg-card p-6 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-info-soft text-primary animate-pulse">
            <LayoutDashboard className="h-7 w-7" />
          </div>
          <h1 className="text-lg font-bold text-on-surface">Redirecting to Staff Desk</h1>
          <p className="text-sm text-on-surface-variant">
            Station access is unified through your authenticated Qmova account. Loading your desk...
          </p>
        </div>
      </div>
    </>
  );
}

StaffDeskRedirect.getLayout = (page: React.ReactElement) => page;
