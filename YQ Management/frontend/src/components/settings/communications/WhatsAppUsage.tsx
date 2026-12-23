import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import {
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '../../ui';

interface Usage {
  billableTotal: number;
  byCategory: { category: string; count: number }[];
  recentFailures: {
    id: string;
    recipient: string;
    errorReason: string | null;
    emailedAt: string | null;
  }[];
}

const CATEGORY: Record<string, string> = {
  utility: 'Booking and visit updates',
  authentication: 'Verification codes',
  marketing: 'Promotions',
  service: 'Replies to customers',
};

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** What WhatsApp counted as chargeable. No prices: WhatsApp sets and bills those. */
export function WhatsAppUsage() {
  const [month, setMonth] = useState(thisMonth);
  const { data } = useQuery({
    queryKey: ['whatsapp', 'usage', month],
    queryFn: () => fetchApi<Usage>(`/whatsapp/usage?month=${month}`),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });

  return (
    <SectionCard>
      <SectionCardHeader
        title="Messages WhatsApp charged for"
        description="Counted from WhatsApp's own delivery reports. Your invoice from WhatsApp is the final figure."
        actions={
          <Field label="Month">
            <Input
              type="month"
              value={month}
              max={thisMonth()}
              onChange={(e) => setMonth(e.target.value)}
            />
          </Field>
        }
      />
      <SectionCardBody className="space-y-5 text-sm">
        {data && (
          <>
            <p className="text-on-surface">
              <strong className="text-lg">{data.billableTotal}</strong>{' '}
              {data.billableTotal === 1 ? 'message' : 'messages'} this month
            </p>
            {data.byCategory.length > 0 && (
              <ul className="divide-y divide-border">
                {data.byCategory.map((row) => (
                  <li key={row.category} className="flex justify-between py-2">
                    <span>{CATEGORY[row.category] || 'Other'}</span>
                    <span className="font-semibold">{row.count}</span>
                  </li>
                ))}
              </ul>
            )}
            {data.recentFailures.length > 0 && (
              <div>
                <h3 className="font-semibold text-on-surface">Recent messages that did not arrive</h3>
                <ul className="mt-2 divide-y divide-border">
                  {data.recentFailures.map((failure) => (
                    <li key={failure.id} className="py-2">
                      <span className="font-medium">+{failure.recipient}</span>
                      <span className="block text-on-surface-variant">
                        {failure.errorReason || 'The message could not be delivered.'}
                        {failure.emailedAt && ' The customer was emailed instead.'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </SectionCardBody>
    </SectionCard>
  );
}
