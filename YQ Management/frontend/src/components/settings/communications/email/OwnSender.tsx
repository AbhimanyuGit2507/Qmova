import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { extractDomainHostLabel } from '@yq/shared';
import { fetchApi } from '@/lib/api';
import { Badge, Button, ConfirmDialog, Field, Input, Notice } from '@/components/ui';
import { DnsRecordList } from '../../DnsRecordList';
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
  onRemoved,
}: {
  kind: 'CUSTOM_EMAIL' | 'CUSTOM_DOMAIN';
  settings: EmailSettings;
  fromEmail: string;
  onFromEmail: (value: string) => void;
  onRemoved: () => void;
}) {
  const queryClient = useQueryClient();
  const byDomain = kind === 'CUSTOM_DOMAIN';
  // One at a time: an address on a confirmed domain belongs to the domain.
  const saved = (byDomain ? settings.customDomain : settings.customDomain ? null : settings.customFromEmail) ?? '';
  const [value, setValue] = useState(saved);
  const [removing, setRemoving] = useState(false);
  const confirmed = Boolean(saved) && settings.sesVerificationStatus === 'SUCCESS';
  const notIncluded = settings.sesVerificationStatus === 'NOT_INCLUDED';
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['communication', 'email', 'settings'] });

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
    onSuccess: (res, path) => {
      refresh();
      if (res.success === false) toast.error(res.error || 'That did not work. Try again.');
      else if (res.status === 'SUCCESS') toast.success('Confirmed. Your emails can now come from it.');
      else if (!byDomain) toast.info('We sent a link to that inbox. Open it, then click Check again.');
      else if (path === 'start') toast.info('Now add the records below where you bought the domain.');
      else toast.info('Not everything is there yet. It can take up to a day.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'That did not work. Try again.'),
  });

  const remove = useMutation({
    mutationFn: () => fetchApi('/communication/email/domain', { method: 'DELETE' }),
    onSuccess: () => {
      setRemoving(false);
      setValue('');
      onRemoved();
      refresh();
      toast.success('Emails come from our address again.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not remove it. Try again.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label={byDomain ? 'Your domain' : 'Your email address'} className="flex-1">
          <Input
            type={byDomain ? 'text' : 'email'}
            inputMode={byDomain ? 'url' : 'email'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={byDomain ? 'yourbusiness.co.za' : 'hello@yourbusiness.co.za'}
          />
        </Field>
        {value.trim() !== saved || !saved ? (
          <Button type="button" disabled={!value.trim()} loading={ask.isPending} onClick={() => ask.mutate('start')}>
            {byDomain ? 'Use this domain' : 'Confirm it is yours'}
          </Button>
        ) : (
          <>
            {!confirmed && !notIncluded && (
              <Button type="button" loading={ask.isPending} onClick={() => ask.mutate('check')}>
                Check again
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => setRemoving(true)}>
              Remove
            </Button>
          </>
        )}
      </div>
      {saved && (
        <Badge dot tone={confirmed ? 'success' : 'warning'} className="whitespace-normal">
          {confirmed
            ? 'Confirmed'
            : notIncluded
              ? 'Not in your plan. Emails come from our address.'
              : 'Not confirmed yet. Until then emails come from our address.'}
        </Badge>
      )}
      {confirmed && settings.ownSenderError && (
        <Notice tone="warning" title="The last email came from our address">
          {settings.ownSenderError} We keep trying yours first.
        </Notice>
      )}
      {byDomain && settings.dnsRecords.length > 0 && !confirmed && (
        <div className="space-y-3">
          <p className="text-sm text-on-surface-variant">
            Add these where you bought the domain, next to what is already there. It can take up to a day. We keep checking, so
            you can close this page.
          </p>
          <DnsRecordList
            records={settings.dnsRecords.map((r) => ({ ...r, host: extractDomainHostLabel(r.name) }))}
          />
        </div>
      )}
      {byDomain && confirmed && (
        <Field label="Address emails come from" hint={`Must end in @${saved}. Click Save changes when you change it.`}>
          <Input
            type="email"
            value={fromEmail}
            onChange={(e) => onFromEmail(e.target.value)}
            placeholder={`bookings@${saved}`}
          />
        </Field>
      )}
      <ConfirmDialog
        open={removing}
        danger
        title={`Stop sending from ${saved}?`}
        confirmLabel="Stop using it"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setRemoving(false)}
      >
        Emails to customers come from our address again, with your business name on them.
      </ConfirmDialog>
    </div>
  );
}
