import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  MessageSquare,
  QrCode,
  Send,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { useWhatsapp } from '../../../hooks/useWhatsapp';
import {
  Badge,
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Tabs,
} from '../../ui';

export default function WhatsAppConnect() {
  const queryClient = useQueryClient();

  const { data: tenant, isLoading: loadingTenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const { data: metaHealth } = useQuery({
    queryKey: ['whatsapp', 'meta', 'health'],
    queryFn: () => fetchApi('/whatsapp/meta/health'),
    refetchInterval: 30000,
  });


  const [provider, setProvider] = useState<'META_CLOUD' | 'EVOLUTION'>('META_CLOUD');
  const [metaToken, setMetaToken] = useState('');
  const [metaPhoneId, setMetaPhoneId] = useState('');
  const [metaWabaId, setMetaWabaId] = useState('');
  const [testWaPhone, setTestWaPhone] = useState('');
  const [testingWa, setTestingWa] = useState(false);

  const {
    statusQuery: evoStatusQuery,
    connectMutation: evoConnectMutation,
    disconnectMutation: evoDisconnectMutation,
  } = useWhatsapp();

  // pick the saved engine once the tenant loads (render-time, no effect)
  const [providerFrom, setProviderFrom] = useState<string | null>(null);
  if (tenant?.whatsappProvider && tenant.whatsappProvider !== providerFrom) {
    setProviderFrom(tenant.whatsappProvider);
    setProvider(tenant.whatsappProvider === 'EVOLUTION' ? 'EVOLUTION' : 'META_CLOUD');
  }

  const switchProviderMutation = useMutation({
    mutationFn: (newProvider: 'META_CLOUD' | 'EVOLUTION') =>
      fetchApi('/whatsapp/provider/switch', {
        method: 'POST',
        body: JSON.stringify({ provider: newProvider }),
      }),
    onSuccess: (data: AnyFixMe) => {
      setProvider(data.whatsappProvider);
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['whatsapp', 'meta', 'health'] });
      toast.success(`Active WhatsApp engine switched to ${data.whatsappProvider}`);
    },
    onError: (err: AnyFixMe) => {
      toast.error(err.message || 'Failed to switch WhatsApp provider');
    },
  });

  const saveMetaMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${tenant?.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          metaCloudToken: metaToken || undefined,
          metaCloudPhoneNumberId: metaPhoneId || undefined,
          metaCloudAccountId: metaWabaId || undefined,
          whatsappProvider: 'META_CLOUD',
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['whatsapp', 'meta', 'health'] });
      toast.success('Meta WhatsApp Cloud credentials saved successfully');
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to save Meta credentials'),
  });

  const handleTestWhatsApp = async () => {
    if (!testWaPhone) {
      toast.error('Enter mobile phone number to test');
      return;
    }
    setTestingWa(true);
    try {
      const res: AnyFixMe = await fetchApi('/whatsapp/meta/test-connection', {
        method: 'POST',
        body: JSON.stringify({
          phone: testWaPhone,
          message: 'Test message from Qmova WhatsApp Integration',
        }),
      });
      if (res.success) {
        toast.success('Test WhatsApp message delivered successfully!');
      } else {
        toast.error(`WhatsApp error: ${res.error}`);
      }
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to send WhatsApp test');
    } finally {
      setTestingWa(false);
    }
  };

  const activeProvider: 'META_CLOUD' | 'EVOLUTION' =
    tenant?.whatsappProvider === 'EVOLUTION' ? 'EVOLUTION' : 'META_CLOUD';

  return (
    <div className="space-y-6">
      {/* CHANNEL 1: WHATSAPP DUAL-ENGINE */}
      <SectionCard id="wa-step-1">
        <SectionCardHeader
          icon={<MessageSquare className="text-success" />}
          title={
            <span className="inline-flex items-center gap-2">
              Connect WhatsApp
              <Badge tone="success" size="sm">
                No Qmova markup
              </Badge>
            </span>
          }
          description="Preview either setup option below, then activate it when ready."
          actions={
            <Tabs
              variant="pills"
              aria-label="WhatsApp delivery engine"
              value={provider}
              onChange={(next) => setProvider(next)}
              items={[
                {
                  id: 'META_CLOUD',
                  label: activeProvider === 'META_CLOUD' ? 'Official Business API (Active)' : 'Official Business API',
                  disabled: loadingTenant,
                },
                {
                  id: 'EVOLUTION',
                  label: activeProvider === 'EVOLUTION' ? 'QR Scan (Active)' : 'QR Scan (Quick Setup)',
                  disabled: loadingTenant,
                },
              ]}
            />
          }
        />

        <SectionCardBody className="space-y-5">
          {!loadingTenant && provider !== activeProvider && (
            <Notice
              tone="info"
              title={
                provider === 'META_CLOUD'
                  ? 'Previewing Official Business API'
                  : 'Previewing QR Scan (Quick Setup)'
              }
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => switchProviderMutation.mutate(provider)}
                  loading={switchProviderMutation.isPending}
                >
                  Switch active engine
                </Button>
              }
            >
              Your live workspace currently sends via{' '}
              <strong>{activeProvider === 'META_CLOUD' ? 'Official Business API' : 'QR Scan'}</strong>. Switch only when this option is ready.
            </Notice>
          )}
          {provider === 'META_CLOUD' && (
            <>
              {metaHealth?.configured ? (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-surface-container-low p-4 md:grid-cols-4">
                  <div>
                    <div className="text-xs font-medium text-on-surface-variant">
                      Phone Quality Rating
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <Badge
                        dot
                        tone={
                          metaHealth.qualityRating === 'GREEN'
                            ? 'success'
                            : metaHealth.qualityRating === 'YELLOW'
                              ? 'warning'
                              : 'danger'
                        }
                        size="sm"
                      >
                        {metaHealth.qualityRating || 'UNKNOWN'}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-on-surface-variant">
                      Daily Limit Tier
                    </div>
                    <div className="mt-1 text-sm font-semibold text-on-surface">
                      {metaHealth.messagingLimitTier || 'TIER_1K (1,000 / day)'}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-on-surface-variant">
                      Verified Number
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold text-on-surface">
                      {metaHealth.displayPhoneNumber || 'Connected'}
                    </div>
                  </div>

                  <div className="flex items-center md:justify-end">
                    <a
                      href="https://business.facebook.com/billing_hub/payment_methods"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-container-lowest px-3 text-xs font-medium text-primary shadow-xs transition-colors hover:bg-surface-container-low"
                    >
                      Meta Billing &amp; Wallet <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <Notice tone="warning" icon={<AlertTriangle />} className="text-xs">
                  Meta Cloud credentials are not yet verified. Enter your Permanent System User
                  Token below.
                </Notice>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="Permanent System User Token">
                  <Input
                    type="password"
                    value={metaToken}
                    onChange={(e) => setMetaToken(e.target.value)}
                    placeholder={metaHealth?.configured ? '•••••••••••••••• (saved)' : 'EAAG...'}
                    className="font-mono text-xs"
                  />
                </Field>

                <Field label="Phone Number ID">
                  <Input
                    type="text"
                    value={metaPhoneId}
                    onChange={(e) => setMetaPhoneId(e.target.value)}
                    placeholder={tenant?.metaCloudPhoneNumberId || 'e.g. 1044...'}
                    className="font-mono text-xs"
                  />
                </Field>

                <Field label="WhatsApp Business Account (WABA) ID">
                  <Input
                    type="text"
                    value={metaWabaId}
                    onChange={(e) => setMetaWabaId(e.target.value)}
                    placeholder={tenant?.metaCloudAccountId || 'e.g. 1022...'}
                    className="font-mono text-xs"
                  />
                </Field>
              </div>
            </>
          )}

          {provider === 'EVOLUTION' && (
            <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h4 className="text-sm font-semibold text-on-surface">
                    WhatsApp Web QR Connection
                  </h4>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Instance ID:{' '}
                    <span className="font-mono text-on-surface">
                      {evoStatusQuery.data?.instanceName ||
                        tenant?.whatsappInstanceId ||
                        'Not provisioned'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    dot
                    tone={
                      evoStatusQuery.data?.state === 'open' || tenant?.whatsappConnected
                        ? 'success'
                        : 'neutral'
                    }
                    size="sm"
                  >
                    {evoStatusQuery.data?.state === 'open' || tenant?.whatsappConnected
                      ? 'CONNECTED'
                      : 'DISCONNECTED'}
                  </Badge>
                  {!(evoStatusQuery.data?.state === 'open' || tenant?.whatsappConnected) ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => evoConnectMutation.mutate(true)}
                      disabled={evoConnectMutation.isPending}
                      loading={evoConnectMutation.isPending}
                    >
                      {evoConnectMutation.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <QrCode className="size-3.5" />
                      )}
                      Connect via QR
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="destructive-soft"
                      size="sm"
                      onClick={() => evoDisconnectMutation.mutate()}
                      disabled={evoDisconnectMutation.isPending}
                    >
                      Disconnect
                    </Button>
                  )}
                </div>
              </div>

              {evoStatusQuery.data?.qr && evoStatusQuery.data?.state !== 'open' && (
                <div className="flex flex-col items-center gap-5 rounded-xl border border-success/30 bg-card p-4 sm:flex-row">
                  <div className="rounded-lg border border-border bg-white p-2">
                    {String(evoStatusQuery.data.qr).startsWith('data:image') ? (
                      <img
                        src={evoStatusQuery.data.qr}
                        alt="WhatsApp QR Code"
                        className="size-40 object-contain"
                      />
                    ) : (
                      <QRCodeSVG value={evoStatusQuery.data.qr} size={160} />
                    )}
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-on-surface">
                      Scan with WhatsApp Mobile App
                    </div>
                    <p className="text-on-surface-variant">
                      Open WhatsApp → Settings → Linked Devices → Link a Device, then scan this QR
                      code.
                    </p>
                  </div>
                </div>
              )}

              <p className="text-xs text-on-surface-variant">
                Evolution API connects via your business WhatsApp number right away. For high-volume
                verified templates, switch to Meta Cloud API above.
              </p>
            </div>
          )}
        </SectionCardBody>

        {provider === 'META_CLOUD' && (
          <SectionCardFooter className="flex-wrap">
            <div className="flex items-center gap-2">
              <Input
                type="tel"
                placeholder="+27821234567"
                value={testWaPhone}
                onChange={(e) => setTestWaPhone(e.target.value)}
                className="h-8 w-44 font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestWhatsApp}
                disabled={testingWa}
                loading={testingWa}
              >
                {testingWa ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                Send Test
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => saveMetaMutation.mutate()}
              disabled={saveMetaMutation.isPending}
              loading={saveMetaMutation.isPending}
            >
              {saveMetaMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Save Meta Configuration
            </Button>
          </SectionCardFooter>
        )}
      </SectionCard>

    </div>
  );
}
