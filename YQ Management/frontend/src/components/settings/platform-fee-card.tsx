import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Percent } from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';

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
    <SectionCard>
      <SectionCardHeader
        icon={<Percent strokeWidth={1.75} />}
        title="Platform Fee"
        description="Applied automatically on online customer payments."
      />
      <SectionCardBody className="space-y-1">
        {data.configured ? (
          <p className="text-sm font-medium text-on-surface tabular-nums">
            {(data.bps / 100).toFixed(2)}%
            {data.fixedMinor > 0 ? ` + ${currency} ${money(data.fixedMinor)}` : ''} per online payment
            {data.capMinor != null ? `, capped at ${currency} ${money(data.capMinor)}` : ''}.
          </p>
        ) : (
          <p className="text-sm font-medium text-on-surface tabular-nums">
            Standard 5.00% platform fee applies to online payments.
          </p>
        )}
        <p className="text-xs text-on-surface-variant">
          Managed by your account representative. Contact support to adjust rates.
        </p>
      </SectionCardBody>
    </SectionCard>
  );
}
