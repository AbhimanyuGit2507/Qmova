import React, { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import SettingsLayout from '../../../components/SettingsLayout';
import { useAuth } from '../../../components/AuthContext';
import { SettingsHub } from '../../../components/settings/SettingsHub';
import { Spinner } from '../../../components/ui';

export default function SettingsIndex() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const isStaff = user?.role === 'STAFF';

  useEffect(() => {
    if (!loading && isStaff) router.replace('/dashboard/settings/personal');
  }, [router, isStaff, loading]);

  if (loading || isStaff) {
    return (
      <div className="flex items-center justify-center min-h-[45vh]">
        <Spinner />
      </div>
    );
  }
  return <SettingsHub />;
}

SettingsIndex.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout pageTitle="Settings">
      <Head>
        <title>Settings | Qmova</title>
      </Head>
      {page}
    </SettingsLayout>
  );
};
