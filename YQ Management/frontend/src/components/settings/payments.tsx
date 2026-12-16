import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  CreditCard,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Landmark,
  Lock,
  Check,
  Power,
  Wallet,
  Store,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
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
  Tabs,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface SouthAfricanBank {
  name: string;
  code: string;
  slug: string;
}

const DEFAULT_SA_BANKS: SouthAfricanBank[] = [
  { name: 'Capitec Bank', code: '679000', slug: 'capitec-bank' },
  { name: 'First National Bank (FNB)', code: '250655', slug: 'fnb' },
  { name: 'Standard Bank', code: '051001', slug: 'standard-bank' },
  { name: 'Nedbank', code: '198765', slug: 'nedbank' },
  { name: 'Absa Bank', code: '632005', slug: 'absa' },
  { name: 'TymeBank', code: '678910', slug: 'tymebank' },
  { name: 'Discovery Bank', code: '679910', slug: 'discovery-bank' },
  { name: 'Investec Bank', code: '580105', slug: 'investec-bank' },
  { name: 'African Bank', code: '430000', slug: 'african-bank' },
  { name: 'Bidvest Bank', code: '462005', slug: 'bidvest-bank' },
  { name: 'Sasfin Bank', code: '683000', slug: 'sasfin-bank' },
];

export default function PaymentsSettings() {
  const [activeTab, setActiveTab] = useState<'paystack' | 'stripe'>('paystack');
  const [isDisconnectModalOpen, setIsDisconnectModalOpen] = useState(false);

  const [selectedBankCode, setSelectedBankCode] = useState('679000');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);

  const { data: status, isLoading, refetch } = useQuery({
    queryKey: ['tenant-payment-status'],
    queryFn: () => fetchApi('/tenant-payments/status'),
  });

  const { data: banksData } = useQuery<SouthAfricanBank[]>({
    queryKey: ['sa-banks-list'],
    queryFn: async (): Promise<SouthAfricanBank[]> => {
      const res = await fetchApi('/tenant-payments/banks');
      return (res as SouthAfricanBank[]) || DEFAULT_SA_BANKS;
    },
    initialData: DEFAULT_SA_BANKS,
  });

  const banks = banksData && banksData.length > 0 ? banksData : DEFAULT_SA_BANKS;

  const toggleOnlinePaymentsMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      fetchApi('/tenant-payments/toggle-enabled', {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: (data: AnyFixMe) => {
      toast.success(
        data.isOnlinePaymentsEnabled
          ? 'Online customer payments enabled!'
          : 'Online payments disabled. Services will default to Pay at Counter.',
      );
      refetch();
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to update payment settings'),
  });

  const selectProviderMutation = useMutation({
    mutationFn: (provider: 'stripe' | 'paystack') =>
      fetchApi('/tenant-payments/select-provider', {
        method: 'POST',
        body: JSON.stringify({ provider }),
      }),
    onSuccess: (data: AnyFixMe) => {
      toast.success(
        `Active payment provider switched to ${data.provider === 'paystack' ? 'Paystack South Africa' : 'Stripe Connect'}`,
      );
      refetch();
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to switch payment provider'),
  });

  // Follow the saved provider when it loads or changes.
  const providerKey = `${status?.provider}:${status?.stripe?.connected}`;
  const [syncedProvider, setSyncedProvider] = useState('undefined:undefined');
  if (providerKey !== syncedProvider) {
    setSyncedProvider(providerKey);
    if (status?.provider === 'stripe' || (status?.stripe?.connected && status?.provider !== 'paystack')) {
      setActiveTab('stripe');
    } else if (status?.provider === 'paystack') {
      setActiveTab('paystack');
    }
  }

  const handleVerifyBank = async () => {
    if (!accountNumber || accountNumber.length < 6) {
      toast.error('Please enter a valid South African bank account number');
      return;
    }
    setIsVerifying(true);
    try {
      const res = await fetchApi('/tenant-payments/paystack/verify-bank', {
        method: 'POST',
        body: JSON.stringify({
          accountNumber: accountNumber.trim(),
          bankCode: selectedBankCode,
        }),
      });
      if (res.accountName) {
        setVerifiedName(res.accountName);
        if (!accountHolderName) {
          setAccountHolderName(res.accountName);
        }
        toast.success(`Account verified: ${res.accountName}`);
      }
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Could not verify bank account details');
    } finally {
      setIsVerifying(false);
    }
  };

  const connectPaystackMutation = useMutation({
    mutationFn: () => {
      const bank = banks.find((b) => b.code === selectedBankCode);
      return fetchApi('/tenant-payments/paystack/connect', {
        method: 'POST',
        body: JSON.stringify({
          bankCode: selectedBankCode,
          bankName: bank?.name || 'South African Bank',
          accountNumber: accountNumber.trim(),
          accountName: accountHolderName || verifiedName || 'Business Account',
        }),
      });
    },
    onSuccess: () => {
      toast.success('South African bank account successfully connected for direct payouts!');
      refetch();
    },
    onError: (err: AnyFixMe) => {
      toast.error(err?.message || 'Failed to connect bank account for payouts');
    },
  });

  const resetPaystackMutation = useMutation({
    mutationFn: () => fetchApi('/tenant-payments/paystack/reset', { method: 'POST' }),
    onSuccess: () => {
      toast.success('Payout bank account disconnected.');
      setAccountNumber('');
      setAccountHolderName('');
      setVerifiedName(null);
      refetch();
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to disconnect account'),
  });

  const connectStripeMutation = useMutation({
    mutationFn: () => fetchApi('/tenant-payments/connect', { method: 'POST' }),
    onSuccess: (data: { url?: string }) => {
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.success('Successfully refreshed Stripe connection');
        refetch();
      }
    },
    onError: () => toast.error('Failed to initiate Stripe connection'),
  });

  const resetStripeMutation = useMutation({
    mutationFn: () => fetchApi('/tenant-payments/reset', { method: 'POST' }),
    onSuccess: () => {
      toast.success('Stripe connection reset. You can now connect a new account.');
      refetch();
    },
    onError: () => toast.error('Failed to reset Stripe connection'),
  });

  const isOnlinePaymentsEnabled =
    status?.isOnlinePaymentsEnabled ?? status?.status === 'ENABLED';
  const isPaystackActive = Boolean(
    status?.paystack?.connected ||
      (status?.provider === 'paystack' && status?.status === 'ENABLED' && status?.accountId),
  );
  const isStripeActive = Boolean(
    status?.stripe?.connected ||
      (status?.provider === 'stripe' && status?.status === 'ENABLED' && status?.accountId),
  );
  const isCurrentlyConnected = isPaystackActive || isStripeActive;

  return (
    <div className="space-y-6">
      <PlatformFeeCard currency={status?.currency} />

      {/* Master Online Payments Toggle */}
      <SectionCard>
        <SectionCardHeader
          icon={<Wallet strokeWidth={1.75} />}
          title="Accept Online Customer Payments"
          description="Enable card checkout, Apple Pay, and instant bank transfers directly to your business account. When disabled, booking flows default to Pay at Counter."
          actions={
            <div className="flex items-center gap-3">
              <Badge tone={isOnlinePaymentsEnabled ? 'success' : 'neutral'} size="sm" dot>
                {isOnlinePaymentsEnabled ? 'Online Payments Active' : 'Paused'}
              </Badge>
              <Switch
                aria-label="Toggle online customer payments"
                checked={isOnlinePaymentsEnabled}
                disabled={toggleOnlinePaymentsMutation.isPending}
                onCheckedChange={(checked) => toggleOnlinePaymentsMutation.mutate(checked)}
              />
            </div>
          }
        />

        {!isOnlinePaymentsEnabled && (
          <SectionCardBody className="space-y-4 bg-surface-container-low/50">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <CreditCard className="size-3.5" />
                  Direct Settlement
                </p>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Funds settle directly into your bank account without intermediary payout holds.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                  <Landmark className="size-3.5" />
                  Capitec Pay & Instant EFT
                </p>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Support local bank apps alongside Visa, Mastercard, Apple Pay, and Google Pay.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <ShieldCheck className="size-3.5" />
                  Counter Fallback
                </p>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Customers always retain a Pay at Counter fallback if an external card network drops.
                </p>
              </div>
            </div>

            <div>
              <Button
                type="button"
                size="sm"
                onClick={() => toggleOnlinePaymentsMutation.mutate(true)}
                loading={toggleOnlinePaymentsMutation.isPending}
              >
                <Power className="size-3.5" />
                Enable Online Payments Now
              </Button>
            </div>
          </SectionCardBody>
        )}
      </SectionCard>

      {/* Gateway Configuration */}
      {isOnlinePaymentsEnabled && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              variant="pills"
              value={activeTab}
              onChange={(tab) => {
                setActiveTab(tab);
                if (tab === 'paystack' && status?.paystack?.connected && status?.provider !== 'paystack') {
                  selectProviderMutation.mutate('paystack');
                }
                if (tab === 'stripe' && status?.stripe?.connected && status?.provider !== 'stripe') {
                  selectProviderMutation.mutate('stripe');
                }
              }}
              items={[
                {
                  id: 'paystack',
                  label: 'South Africa Direct Payout',
                  badge: (
                    <Badge tone="success" size="sm">
                      {status?.paystack?.connected ? 'Connected' : 'Recommended'}
                    </Badge>
                  ),
                },
                {
                  id: 'stripe',
                  label: 'International (Stripe Connect)',
                  badge: status?.stripe?.connected ? (
                    <Badge tone="success" size="sm">
                      Connected
                    </Badge>
                  ) : undefined,
                },
              ]}
            />

            <div className="flex items-center gap-2 px-1 text-xs text-on-surface-variant">
              <Badge tone={isCurrentlyConnected ? 'success' : 'warning'} size="sm" dot>
                {status?.provider === 'paystack'
                  ? 'Paystack South Africa'
                  : status?.provider === 'stripe'
                    ? 'Stripe Connect'
                    : isCurrentlyConnected
                      ? 'Configured'
                      : 'Not Connected'}
              </Badge>
            </div>
          </div>

          {activeTab === 'paystack' && (
            <SectionCard>
              <SectionCardHeader
                icon={<Landmark className="text-success" strokeWidth={1.75} />}
                title={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    South Africa Direct Bank Payouts
                    <Badge tone="success" size="sm">
                      <Sparkles className="size-3" />
                      No Gateway Account Needed
                    </Badge>
                  </span>
                }
                description="Accept cards, Apple Pay, and Capitec Pay / Instant EFT with daily bank deposits."
                actions={
                  isPaystackActive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setIsDisconnectModalOpen(true)}
                      disabled={resetPaystackMutation.isPending}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      {resetPaystackMutation.isPending ? 'Disconnecting...' : 'Switch Bank Account'}
                    </Button>
                  ) : undefined
                }
              />

              <SectionCardBody>
                {isLoading ? (
                  <div className="flex items-center gap-2.5 py-6 text-xs text-on-surface-variant">
                    <Spinner className="size-4" />
                    <span>Loading payout account status...</span>
                  </div>
                ) : isPaystackActive ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge tone="success" dot>
                        Active & Receiving Customer Payments
                      </Badge>
                      <code className="rounded-md border border-border bg-surface-container-low px-2.5 py-1 font-mono text-xs text-on-surface-variant">
                        Subaccount: {status?.paystack?.subaccountCode || status?.accountId}
                      </code>
                    </div>

                    <div className="max-w-xl rounded-xl border border-border bg-surface-container-low/50 p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-border pb-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-success">
                            Primary Payout Bank
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-on-surface">
                            {status?.paystack?.bankName || status?.bankName || 'South African Bank'}
                          </p>
                        </div>
                        <div className="flex size-9 items-center justify-center rounded-lg border border-border bg-success-soft text-success">
                          <Landmark className="size-4" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-xs text-on-surface-variant">Account Number</p>
                          <p className="mt-0.5 font-mono text-sm font-semibold text-on-surface">
                            {status?.paystack?.accountNumberMasked ||
                              status?.accountNumberMasked ||
                              '••••••••'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-on-surface-variant">Account Holder</p>
                          <p className="mt-0.5 truncate text-sm font-medium text-on-surface">
                            {status?.paystack?.accountName ||
                              status?.accountName ||
                              'Verified Tenant'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-on-surface-variant">
                        <span className="inline-flex items-center gap-1 font-medium text-success">
                          <Check className="size-3.5" />
                          Direct Payouts Active (ZAR)
                        </span>
                        <span>Daily Automated Settlement</span>
                      </div>
                    </div>

                    <p className="flex items-center gap-2 text-xs text-on-surface-variant">
                      <ShieldCheck className="size-4 text-success shrink-0" />
                      Secured by Paystack. Deposits clear through the South African Reserve Bank network.
                    </p>
                  </div>
                ) : (
                  <div className="max-w-xl space-y-5">
                    <Notice tone="success" icon={<CheckCircle2 />} title="Zero Third-Party Registration">
                      Enter your local South African bank account below to start accepting customer payments immediately.
                    </Notice>

                    <div className="space-y-4">
                      <Field label="South African Bank">
                        <select
                          value={selectedBankCode}
                          onChange={(e) => {
                            setSelectedBankCode(e.target.value);
                            setVerifiedName(null);
                          }}
                          className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                        >
                          {banks.map((b) => (
                            <option key={b.code} value={b.code}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Account Number">
                        <div className="flex gap-2">
                          <Input
                            type="text"
                            value={accountNumber}
                            onChange={(e) => {
                              setAccountNumber(e.target.value);
                              setVerifiedName(null);
                            }}
                            placeholder="e.g. 1054893201"
                            className="flex-1 font-mono"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleVerifyBank}
                            disabled={isVerifying || !accountNumber}
                            loading={isVerifying}
                          >
                            Verify
                          </Button>
                        </div>
                      </Field>

                      {verifiedName && (
                        <Notice tone="success" icon={<Check />}>
                          Verified account holder: <strong>{verifiedName}</strong>
                        </Notice>
                      )}

                      <Field label="Account Holder / Business Name">
                        <Input
                          type="text"
                          value={accountHolderName}
                          onChange={(e) => setAccountHolderName(e.target.value)}
                          placeholder="e.g. All-American Burger Co."
                        />
                      </Field>

                      <Button
                        type="button"
                        variant="success"
                        block
                        onClick={() => connectPaystackMutation.mutate()}
                        disabled={!accountNumber}
                        loading={connectPaystackMutation.isPending}
                      >
                        <ShieldCheck className="size-4" />
                        Enable Instant Direct Payouts
                      </Button>
                    </div>
                  </div>
                )}
              </SectionCardBody>
            </SectionCard>
          )}

          {activeTab === 'stripe' && (
            <SectionCard>
              <SectionCardHeader
                icon={<CreditCard className="text-[#635BFF]" strokeWidth={1.75} />}
                title={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    Stripe Connect
                    <Badge tone="info" size="sm">
                      Global Standard
                    </Badge>
                  </span>
                }
                description="Accept international credit cards, Apple Pay, and Google Pay into your registered Stripe entity."
                actions={
                  isStripeActive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setIsDisconnectModalOpen(true)}
                      disabled={resetStripeMutation.isPending}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      {resetStripeMutation.isPending ? 'Resetting...' : 'Disconnect Account'}
                    </Button>
                  ) : undefined
                }
              />

              <SectionCardBody>
                {isLoading ? (
                  <div className="flex items-center gap-2.5 py-6 text-xs text-on-surface-variant">
                    <Spinner className="size-4" />
                    <span>Loading Stripe status...</span>
                  </div>
                ) : !isStripeActive ? (
                  <div className="max-w-xl space-y-4">
                    <Notice tone="info" icon={<ShieldCheck />} title="Stripe Connect Compliance">
                      Requires an incorporated entity in a Stripe-supported country (US, UK, EU, etc.). For South Africa, use the Direct Payout tab.
                    </Notice>

                    <Button
                      type="button"
                      onClick={() => connectStripeMutation.mutate()}
                      loading={connectStripeMutation.isPending}
                      className="bg-[#635BFF] hover:bg-[#5249EC] text-white"
                    >
                      <CreditCard className="size-4" />
                      Connect with Stripe
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge tone="success" dot>
                        Active & Receiving Payments
                      </Badge>
                      <code className="rounded-md border border-border bg-surface-container-low px-2.5 py-1 font-mono text-xs text-on-surface-variant">
                        {status?.stripe?.accountId || status?.accountId}
                      </code>
                    </div>

                    <div className="grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-xl border border-border bg-surface-container-low/50 p-4">
                        <div>
                          <p className="text-xs font-medium text-on-surface-variant">
                            Accepting Payments
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-on-surface">
                            {status?.stripe?.chargesEnabled || status?.chargesEnabled
                              ? 'Enabled'
                              : 'Disabled'}
                          </p>
                        </div>
                        {status?.stripe?.chargesEnabled || status?.chargesEnabled ? (
                          <CheckCircle2 className="size-4 text-success" />
                        ) : (
                          <AlertCircle className="size-4 text-warning" />
                        )}
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-border bg-surface-container-low/50 p-4">
                        <div>
                          <p className="text-xs font-medium text-on-surface-variant">
                            Bank Payouts
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-on-surface">
                            {status?.stripe?.payoutsEnabled || status?.payoutsEnabled
                              ? 'Enabled'
                              : 'Disabled'}
                          </p>
                        </div>
                        {status?.stripe?.payoutsEnabled || status?.payoutsEnabled ? (
                          <CheckCircle2 className="size-4 text-success" />
                        ) : (
                          <AlertCircle className="size-4 text-warning" />
                        )}
                      </div>
                    </div>

                    <div className="border-t border-border pt-4">
                      <a
                        href={
                          status?.isTestMode
                            ? 'https://dashboard.stripe.com/test'
                            : 'https://dashboard.stripe.com'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                      >
                        Go to Stripe Dashboard
                        <ExternalLink className="size-3.5" />
                      </a>
                    </div>
                  </div>
                )}
              </SectionCardBody>
            </SectionCard>
          )}
        </div>
      )}

      {/* Pay at Counter Policy Summary */}
      <SectionCard>
        <SectionCardHeader
          icon={<Store strokeWidth={1.75} />}
          title="Pay at Counter & On-Site Settlement"
          description="Verification gates and accepted payment methods for counter transactions."
          actions={
            <Badge tone="success" size="sm">
              <ShieldCheck className="size-3" />
              Enforced Gate Active
            </Badge>
          }
        />

        <SectionCardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface-container-low/50 p-4 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                <Lock className="size-3.5" />
                Check-in Payment Gate
              </p>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Counter-pay tickets require staff payment confirmation at the Service Desk before service starts.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-container-low/50 p-4 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Receipt className="size-3.5" />
                Multi-Tender Recording
              </p>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Record Cash, Card Terminal / POS, or EFT payments with receipt upload and WhatsApp delivery.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-container-low/50 p-4 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                <ShieldCheck className="size-3.5" />
                Zero Revenue Leakage
              </p>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Scanned passes highlight outstanding counter balances automatically at check-in.
              </p>
            </div>
          </div>

          <Notice tone="warning" icon={<AlertCircle />} title="Service-Level Payment Rules">
            Override prepayment, customer choice, or counter-only settlement per offering under{' '}
            <strong>Offerings → Services → Edit Service → Payments</strong>.
          </Notice>
        </SectionCardBody>
      </SectionCard>

      <ConfirmModal
        isOpen={isDisconnectModalOpen}
        onClose={() => setIsDisconnectModalOpen(false)}
        onConfirm={() => {
          if (activeTab === 'paystack') {
            resetPaystackMutation.mutate();
          } else {
            resetStripeMutation.mutate();
          }
          setIsDisconnectModalOpen(false);
        }}
        title="Disconnect Payout Account?"
        description="Disconnecting your account will pause online card and bank checkout on your public booking forms until a new bank account is linked."
        confirmText="Disconnect Account"
        variant="danger"
      />
    </div>
  );
}
