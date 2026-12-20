import { useEffect } from 'react';
import { useRouter } from 'next/router';

/** Canonical alias for `/dashboard/my-desk` (Station). */
export default function StationAliasPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard/my-desk');
  }, [router]);
  return null;
}

