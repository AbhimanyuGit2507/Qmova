import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import SettingsLayout from '../../../components/SettingsLayout';
import { useAuth } from '../../../components/AuthContext';
import { Spinner } from '../../../components/ui';

export default function SettingsIndex() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user?.role === 'STAFF') {
      router.replace('/dashboard/settings/personal');
    } else {
      router.replace('/dashboard/settings/workspace');
    }
  }, [router, user?.role, loading]);

  return (
    <div className="flex items-center justify-center min-h-[45vh]">
      <Spinner />
    </div>
  );
}

SettingsIndex.getLayout = function getLayout(page: React.ReactElement) {
  return <SettingsLayout pageTitle="Settings" pageSubtitle="Redirecting...">{page}</SettingsLayout>;
};
