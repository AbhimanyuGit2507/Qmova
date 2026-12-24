import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';

export interface KnownCustomer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  isVip: boolean;
  isBlocked: boolean;
  visitCount: number;
  lastVisitAt: string | null;
}

function useSettled(value: string, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** People already on file for the number being typed, or the name while there is no number. */
export function useKnownCustomers(name: string, phone: string, enabled: boolean): KnownCustomer[] {
  const hasPhone = phone.replace(/\D/g, '').length >= 9;
  const q = useSettled(hasPhone ? phone : name.trim(), 250);
  const { data } = useQuery({
    queryKey: ['known-customers', q],
    queryFn: () => fetchApi<KnownCustomer[]>(`/customers/lookup?q=${encodeURIComponent(q)}`),
    enabled: enabled && q.length >= 3,
    staleTime: 30_000,
    retry: false,
  });
  return Array.isArray(data) ? data : [];
}
