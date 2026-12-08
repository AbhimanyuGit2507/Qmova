import React, { useState, useEffect, useRef } from 'react';
import useWhatsapp from '../../hooks/useWhatsapp';
import { useAuth } from '../AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import {
  Send,
  QrCode,
  Loader2,
  CheckCircle2,
  Phone,
  RefreshCw,
  Terminal,
  Smartphone,
  MessageCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import PhoneInput from '../PhoneInput';
import { toast } from 'sonner';
import { FeatureGuard } from '../guards/FeatureGuard';
import { FeatureNudge } from '../FeatureNudge';
import { usePlan } from '../../hooks/usePlan';
import {
  Badge,
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Tabs,
  Textarea,
} from '@/components/ui';

export default function WhatsAppSettingsPage() {
  const { user } = useAuth();
  const plan = usePlan();
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [qrCodeType, setQrCodeType] = useState<'base64' | 'text' | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [connectionMode, setConnectionMode] = useState<'qr' | 'code'>('qr');
  const [pairingPhoneNumber, setPairingPhoneNumber] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [testMessage, setTestMessage] = useState('Test message from Qmova');
  const [qrCountdown, setQrCountdown] = useState<number>(60);

  const [provider, setProvider] = useState<'EVOLUTION' | 'META_CLOUD'>('EVOLUTION');
  const [metaCloudToken, setMetaCloudToken] = useState('');
  const [metaCloudPhoneNumberId, setMetaCloudPhoneNumberId] = useState('');
  const [metaCloudAccountId, setMetaCloudAccountId] = useState('');

  const logToBackend = (level: string, message: string, data?: AnyFixMe) => {
    fetchApi('/whatsapp/frontend-log', {
      method: 'POST',
      body: JSON.stringify({ level, message, data }),
    }).catch(() => {});
  };

  const logsEndRef = useRef<HTMLDivElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  const queryClient = useQueryClient();
  const { data: tenant = null } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const updateTenantMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/tenant/${tenant?.id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Settings saved');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const {
    statusQuery,
    logsQuery,
    cachedQrQuery,
    connectMutation,
    pairingCodeMutation,
    disconnectMutation,
    testMutation,
  } = useWhatsapp();
  const whatsappStatus = statusQuery.data;
  const logs = logsQuery.data;
  const isWhatsAppConnected = whatsappStatus?.state === 'open';

  useEffect(() => {
    if (logs?.length && logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    if (whatsappStatus?.state === 'open') {
      setQrCode(null);
      setQrCodeType(null);
      setPairingCode(null);
    } else if (whatsappStatus) {
      if (whatsappStatus.qr) {
        setQrCode(whatsappStatus.qr);
        setQrCodeType(
          whatsappStatus.qrType ||
            (whatsappStatus.qr.startsWith('data:image') ? 'base64' : 'text'),
        );
      } else if (whatsappStatus.qr === null) {
        setQrCode(null);
        setQrCodeType(null);
      }
    }
  }, [whatsappStatus]);

  useEffect(() => {
    if (tenant) {
      setProvider(tenant.whatsappProvider || 'EVOLUTION');
      setMetaCloudToken(tenant.metaCloudToken || '');
      setMetaCloudPhoneNumberId(tenant.metaCloudPhoneNumberId || '');
      setMetaCloudAccountId(tenant.metaCloudAccountId || '');
    }
  }, [tenant]);

  useEffect(() => {
    if (tenant && isWhatsAppConnected !== undefined) {
      if (isWhatsAppConnected !== tenant.whatsappConnected) {
        queryClient.setQueryData(['tenant', 'me'], (old: AnyFixMe) => {
          if (!old) return old;
          return { ...old, whatsappConnected: isWhatsAppConnected };
        });
      }
    }
  }, [isWhatsAppConnected, tenant, queryClient]);

  useEffect(() => {
    if (cachedQrQuery?.data?.qr) {
      setQrCode(cachedQrQuery.data.qr);
      setQrCodeType(cachedQrQuery.data.qr.startsWith('data:image') ? 'base64' : 'text');
    }
  }, [cachedQrQuery?.data]);

  useEffect(() => {
    if (connectMutation.isSuccess && connectMutation.data?.qr) {
      toast.success('QR Code ready! Please scan using WhatsApp.');
      logToBackend('info', 'QR Code received and displayed to user');
      setQrCode(connectMutation.data.qr);
      setQrCodeType(connectMutation.data.qr.startsWith('data:image') ? 'base64' : 'text');
    }
    if (connectMutation.isSuccess && connectMutation.data?.state === 'open') {
      toast.success('WhatsApp is connected!');
      logToBackend('info', 'WhatsApp connected successfully');
    }
    if (connectMutation.isError) {
      const err: AnyFixMe = connectMutation.error;
      toast.error(err?.details?.message || err?.message || 'Failed to connect to WhatsApp');
      logToBackend('error', 'Failed to connect to WhatsApp', err);
    }
  }, [
    connectMutation.status,
    connectMutation.data,
    connectMutation.error,
    connectMutation.isSuccess,
    connectMutation.isError,
  ]);

  useEffect(() => {
    if (qrCode) setQrCountdown(60);
  }, [qrCode]);

  useEffect(() => {
    if (!qrCode || isWhatsAppConnected || connectionMode !== 'qr') return;
    if (qrCountdown <= 0) {
      if (!connectMutation.isPending) {
        connectMutation.mutate(true);
        setQrCountdown(60);
      }
      return;
    }
    const timer = setInterval(() => {
      setQrCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [qrCountdown, qrCode, isWhatsAppConnected, connectionMode, connectMutation]);

  return (
    <FeatureGuard
      featureKey="whatsappNotifications"
      featureName="WhatsApp Integration"
      description="Connect your WhatsApp Business account to send automated notifications, position updates, and serve customers via chat."
    >
      <div className="space-y-6">
        <SectionCard>
          <SectionCardHeader
            icon={<MessageCircle strokeWidth={1.75} />}
            title="WhatsApp Integration"
            description="Connect your WhatsApp Business number to send automated queue updates and two-way messages."
            actions={
              <Badge tone={isWhatsAppConnected ? 'success' : 'neutral'} size="sm" dot>
                {isWhatsAppConnected ? 'Connected' : 'Disconnected'}
              </Badge>
            }
          />

          <SectionCardBody className="space-y-6">
            {plan.isFeatureEnabled('whatsappChatbot') && !tenant?.chatbotEnabled && (
              <FeatureNudge
                featureKey="whatsappChatbot_enable"
                message="Your plan includes the AI WhatsApp Chatbot — let it answer customer questions and create bookings 24/7."
                ctaLabel="Configure Chatbot"
                ctaHref="#chatbot-settings"
              />
            )}

            <div className="space-y-2">
              <p className="text-xs font-medium text-on-surface">WhatsApp Provider</p>
              <Tabs
                variant="pills"
                aria-label="WhatsApp provider"
                value={provider}
                onChange={(val) => {
                  setProvider(val);
                  updateTenantMutation.mutate({ whatsappProvider: val });
                }}
                items={[
                  { id: 'EVOLUTION', label: 'Evolution API (QR Code)' },
                  { id: 'META_CLOUD', label: 'Meta Cloud API (Official)' },
                ]}
              />
            </div>

            {provider === 'META_CLOUD' && (
              <div className="space-y-4 rounded-xl border border-border bg-surface-container-low/50 p-5">
                <div>
                  <h3 className="text-sm font-semibold text-on-surface">Meta Cloud API Setup</h3>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Enter your official Meta WhatsApp Business API credentials.
                  </p>
                </div>

                <div className="max-w-2xl space-y-4">
                  <Field label="Permanent Token">
                    <Input
                      type="password"
                      value={metaCloudToken}
                      onChange={(e) => setMetaCloudToken(e.target.value)}
                      placeholder="EAAG... (System User Token)"
                      className="font-mono text-xs"
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Phone Number ID">
                      <Input
                        type="text"
                        value={metaCloudPhoneNumberId}
                        onChange={(e) => setMetaCloudPhoneNumberId(e.target.value)}
                        placeholder="e.g. 1044..."
                        className="font-mono text-xs"
                      />
                    </Field>
                    <Field label="Business Account ID">
                      <Input
                        type="text"
                        value={metaCloudAccountId}
                        onChange={(e) => setMetaCloudAccountId(e.target.value)}
                        placeholder="e.g. 1022..."
                        className="font-mono text-xs"
                      />
                    </Field>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    loading={updateTenantMutation.isPending}
                    onClick={() =>
                      updateTenantMutation.mutate({
                        metaCloudToken,
                        metaCloudPhoneNumberId,
                        metaCloudAccountId,
                        whatsappConnected: !!(metaCloudToken && metaCloudPhoneNumberId),
                      })
                    }
                  >
                    <CheckCircle2 className="size-3.5" />
                    Save Credentials
                  </Button>
                </div>
              </div>
            )}

            {provider === 'EVOLUTION' && (
              <div className="space-y-6">
                {isWhatsAppConnected ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-success/30 bg-success-soft/30 px-6 py-10 text-center">
                    <div className="flex size-12 items-center justify-center rounded-xl border border-success/30 bg-success-soft text-success">
                      <CheckCircle2 className="size-6" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-on-surface">
                      Connected & Active
                    </h3>
                    {whatsappStatus?.connectedNumber && (
                      <Badge tone="success" size="md" className="mt-2 font-mono">
                        <Phone className="size-3.5" />+{whatsappStatus.connectedNumber}
                      </Badge>
                    )}
                    <p className="mt-3 max-w-md text-xs leading-relaxed text-on-surface-variant">
                      Your device is paired and ready to dispatch queue updates and customer replies.
                    </p>
                    <Button
                      type="button"
                      variant="destructive-soft"
                      size="sm"
                      className="mt-5"
                      loading={disconnectMutation.isPending}
                      onClick={() => {
                        logToBackend('info', 'User requested to disconnect WhatsApp');
                        disconnectMutation.mutate();
                      }}
                    >
                      Disconnect Device
                    </Button>
                  </div>
                ) : (
                  <div className="grid items-start gap-6 rounded-xl border border-border bg-surface-container-low/40 p-5 lg:grid-cols-2">
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-sm font-semibold text-on-surface">Link Your Account</h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                          Pair a WhatsApp number by scanning a QR code or entering a one-time pairing code.
                        </p>
                      </div>

                      <Tabs
                        variant="pills"
                        aria-label="WhatsApp linking mode"
                        value={connectionMode}
                        onChange={setConnectionMode}
                        items={[
                          { id: 'qr', label: 'QR Code', icon: <QrCode className="size-3.5" /> },
                          {
                            id: 'code',
                            label: 'Pairing Code',
                            icon: <Smartphone className="size-3.5" />,
                          },
                        ]}
                      />

                      {connectionMode === 'code' && (
                        <div className="space-y-3">
                          <Field label="WhatsApp Phone Number">
                            <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                              <PhoneInput
                                value={pairingPhoneNumber}
                                onChange={setPairingPhoneNumber}
                                placeholder="234 567 8900"
                                className="h-full w-full !border-none !bg-transparent text-sm text-on-surface"
                              />
                            </div>
                          </Field>
                          <Button
                            type="button"
                            block
                            disabled={!pairingPhoneNumber}
                            loading={pairingCodeMutation.isPending}
                            onClick={async () => {
                              try {
                                logToBackend('info', 'User requested pairing code', {
                                  phone: pairingPhoneNumber,
                                });
                                const res: AnyFixMe =
                                  await pairingCodeMutation.mutateAsync(pairingPhoneNumber);
                                if (res?.pairingCode) {
                                  setPairingCode(res.pairingCode);
                                  logToBackend('info', 'Pairing code received successfully');
                                }
                                await statusQuery.refetch();
                              } catch (e: AnyFixMe) {
                                logToBackend('error', 'Failed to generate pairing code', e);
                                toast.error(e?.message || 'Failed to generate pairing code');
                              }
                            }}
                          >
                            <Smartphone className="size-4" />
                            Generate Pairing Code
                          </Button>
                        </div>
                      )}

                      {connectionMode === 'qr' && !qrCode && (
                        <Button
                          type="button"
                          block
                          loading={connectMutation.isPending}
                          onClick={() => {
                            logToBackend('info', 'User clicked Connect WhatsApp QR');
                            connectMutation.mutate(false);
                          }}
                        >
                          <QrCode className="size-4" />
                          Generate QR Code
                        </Button>
                      )}
                    </div>

                    <div className="flex min-h-[260px] items-center justify-center">
                      {connectionMode === 'qr' && qrCode ? (
                        <div className="flex flex-col items-center gap-4 text-center">
                          <div className="rounded-xl border border-border bg-white p-3.5 shadow-xs">
                            <div className="flex size-56 items-center justify-center">
                              {qrCodeType === 'base64' || qrCode.startsWith('data:image') ? (
                                <img
                                  src={qrCode}
                                  alt="WhatsApp QR Code"
                                  className="size-full rounded-lg object-contain"
                                />
                              ) : (
                                <QRCodeSVG
                                  value={qrCode}
                                  size={220}
                                  bgColor="#ffffff"
                                  fgColor="#0F172A"
                                  level="M"
                                />
                              )}
                            </div>
                          </div>

                          <div className="inline-flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => connectMutation.mutate(true)}
                              disabled={connectMutation.isPending}
                              className="inline-flex items-center gap-1.5 font-medium text-on-surface hover:text-primary cursor-pointer"
                            >
                              <RefreshCw
                                className={`size-3.5 ${connectMutation.isPending ? 'animate-spin' : ''}`}
                              />
                              {connectMutation.isPending ? 'Refreshing...' : 'Refresh QR'}
                            </button>
                            <span className="border-l border-border pl-3 font-mono text-outline tabular-nums">
                              Expires in {qrCountdown}s
                            </span>
                          </div>

                          <p className="max-w-xs text-xs text-on-surface-variant">
                            <span className="mb-1 flex items-center justify-center gap-1.5 font-medium text-primary">
                              <Loader2 className="size-3.5 animate-spin" />
                              Waiting for scan...
                            </span>
                            Allow 15–20 seconds after scanning on your phone for confirmation.
                          </p>
                        </div>
                      ) : connectionMode === 'code' && pairingCode ? (
                        <div className="w-full rounded-xl border border-border bg-card p-6 text-center">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-outline">
                            Your Pairing Code
                          </p>
                          <div className="mt-3 select-all font-mono text-3xl font-semibold tracking-[0.2em] text-on-surface">
                            {pairingCode}
                          </div>
                          <p className="mx-auto mt-4 max-w-xs text-xs text-on-surface-variant">
                            Enter this code inside WhatsApp &rarr; Linked Devices on your phone.
                          </p>
                        </div>
                      ) : (
                        <div className="flex size-48 flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-card text-center">
                          {whatsappStatus?.state === 'connecting' ? (
                            <>
                              <Loader2 className="size-8 animate-spin text-outline" />
                              <span className="text-xs font-medium text-outline">
                                Waiting for scan...
                              </span>
                            </>
                          ) : (
                            <>
                              {connectionMode === 'qr' ? (
                                <QrCode className="size-8 text-outline" />
                              ) : (
                                <Smartphone className="size-8 text-outline" />
                              )}
                              <span className="text-xs text-outline">
                                Click Generate to pair
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </SectionCardBody>
        </SectionCard>

        {provider === 'EVOLUTION' && isWhatsAppConnected && (
          <SectionCard>
            <SectionCardHeader
              icon={<Send strokeWidth={1.75} />}
              title="Send Test Message"
              description="Verify delivery by sending a direct WhatsApp message to any valid number."
            />
            <SectionCardBody>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-4">
                  <Field label="Recipient Number">
                    <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                      <PhoneInput
                        value={testPhone}
                        onChange={setTestPhone}
                        placeholder="234 567 8900"
                        className="h-full w-full !border-none !bg-transparent text-sm text-on-surface"
                      />
                    </div>
                  </Field>
                  <Field label="Message Content">
                    <Textarea
                      rows={3}
                      value={testMessage}
                      onChange={(e) => setTestMessage(e.target.value)}
                      placeholder="Type a test message..."
                    />
                  </Field>
                </div>

                <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4">
                  <Notice tone="neutral">
                    Standard WhatsApp session or carrier charges may apply if using the Meta Cloud API.
                  </Notice>
                  <Button
                    type="button"
                    block
                    disabled={!testPhone || !testMessage}
                    loading={testMutation.isPending}
                    onClick={() => {
                      logToBackend('info', 'User sent a test message', { phone: testPhone });
                      testMutation.mutate(
                        { phone: testPhone, message: testMessage },
                        {
                          onSuccess: () => {
                            toast.success('Test message sent successfully');
                            logToBackend('info', 'Test message sent successfully');
                          },
                          onError: (err: AnyFixMe) => {
                            toast.error(err?.message || 'Failed to send test message');
                            logToBackend('error', 'Failed to send test message', err);
                          },
                        },
                      );
                    }}
                  >
                    <Send className="size-4" />
                    Dispatch Message
                  </Button>
                </div>
              </div>
            </SectionCardBody>
          </SectionCard>
        )}

        {provider === 'EVOLUTION' && user?.role === 'SUPER_ADMIN' && (
          <SectionCard>
            <SectionCardHeader
              icon={<Terminal strokeWidth={1.75} />}
              title="System Logs Feed"
              description="Live webhook and WhatsApp socket stream (Super Admin diagnostic feed)."
            />
            <SectionCardBody className="p-0">
              <div
                ref={logsContainerRef}
                className="h-64 space-y-1.5 overflow-y-auto bg-[#0D1117] p-4 font-mono text-xs text-[#7EE787]"
              >
                {logs?.length > 0 ? (
                  logs.map((log: AnyFixMe, i: number) => (
                    <div key={i} className="flex gap-3 rounded px-1 py-0.5 hover:bg-white/5">
                      <span className="shrink-0 whitespace-nowrap text-zinc-500">
                        {new Date(log.timestamp).toLocaleTimeString([], {
                          hour12: false,
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          fractionalSecondDigits: 3,
                        })}
                      </span>
                      <span className="w-24 shrink-0 font-semibold text-sky-400">
                        [{log.action}]
                      </span>
                      <span className="break-all text-zinc-300">
                        {Object.keys(log.details || {}).length > 0
                          ? JSON.stringify(log.details)
                          : ''}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex h-full items-center justify-center italic text-zinc-500">
                    System idle. Awaiting connectivity events...
                  </div>
                )}
                <div ref={logsEndRef} />
              </div>
            </SectionCardBody>
          </SectionCard>
        )}
      </div>
    </FeatureGuard>
  );
}
