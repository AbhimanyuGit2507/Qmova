import { Globe, MapPin } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Tabs } from '@/components/ui';
import { fetchApi } from '../../lib/api';
import { REGION_CURRENCY, type CheckoutRegion } from './checkout';
import type { BillingInterval } from './plan-display';

/** Region and interval for the plan lists; the region follows the visitor. */
export function usePlanPicker() {
  const [interval, setInterval] = useState<BillingInterval>('monthly');
  const [picked, setRegion] = useState<CheckoutRegion | null>(null);
  const { data: geo } = useQuery<{ countryCode?: string } | null>({
    queryKey: ['geo-detection'],
    queryFn: () => fetchApi('/payments/detect-geo'),
    staleTime: 1000 * 60 * 30,
  });
  const detected: CheckoutRegion =
    geo?.countryCode && geo.countryCode !== 'ZA' ? 'GLOBAL' : 'ZA';
  const region = picked ?? detected;
  return {
    interval,
    setInterval,
    region,
    setRegion,
    currency: REGION_CURRENCY[region],
    countryCode: region === 'ZA' ? 'ZA' : geo?.countryCode,
  };
}

export function PlanPickerControls({
  picker,
}: {
  picker: ReturnType<typeof usePlanPicker>;
}) {
  return (
    <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <Tabs
        variant="pills"
        aria-label="Billing region"
        value={picker.region}
        onChange={picker.setRegion}
        items={[
          {
            id: 'ZA',
            label: 'South Africa (rand, by EFT)',
            icon: <MapPin className="size-3.5" />,
          },
          {
            id: 'GLOBAL',
            label: 'Other countries (US dollars, by card)',
            icon: <Globe className="size-3.5" />,
          },
        ]}
      />
      <Tabs
        variant="pills"
        aria-label="Billing interval"
        value={picker.interval}
        onChange={picker.setInterval}
        items={[
          { id: 'monthly', label: 'Monthly' },
          { id: 'yearly', label: 'Yearly' },
        ]}
      />
    </div>
  );
}

export function paymentNote(region: CheckoutRegion): string {
  return region === 'ZA'
    ? 'You pay by instant EFT with Ozow. It does not renew by itself; pay again before the period ends to carry on. The price shown is what you pay.'
    : 'You pay by card with Stripe. It renews by itself until you cancel. The price shown is what you pay.';
}
