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
      <div className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0f] flex items-center justify-center p-6">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center mx-auto animate-pulse">
            <LayoutDashboard className="w-8 h-8 text-indigo-500" />
          </div>
          <h1 className="text-lg font-bold text-zinc-900 dark:text-white">Redirecting to Staff Desk</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Station access is unified through your authenticated Qmova account. Loading your desk...
          </p>
        </div>
      </div>
    </>
  );
}

StaffDeskRedirect.getLayout = (page: React.ReactElement) => page;
