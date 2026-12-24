import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Field, Input } from '@/components/ui';
import type { EmailSettings } from './types';

type Answer = { success?: boolean; status?: string; error?: string };

/**
 * Sending from an address or domain the business owns. It has to prove that it
 * is theirs first, so these are saved by confirming them, not by "Save".
 */
export function OwnSender({
  kind,
  settings,
  fromEmail,
  onFromEmail,
}: {
  kind: 'CUSTOM_EMAIL' | 'CUSTOM_DOMAIN';
  settings: EmailSettings;
  fromEmail: string;
  onFromEmail: (value: string) => void;
}) {
  const queryClient = useQueryClient();
  const byDomain = kind === 'CUSTOM_DOMAIN';
  const saved = (byDomain ? settings.customDomain : settings.customFromEmail) ?? '';
  const [value, setValue] = useState(saved);
  const confirmed = Boolean(saved) && value === saved && settings.sesVerificationStatus === 'SUCCESS';

  const ask = useMutation({
    mutationFn: (path: 'start' | 'check') =>
      (path === 'check'
        ? fetchApi('/communication/email/verify-status', { method: 'POST' })
        : byDomain
          ? fetchApi('/communication/email/domain/verify', {
              method: 'POST',
              body: JSON.stringify({ domain: value.trim().toLowerCase() }),
            })
          : fetchApi('/communication/email/identity/verify', {
              method: 'POST',
              body: JSON.stringify({ email: value.trim() }),
            })) as Promise<Answer>,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'email', 'settings'] });
      if (res.success === false) toast.error(res.error || 'That did not work. Try again.');
      else if (res.status === 'SUCCESS') toast.success('Confirmed. Your emails can now come from it.');
      else if (byDomain) toast.info('Not confirmed yet. Add the records below where you bought the domain.');
      else toast.info('We sent a link to that inbox. Open it, then click Check again.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'That did not work. Try again.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label={byDomain ? 'Your domain' : 'Your email address'} className="flex-1">
          <Input
            type={byDomain ? 'text' : 'email'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={byDomain ? 'yourbusiness.co.za' : 'hello@yourbusiness.co.za'}
          />
        </Field>
        <Button type="button" disabled={!value.trim() || confirmed} loading={ask.isPending} onClick={() => ask.mutate('start')}>
          Confirm it is yours
        </Button>
        {saved && !confirmed && (
          <Button type="button" variant="outline" disabled={ask.isPending} onClick={() => ask.mutate('check')}>
            Check again
          </Button>
        )}
      </div>
      {saved && (
        <Badge dot tone={confirmed ? 'success' : 'warning'}>
          {confirmed ? 'Confirmed' : 'Not confirmed yet. Until then Qmova sends for you.'}
        </Badge>
      )}
      {byDomain && settings.dnsRecords.length > 0 && !confirmed && (
        <div className="space-y-2">
          <p className="text-sm text-on-surface-variant">
            Add these records where you bought the domain. It can take up to a day before they work.
          </p>
          {settings.dnsRecords.map((record) => (
            <dl
              key={record.name}
              className="grid gap-x-3 gap-y-1 rounded-lg border border-border bg-card p-3 text-xs sm:grid-cols-[4rem_1fr]"
            >
              {(['type', 'name', 'value'] as const).map((part) => (
                <div key={part} className="contents">
                  <dt className="capitalize text-on-surface-variant">{part}</dt>
                  <dd className="select-all break-all font-mono text-on-surface">{record[part]}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      )}
      {byDomain && confirmed && (
        <Field label="Address emails come from" hint={`Must end in @${saved}.`}>
          <Input
            type="email"
            value={fromEmail}
            onChange={(e) => onFromEmail(e.target.value)}
            placeholder={`bookings@${saved}`}
          />
        </Field>
      )}
    </div>
  );
}
