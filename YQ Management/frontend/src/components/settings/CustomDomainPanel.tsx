import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ExternalLink, Globe, RefreshCw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, buttonVariants, ConfirmDialog, Field, Input, Notice, Select, SelectItem, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';
import { DnsRecordList } from './DnsRecordList';

type Provider = 'hostinger' | 'namecheap' | 'cloudflare' | 'godaddy' | 'direct';

interface DomainStatus {
  domain: string | null;
  status: 'NONE' | 'PENDING_DNS' | 'VERIFIED' | 'PAUSED';
  isApex: boolean;
  registrableDomain: string | null;
  detectedProvider: Provider;
  lastCheckedAt: string | null;
  error: string | null;
  checks: { routingOk: boolean; ownershipOk: boolean; httpsReady: boolean; viaProxy: boolean };
  recommendedRecords: { type: string; host: string; value: string; required: boolean; purpose: string }[];
}

const PROVIDERS: Record<Provider, { label: string; steps: string[]; note?: string }> = {
  hostinger: {
    label: 'Hostinger',
    steps: ['Log in to Hostinger and open Domains.', 'Click Manage next to your domain, then DNS / Nameservers.', 'Add each record below and save.'],
  },
  namecheap: {
    label: 'Namecheap',
    steps: ['Log in to Namecheap and open Domain List.', 'Click Manage next to your domain, then Advanced DNS.', 'Click Add New Record for each record below and save.'],
  },
  cloudflare: {
    label: 'Cloudflare',
    steps: ['Log in to Cloudflare and open your domain.', 'Open DNS, then Records.', 'Click Add record for each record below and save.'],
    note: 'Switch the orange cloud off (DNS only) for the first record. It is the simplest way to get the secure padlock.',
  },
  godaddy: {
    label: 'GoDaddy',
    steps: ['Log in to GoDaddy and open My Products.', 'Click DNS next to your domain.', 'Click Add New Record for each record below and save.'],
  },
  direct: {
    label: 'Somewhere else',
    steps: ['Log in where you bought your domain.', 'Open the DNS settings. They can also be called DNS zone or name records.', 'Add each record below and save.'],
  },
};

function Step({ done, title, text }: { done: boolean; title: string; text: string }) {
  const Icon = done ? CheckCircle2 : AlertCircle;
  return (
    <li className="flex items-start gap-3 rounded-lg border border-border p-3">
      <Icon className={cn('mt-0.5 size-4 shrink-0', done ? 'text-success' : 'text-warning')} aria-hidden />
      <span>
        <span className="block text-sm font-medium text-on-surface">{title}</span>
        <span className="block text-xs text-on-surface-variant">{text}</span>
      </span>
    </li>
  );
}

const cleanHost = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .split(/[/?#]/)[0];

export function CustomDomainPanel({
  tenantId,
  isEntitled,
  onRequestUpgrade,
}: {
  tenantId: string;
  isEntitled: boolean;
  onRequestUpgrade?: () => void;
}) {
  const queryClient = useQueryClient();
  const key = ['tenant', tenantId, 'custom-domain'];
  const [input, setInput] = useState('');
  const [chosenProvider, setChosenProvider] = useState<Provider | null>(null);
  const [asking, setAsking] = useState<'change' | 'remove' | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<DomainStatus>({
    queryKey: key,
    queryFn: () => fetchApi(`/tenant/${tenantId}/custom-domain`) as Promise<DomainStatus>,
    enabled: Boolean(tenantId),
    // We look by ourselves every few minutes: show it when it starts to work.
    refetchInterval: (query) => (query.state.data?.status === 'PENDING_DNS' ? 20_000 : false),
  });

  const saved = (status: DomainStatus) => {
    queryClient.setQueryData(key, status);
    queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
  };
  const failed = (fallback: string) => (err: AnyFixMe) => toast.error(err?.message || fallback);

  const connect = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${tenantId}/custom-domain`, {
        method: 'POST',
        body: JSON.stringify({ domain: input.trim() }),
      }) as Promise<DomainStatus>,
    onSuccess: (res) => {
      saved(res);
      setInput('');
      setAsking(null);
      toast.success('Saved. Now add the records below where you bought the domain.');
    },
    onError: () => setAsking(null),
  });

  const check = useMutation({
    mutationFn: () => fetchApi(`/tenant/${tenantId}/custom-domain/verify`, { method: 'POST' }) as Promise<DomainStatus>,
    onSuccess: (res) => {
      saved(res);
      if (res.status === 'VERIFIED' && !res.error) toast.success(`${res.domain} works.`);
      else toast.warning(res.error || 'Not there yet. Changes can take up to an hour.');
    },
    onError: failed('We could not check. Try again in a minute.'),
  });

  const remove = useMutation({
    mutationFn: () => fetchApi(`/tenant/${tenantId}/custom-domain`, { method: 'DELETE' }),
    onSuccess: () => {
      setAsking(null);
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Links use our address again.');
    },
    onError: failed('Could not remove it. Try again.'),
  });

  const domain = data?.domain;
  const works = data?.status === 'VERIFIED';
  const paused = data?.status === 'PAUSED';
  const provider = chosenProvider ?? data?.detectedProvider ?? 'direct';
  const guide = PROVIDERS[provider];
  const typed = cleanHost(input);

  const records = data && domain && (
    <div className="space-y-4">
      <Field label="Where did you buy the domain?">
        <Select value={provider} onValueChange={(v) => v && setChosenProvider(v as Provider)}>
          {(Object.keys(PROVIDERS) as Provider[]).map((id) => (
            <SelectItem key={id} value={id}>
              {PROVIDERS[id].label}
            </SelectItem>
          ))}
        </Select>
      </Field>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-on-surface-variant">
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide.note && <p className="text-sm text-on-surface-variant">{guide.note}</p>}
      <DnsRecordList records={data.recommendedRecords.map((r) => ({ ...r, optional: !r.required }))} />
    </div>
  );

  return (
    <section id="custom-domain" className="scroll-mt-24 space-y-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-surface">
            <Globe className="size-4 text-primary" aria-hidden />
            Your own web address
            {works && (
              <Badge tone="success" size="sm">
                Working
              </Badge>
            )}
            {paused && (
              <Badge tone="warning" size="sm">
                Not in your plan
              </Badge>
            )}
            {data?.status === 'PENDING_DNS' && (
              <Badge tone="warning" size="sm">
                Not connected yet
              </Badge>
            )}
          </h3>
          <p className="mt-1 text-xs text-on-surface-variant">
            Customers book on an address you own, for example book.yourbusiness.co.za. They see your name, not ours.
          </p>
        </div>
        {!isEntitled && (
          <Button type="button" variant="outline" size="sm" onClick={() => onRequestUpgrade?.()}>
            <Sparkles className="size-3.5 text-warning" />
            See plans
          </Button>
        )}
      </div>

      {isLoading && isEntitled && <Spinner />}
      {isError && isEntitled && (
        <Notice tone="danger" title="We could not load your address">
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </Notice>
      )}

      {domain && data && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 break-all text-base font-semibold text-on-surface">{domain}</p>
            <div className="flex flex-wrap gap-2">
              {works && (
                <a
                  href={`https://${domain}/booking`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                  Open booking page
                </a>
              )}
              {isEntitled && (
                <Button type="button" size="sm" loading={check.isPending} onClick={() => check.mutate()}>
                  <RefreshCw className="size-3.5" />
                  Check now
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={() => setAsking('remove')}>
                Remove
              </Button>
            </div>
          </div>

          {paused && (
            <Notice tone="warning" title="Your plan does not include your own web address">
              Visitors to {domain} go on to our address for your business, so links you shared keep working.
            </Notice>
          )}
          {works && !isEntitled && (
            <Notice tone="warning" title="Your plan no longer includes this">
              {domain} works for two weeks after your plan changed. After that, visitors go on to our address for your business.
            </Notice>
          )}
          {works && data.error && (
            <Notice tone="warning" title="Something changed at your domain">
              {data.error} If it stays like this for an hour, links in your messages use our address again.
            </Notice>
          )}

          {data.status === 'PENDING_DNS' && (
            <>
              <ul className="grid gap-2 sm:grid-cols-3">
                <Step
                  done={data.checks.routingOk}
                  title="Points to us"
                  text={data.checks.routingOk ? (data.checks.viaProxy ? 'Yes, through Cloudflare' : 'Yes') : 'Not yet'}
                />
                <Step
                  done={data.checks.ownershipOk}
                  title="It is yours"
                  text={data.checks.ownershipOk ? 'Confirmed' : 'Not confirmed yet'}
                />
                <Step
                  done={data.checks.httpsReady}
                  title="Secure padlock"
                  text={data.checks.httpsReady ? 'On, and renews by itself' : 'We add it when the rest is done'}
                />
              </ul>
              {data.error && data.lastCheckedAt && <Notice tone="warning">{data.error}</Notice>}
              {data.isApex && (
                <Notice tone="info" title="Do you have a website on this address?">
                  It would be replaced by your booking page. To keep your website, use book.{data.registrableDomain} here
                  instead. Your email keeps working either way.
                </Notice>
              )}
              {records}
              <p className="text-xs text-on-surface-variant">
                We check every few minutes and email you when it works. You can close this page.
              </p>
            </>
          )}

          {works && (
            <details className="group">
              <summary className="min-h-11 cursor-pointer content-center text-sm font-medium text-on-surface sm:min-h-9">
                Show the records
              </summary>
              <div className="pt-2">{records}</div>
            </details>
          )}
          {works && !data.isApex && (
            <p className="text-xs text-on-surface-variant">
              Have a website on {data.registrableDomain}? Add a “Book now” button there that opens https://{domain}/booking.
            </p>
          )}
        </div>
      )}

      {isEntitled && data && (
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-start"
          onSubmit={(e) => {
            e.preventDefault();
            if (!typed) return;
            if (works && typed !== domain) setAsking('change');
            else connect.mutate();
          }}
        >
          <Field
            label={domain ? 'Use another address' : 'The address you want to use'}
            hint={typed ? `Customers will open https://${typed}/booking` : undefined}
            className="flex-1"
          >
            <Input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="book.yourbusiness.co.za"
            />
          </Field>
          <Button
            type="submit"
            variant={domain ? 'outline' : 'default'}
            className="sm:mt-7"
            loading={connect.isPending}
            disabled={!typed}
          >
            {domain ? 'Change address' : 'Connect'}
          </Button>
        </form>
      )}

      {connect.isError && (
        <Notice tone="danger" title="We could not save that address">
          <span className="select-text break-words">{(connect.error as Error).message}</span>
        </Notice>
      )}

      <ConfirmDialog
        open={asking === 'change'}
        title={`Change to ${typed}?`}
        confirmLabel="Change address"
        loading={connect.isPending}
        onConfirm={() => connect.mutate()}
        onClose={() => setAsking(null)}
      >
        {domain} stops working straight away, also in messages you already sent. Links use our address until {typed} works.
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === 'remove'}
        danger
        title={`Stop using ${domain}?`}
        confirmLabel="Stop using it"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setAsking(null)}
      >
        {works
          ? 'Links to it stop working, also in messages you already sent. New messages use our address.'
          : 'You can add it again later.'}
      </ConfirmDialog>
    </section>
  );
}
