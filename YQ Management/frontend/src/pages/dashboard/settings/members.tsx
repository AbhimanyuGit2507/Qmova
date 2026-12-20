import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import SettingsLayout from '@/components/SettingsLayout';

/** Memberships and Team & Staff are now unified in one page. */
export default function MembersSettingsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard/settings/team?tab=team');
  }, [router]);
  return null;
}

MembersSettingsRedirect.getLayout = function getLayout(page: React.ReactElement) {
  return <SettingsLayout>{page}</SettingsLayout>;
};
