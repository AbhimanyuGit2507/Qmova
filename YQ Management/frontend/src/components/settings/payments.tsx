import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, ExternalLink, Landmark, Store, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { ConfirmModal } from '../modals/ConfirmModal';
import PlatformFeeCard from './platform-fee-card';
import {
  Badge,
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Switch,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

type Provider = 'paystack' | 'stripe';

const NAMES: Record<Provider, string> = { paystack: 'your South African bank account', stripe: 'Stripe' };

/** Everything that changes how the business is paid, then reads it back. */
function usePaymentAction<T = void>(path: string, body?: (value: T) => unknown, done?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: T) =>
      fetchApi(`/tenant-payments/${path}`, { method: 'POST', body: JSON.stringify(body?.(value) ?? {}) }),
    onSuccess: () => {
      if (done) toast.success(done);
      void queryClient.invalidateQueries({ queryKey: ['tenant-payment-status'] });
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Not saved. Please try again.'),
  });
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium text-on-surface">{children}</dd>
    </div>
  );
}

export default function PaymentsSettings() {
  const [disconnecting, setDisconnecting] = useState<Provider | null>(null);
  const { data: status, isLoading, isError, refetch } = useQuery<AnyFixMe>({
    queryKey: ['tenant-payment-status'],
    queryFn: () => fetchApi('/tenant-payments/status'),
  });

  const toggle = usePaymentAction<boolean>('toggle-enabled', (enabled) => ({ enabled }), 'Saved');
  const choose = usePaymentAction<Provider>('select-provider', (provider) => ({ provider }), 'Saved');
  const resetBank = usePaymentAction('paystack/reset', undefined, 'Bank account disconnected');
  const resetStripe = usePaymentAction('reset', undefined, 'Stripe disconnected');
  const connectStripe = useMutation({
    mutationFn: () => fetchApi('/tenant-payments/connect', { method: 'POST' }),
    onSuccess: (data: AnyFixMe) => {
      if (data?.url) window.location.href = data.url;
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Stripe could not be opened. Please try again.'),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );
  }
  if (isError || !status) {
    return (
      <Notice
        tone="danger"
        title="Your payment settings could not be loaded"
        action={
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        }
      >
        Nothing was changed.
      </Notice>
    );
  }

  const bank = status.paystack;
  const stripe = status.stripe;
  const connected = bank.connected || stripe.connected;
  const on = connected && status.isOnlinePaymentsEnabled;
  const inUse: Provider = status.provider === 'stripe' ? 'stripe' : 'paystack';

  const badge = (provider: Provider) => {
    if (!status[provider].connected) return null;
    if (provider !== inUse) {
      return (
        <Button type="button" size="sm" variant="outline" loading={choose.isPending} onClick={() => choose.mutate(provider)}>
          Use this one
        </Button>
      );
    }
    return (
      <Badge tone={on ? 'success' : 'neutral'} size="sm" dot>
        {on ? 'In use' : 'Paused'}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Wallet strokeWidth={1.75} />}
          title="Let customers pay online"
          description={
            connected
              ? 'By card, Apple Pay or instant EFT. While this is off, customers pay at the desk.'
              : 'By card, Apple Pay or instant EFT. Connect an account below to switch this on.'
          }
          actions={
            <Switch
              aria-label="Let customers pay online"
              checked={on}
              disabled={!connected || toggle.isPending}
              onCheckedChange={(next) => toggle.mutate(next)}
            />
          }
        />
        {connected && status.isTestMode && (
          <SectionCardBody>
            <Notice tone="info" title="Test mode">
              No real money moves yet. Ask Qmova support to go live.
            </Notice>
          </SectionCardBody>
        )}
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Landmark strokeWidth={1.75} />}
          title="South African bank account"
          description="Money is paid out to your own bank account. You do not need to register anywhere else."
          actions={badge('paystack')}
        />
        <SectionCardBody>
          {bank.connected ? (
            <div className="space-y-4">
              <dl className="grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-3">
                <Detail label="Bank">{bank.bankName || 'South African bank'}</Detail>
                <Detail label="Account number">
                  <span className="tabular-nums">{bank.accountNumberMasked}</span>
                </Detail>
                <Detail label="In the name of">{bank.accountName || '—'}</Detail>
              </dl>
              <Button type="button" variant="outline" size="sm" onClick={() => setDisconnecting('paystack')}>
                Change or disconnect
              </Button>
            </div>
          ) : (
            <BankForm />
          )}
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<CreditCard strokeWidth={1.75} />}
          title="Stripe"
          description="For businesses registered outside South Africa, for example in the UK, the US or the EU."
          actions={badge('stripe')}
        />
        <SectionCardBody className="space-y-4">
          {stripe.connected ? (
            <>
              {!(stripe.chargesEnabled && stripe.payoutsEnabled) && (
                <Notice
                  tone="warning"
                  title={stripe.chargesEnabled ? 'Stripe cannot pay out to you yet' : 'Stripe still needs some details'}
                  action={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={connectStripe.isPending}
                      onClick={() => connectStripe.mutate()}
                    >
                      Finish in Stripe
                    </Button>
                  }
                >
                  Customers cannot pay online with Stripe until this is done.
                </Notice>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <Button type="button" variant="outline" size="sm" onClick={() => setDisconnecting('stripe')}>
                  Disconnect
                </Button>
                <a
                  href={status.isTestMode ? 'https://dashboard.stripe.com/test' : 'https://dashboard.stripe.com'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  Open Stripe
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </>
          ) : (
            <Button type="button" variant="outline" loading={connectStripe.isPending} onClick={() => connectStripe.mutate()}>
              Connect Stripe
            </Button>
          )}
        </SectionCardBody>
      </SectionCard>

      {/* Only Stripe takes the fee out of a payment; Paystack payments have none. */}
      {stripe.connected && inUse === 'stripe' && <PlatformFeeCard currency={status.currency} />}

      <Notice tone="info" icon={<Store />} title="Paying at the desk">
        Your team records cash, card machine or EFT payments on the visit. When a service must be paid is set per service,
        under{' '}
        <Link href="/dashboard/settings/operations" className="font-medium underline">
          Services
        </Link>
        .
      </Notice>

      <ConfirmModal
        isOpen={disconnecting !== null}
        onClose={() => setDisconnecting(null)}
        onConfirm={() => {
          if (disconnecting === 'stripe') resetStripe.mutate();
          else resetBank.mutate();
          setDisconnecting(null);
        }}
        title={`Disconnect ${NAMES[disconnecting ?? 'paystack']}?`}
        description={
          status[disconnecting === 'stripe' ? 'paystack' : 'stripe'].connected
            ? `Online payments go to ${NAMES[disconnecting === 'stripe' ? 'paystack' : 'stripe']} from now on.`
            : 'Customers cannot pay online until you connect an account again. They can still pay at the desk.'
        }
        confirmText="Disconnect"
        variant="danger"
      />
    </div>
  );
}

/** The account the money goes to. A wrong digit sends it to a stranger, so it is read back. */
function BankForm() {
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [checking, setChecking] = useState(false);
  const { data: banks = [] } = useQuery<{ name: string; code: string }[]>({
    queryKey: ['sa-banks-list'],
    queryFn: async () => (await fetchApi('/tenant-payments/banks')) ?? [],
  });
  const bankName = banks.find((b) => b.code === bankCode)?.name ?? '';
  const connect = usePaymentAction(
    'paystack/connect',
    () => ({ bankCode, bankName, accountNumber, accountName: accountName.trim() }),
    'Bank account connected. Customers can now pay online.',
  );
  const complete = bankCode && accountNumber.length >= 6 && accountName.trim();

  return (
    <form
      className="max-w-xl space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (complete) setChecking(true);
        else toast.error('Fill in your bank, account number and the name on the account.');
      }}
    >
      <Field label="Bank">
        <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={cn(fieldBase, 'h-11 cursor-pointer')}>
          <option value="">Choose your bank</option>
          {banks.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Account number">
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={accountNumber}
          maxLength={16}
          onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
          className="tabular-nums"
        />
      </Field>
      <Field label="Name on the account">
        <Input
          value={accountName}
          maxLength={80}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="As on your bank statement"
        />
      </Field>
      <Button type="submit" loading={connect.isPending}>
        Connect bank account
      </Button>
      <ConfirmModal
        isOpen={checking}
        onClose={() => setChecking(false)}
        onConfirm={() => {
          setChecking(false);
          connect.mutate();
        }}
        title="Is this the right account?"
        description={`${bankName}, account ${accountNumber}, ${accountName.trim()}. Money from customers is paid out here, so check it against your bank statement.`}
        confirmText="Yes, connect it"
        cancelText="Change it"
        variant="primary"
      />
    </form>
  );
}
