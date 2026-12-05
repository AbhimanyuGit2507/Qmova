import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';

interface TakeRate {
  configured: boolean;
  bps: number;
  fixedMinor: number;
  capMinor: number | null;
}

const money = (minor: number) => (minor / 100).toFixed(2);

/** Read-only summary of the platform fee on online customer payments. */
export default function PlatformFeeCard({ currency = 'ZAR' }: { currency?: string }) {
  const { data } = useQuery<TakeRate>({
    queryKey: ['tenant-take-rate'],
    queryFn: async () => (await fetchApi('/tenant-payments/take-rate')) as TakeRate,
  });

  if (!data) return null;

  return (
    <div className="bg-surface dark:bg-dark-surface border border-border dark:border-dark-border rounded-2xl p-6 shadow-sm">
      <h3 className="text-sm font-bold text-gray-900 dark:text-white">Platform fee</h3>
      {data.configured ? (
        <p className="mt-1 text-sm text-gray-600 dark:text-zinc-400">
          {(data.bps / 100).toFixed(2)}%
          {data.fixedMinor > 0 ? ` + ${currency} ${money(data.fixedMinor)}` : ''} per online payment
          {data.capMinor != null ? `, capped at ${currency} ${money(data.capMinor)}` : ''}.
        </p>
      ) : (
        <p className="mt-1 text-sm text-gray-600 dark:text-zinc-400">
          The standard platform fee applies to online payments.
        </p>
      )}
      <p className="mt-2 text-xs text-gray-400 dark:text-zinc-500">
        Set by your account manager. Contact support to change it.
      </p>
    </div>
  );
}
