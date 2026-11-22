import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '../../components/AuthContext';

export default function DashboardIndex() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    if (user.role === 'STAFF') {
      // On-ground practitioners land directly on their station
      router.replace('/dashboard/my-desk');
    } else if (user.role === 'MANAGER') {
      // Floor managers / triage leads land on live frontline service desk
      router.replace('/dashboard/service-desk');
    } else if (user.role === 'SUPER_ADMIN') {
      // Super Admin visiting tenant dashboard lands directly on service desk
      router.replace('/dashboard/service-desk');
    } else {
      // OWNER & ADMIN: Business leaders land on executive analytics & practice overview
      router.replace('/dashboard/analytics');
    }
  }, [router, user]);

  return null;
}
