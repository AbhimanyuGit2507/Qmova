import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { useWhatsapp } from '../../../hooks/useWhatsapp';
import {
  MessageSquare,
  Mail,
  Smartphone,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
  Send,
  Loader2,
  QrCode,
  Key,
  Globe,
  Bell,
  Eye,
  Palette,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function ChannelInfrastructureTab() {
  const queryClient = useQueryClient();

  // 1. Tenant Data
  const { data: tenant, isLoading: loadingTenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  // 2. Meta WhatsApp Health
  const { data: metaHealth, isLoading: loadingMetaHealth, refetch: refetchMetaHealth } = useQuery({
    queryKey: ['whatsapp', 'meta', 'health'],
    queryFn: () => fetchApi('/whatsapp/meta/health'),
    refetchInterval: 30000,
  });

  // 3. Email Settings
  const { data: emailSettings, isLoading: loadingEmail, refetch: refetchEmail } = useQuery({
    queryKey: ['communication', 'email', 'settings'],
    queryFn: () => fetchApi('/communication/email/settings'),
  });

  // Local State: WhatsApp Meta + Evolution
  const [provider, setProvider] = useState<'META_CLOUD' | 'EVOLUTION'>('META_CLOUD');
  const [metaToken, setMetaToken] = useState('');
  const [metaPhoneId, setMetaPhoneId] = useState('');
  const [metaWabaId, setMetaWabaId] = useState('');
  const [testWaPhone, setTestWaPhone] = useState('');
  const [testingWa, setTestingWa] = useState(false);

  const { statusQuery: evoStatusQuery, connectMutation: evoConnectMutation, disconnectMutation: evoDisconnectMutation } = useWhatsapp();

  // Local State: Email SES & Custom SMTP
  const [emailMode, setEmailMode] = useState<'DEFAULT' | 'CUSTOM_EMAIL' | 'CUSTOM_DOMAIN' | 'CUSTOM_SMTP'>('DEFAULT');
  const [displayName, setDisplayName] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [customFromEmail, setCustomFromEmail] = useState('');
  const [isEmailPaused, setIsEmailPaused] = useState(false);
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [verifyingEmailIdentity, setVerifyingEmailIdentity] = useState(false);
  const [refreshingSesStatus, setRefreshingSesStatus] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);

  // Email Branding & Template Preview State
  const [brandColor, setBrandColor] = useState('#4E8C3E');
  const [accentColor, setAccentColor] = useState('#D16838');
  const [logoUrl, setLogoUrl] = useState('');
  const [footerAddress, setFooterAddress] = useState('');
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [previewTemplateType, setPreviewTemplateType] = useState<string>('APPOINTMENT_BOOKED');
  const [previewData, setPreviewData] = useState<{ subject?: string; html?: string } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Tier 3 Custom SMTP State
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFrom, setSmtpFrom] = useState('');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  // Sync async query data into local form state cleanly
  useEffect(() => {
    if (tenant?.whatsappProvider) {
      setProvider(tenant.whatsappProvider === 'EVOLUTION' ? 'EVOLUTION' : 'META_CLOUD');
    }
  }, [tenant?.whatsappProvider]);

  useEffect(() => {
    if (emailSettings) {
      if (emailSettings.senderMode) setEmailMode(emailSettings.senderMode);
      if (emailSettings.displayName !== undefined) setDisplayName(emailSettings.displayName || '');
      if (emailSettings.replyToEmail !== undefined) setReplyTo(emailSettings.replyToEmail || '');
      if (emailSettings.customDomain !== undefined) setCustomDomain(emailSettings.customDomain || '');
      if (emailSettings.customFromEmail !== undefined) setCustomFromEmail(emailSettings.customFromEmail || '');
      if (typeof emailSettings.isEmailPaused === 'boolean') setIsEmailPaused(emailSettings.isEmailPaused);
      if (emailSettings.brandColor) setBrandColor(emailSettings.brandColor);
      if (emailSettings.accentColor) setAccentColor(emailSettings.accentColor);
      if (emailSettings.logoUrl !== undefined) setLogoUrl(emailSettings.logoUrl || '');
      if (emailSettings.footerAddress !== undefined) setFooterAddress(emailSettings.footerAddress || '');
      if (emailSettings.googleReviewUrl !== undefined) setGoogleReviewUrl(emailSettings.googleReviewUrl || '');
    }
  }, [emailSettings]);

  // Switch WhatsApp Provider Mutation
  const switchProviderMutation = useMutation({
    mutationFn: (newProvider: 'META_CLOUD' | 'EVOLUTION') =>
      fetchApi('/whatsapp/provider/switch', {
        method: 'POST',
        body: JSON.stringify({ provider: newProvider }),
      }),
    onSuccess: (data: any) => {
      setProvider(data.whatsappProvider);
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['whatsapp', 'meta', 'health'] });
      toast.success(`Active WhatsApp engine switched to ${data.whatsappProvider}`);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to switch WhatsApp provider');
    },
  });

  // Save Meta Cloud Credentials Mutation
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
    onError: (err: any) => toast.error(err.message || 'Failed to save Meta credentials'),
  });

  // Verify Custom Domain for Email
  const handleVerifyDomain = async () => {
    if (!customDomain) {
      toast.error('Please enter your custom domain (e.g. clinic.co.za)');
      return;
    }
    setVerifyingDomain(true);
    try {
      await fetchApi('/communication/email/domain/verify', {
        method: 'POST',
        body: JSON.stringify({ domain: customDomain }),
      });
      await refetchEmail();
      toast.success('Custom domain configured on AWS SES! DKIM DNS records generated.');
    } catch (err: any) {
      toast.error(err.message || 'Domain configuration failed');
    } finally {
      setVerifyingDomain(false);
    }
  };

  // Verify Single Custom Email on AWS SES
  const handleVerifyCustomEmail = async () => {
    if (!customFromEmail || !customFromEmail.includes('@')) {
      toast.error('Please enter a valid email address (e.g. clinic@gmail.com or desk@clinic.co.za)');
      return;
    }
    setVerifyingEmailIdentity(true);
    try {
      const res: any = await fetchApi('/communication/email/identity/verify', {
        method: 'POST',
        body: JSON.stringify({ email: customFromEmail.trim() }),
      });
      await refetchEmail();
      if (res.status === 'SUCCESS') {
        toast.success(`${customFromEmail} is verified on AWS SES!`);
      } else {
        toast.success(`Verification email sent to ${customFromEmail}! Click the link in your inbox, then click Refresh Status.`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Email verification request failed');
    } finally {
      setVerifyingEmailIdentity(false);
    }
  };

  // Refresh live AWS SES verification status
  const handleRefreshSesStatus = async () => {
    setRefreshingSesStatus(true);
    try {
      const res: any = await fetchApi('/communication/email/verify-status', { method: 'POST' });
      await refetchEmail();
      if (res.status === 'SUCCESS') {
        toast.success('Verified! Your custom domain/email is live on AWS SES.');
      } else {
        toast.info(`Verification status: ${res.status || 'PENDING'}. Please confirm DNS/inbox verification.`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to check SES status');
    } finally {
      setRefreshingSesStatus(false);
    }
  };

  // Test Tier 3 Custom SMTP connection
  const handleTestSmtp = async () => {
    if (!smtpHost || !smtpUser || !smtpPass) {
      toast.error('Enter SMTP Host, Username, and Password/App Password first');
      return;
    }
    setTestingSmtp(true);
    try {
      const res: any = await fetchApi('/communication/email/smtp/test', {
        method: 'POST',
        body: JSON.stringify({
          host: smtpHost,
          port: Number(smtpPort || 587),
          user: smtpUser,
          pass: smtpPass,
          secure: smtpSecure,
        }),
      });
      if (res.success) {
        toast.success('SMTP connection verified cleanly!');
      } else {
        toast.error(`SMTP verification failed: ${res.error}`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to test SMTP connection');
    } finally {
      setTestingSmtp(false);
    }
  };

  // Save Email Settings Mutation
  const saveEmailMutation = useMutation({
    mutationFn: () =>
      fetchApi('/communication/email/settings', {
        method: 'POST',
        body: JSON.stringify({
          senderMode: emailMode,
          displayName: displayName || undefined,
          replyToEmail: replyTo || undefined,
          customDomain: emailMode === 'CUSTOM_DOMAIN' ? customDomain : null,
          customFromEmail:
            emailMode === 'CUSTOM_EMAIL' || emailMode === 'CUSTOM_DOMAIN'
              ? customFromEmail || undefined
              : undefined,
          brandColor,
          accentColor,
          logoUrl: logoUrl || undefined,
          footerAddress: footerAddress || undefined,
          googleReviewUrl: googleReviewUrl || undefined,
          isEmailPaused,
          ...(emailMode === 'CUSTOM_SMTP' && smtpHost && smtpUser
            ? {
                smtpConfig: {
                  host: smtpHost,
                  port: Number(smtpPort || 587),
                  user: smtpUser,
                  pass: smtpPass || undefined,
                  secure: smtpSecure,
                  from: smtpFrom || smtpUser,
                },
              }
            : {}),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'email', 'settings'] });
      toast.success('Email sender settings saved');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update email settings'),
  });

  // Live Test WhatsApp
  const handleTestWhatsApp = async () => {
    if (!testWaPhone) {
      toast.error('Enter mobile phone number to test');
      return;
    }
    setTestingWa(true);
    try {
      const res: any = await fetchApi('/whatsapp/meta/test-connection', {
        method: 'POST',
        body: JSON.stringify({ phone: testWaPhone, message: 'Test message from Qmova WhatsApp Integration' }),
      });
      if (res.success) {
        toast.success('Test WhatsApp message delivered successfully!');
      } else {
        toast.error(`WhatsApp error: ${res.error}`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to send WhatsApp test');
    } finally {
      setTestingWa(false);
    }
  };

  // Live Test Email
  const handleTestEmail = async () => {
    if (!testEmailTo) {
      toast.error('Enter email address to test');
      return;
    }
    setTestingEmail(true);
    try {
      const res: any = await fetchApi('/communication/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: testEmailTo, subject: 'Qmova System Verification Email' }),
      });
      if (res.success) {
        toast.success('Test email dispatched successfully!');
      } else {
        toast.error(`Email error: ${res.error}`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to send test email');
    } finally {
      setTestingEmail(false);
    }
  };

  const loadEmailPreview = async (tplType: string = previewTemplateType) => {
    setPreviewTemplateType(tplType);
    setShowEmailPreview(true);
    setLoadingPreview(true);
    try {
      const res: any = await fetchApi(
        `/notifications/email/preview?templateType=${encodeURIComponent(tplType)}`,
      );
      setPreviewData({ subject: res.subject, html: res.html });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to render email preview');
    } finally {
      setLoadingPreview(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* =========================================================================
          CHANNEL 1: WHATSAPP DUAL-ENGINE (OFFICIAL META CLOUD vs EVOLUTION)
         ========================================================================= */}
      <div className="bg-surface dark:bg-dark-surface border border-border dark:border-dark-border rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border dark:border-dark-border pb-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-on-surface dark:text-white">
                  WhatsApp Engine (Dual-Engine Routing)
                </h3>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Zero Markup
                </span>
              </div>
              <p className="text-xs text-on-surface-variant dark:text-zinc-400 mt-0.5">
                Switch between Official Meta Cloud API (BYO-WABA) and Evolution API (Baileys Session).
              </p>
            </div>
          </div>

          {/* Engine Selector */}
          <div className="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl border border-border dark:border-dark-border">
            <button
              onClick={() => switchProviderMutation.mutate('META_CLOUD')}
              disabled={switchProviderMutation.isPending}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                provider === 'META_CLOUD'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Meta Cloud API (Official)
            </button>
            <button
              onClick={() => switchProviderMutation.mutate('EVOLUTION')}
              disabled={switchProviderMutation.isPending}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                provider === 'EVOLUTION'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Evolution API (QR Code)
            </button>
          </div>
        </div>

        {/* META CLOUD API SECTION */}
        {provider === 'META_CLOUD' && (
          <div className="space-y-6">
            {/* Real-Time Health & Quality Gauge */}
            {metaHealth?.configured ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border">
                <div>
                  <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                    Phone Quality Rating
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        metaHealth.qualityRating === 'GREEN'
                          ? 'bg-emerald-500'
                          : metaHealth.qualityRating === 'YELLOW'
                          ? 'bg-amber-500'
                          : 'bg-red-500 animate-pulse'
                      }`}
                    />
                    <span className="text-sm font-bold text-on-surface dark:text-white">
                      {metaHealth.qualityRating || 'UNKNOWN'}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                    Daily Limit Tier
                  </div>
                  <div className="text-sm font-bold text-on-surface dark:text-white mt-1">
                    {metaHealth.messagingLimitTier || 'TIER_1K (1,000 / day)'}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                    Verified Number
                  </div>
                  <div className="text-sm font-bold text-on-surface dark:text-white mt-1">
                    {metaHealth.displayPhoneNumber || 'Connected'}
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <a
                    href="https://business.facebook.com/billing_hub/payment_methods"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition-colors"
                  >
                    Meta Billing & Wallet <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Meta Cloud credentials are not yet verified. Please enter your Permanent Token below.</span>
                </div>
              </div>
            )}

            {/* Credentials Input */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Permanent System User Token
                </label>
                <input
                  type="password"
                  value={metaToken}
                  onChange={(e) => setMetaToken(e.target.value)}
                  placeholder={tenant?.metaCloudToken ? '••••••••••••••••' : 'EAAG...'}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Phone Number ID
                </label>
                <input
                  type="text"
                  value={metaPhoneId}
                  onChange={(e) => setMetaPhoneId(e.target.value)}
                  placeholder={tenant?.metaCloudPhoneNumberId || 'e.g. 1044...'}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  WhatsApp Business Account (WABA) ID
                </label>
                <input
                  type="text"
                  value={metaWabaId}
                  onChange={(e) => setMetaWabaId(e.target.value)}
                  placeholder={tenant?.metaCloudAccountId || 'e.g. 1022...'}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-3">
                <input
                  type="tel"
                  placeholder="+27821234567"
                  value={testWaPhone}
                  onChange={(e) => setTestWaPhone(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-emerald-500 outline-none w-48 font-mono"
                />
                <button
                  onClick={handleTestWhatsApp}
                  disabled={testingWa}
                  className="px-3 py-2 text-xs font-bold rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 transition-colors flex items-center gap-1.5"
                >
                  {testingWa ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Send Test WhatsApp
                </button>
              </div>

              <button
                onClick={() => saveMetaMutation.mutate()}
                disabled={saveMetaMutation.isPending}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1.5 shadow-sm"
              >
                {saveMetaMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Meta Configuration
              </button>
            </div>
          </div>
        )}

        {/* EVOLUTION API SECTION */}
        {provider === 'EVOLUTION' && (
          <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-on-surface dark:text-white">Evolution API Instance (WhatsApp Web QR)</h4>
                <p className="text-xs text-zinc-500">
                  Instance ID: <span className="font-mono">{evoStatusQuery.data?.instanceName || tenant?.whatsappInstanceId || 'Not provisioned'}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                    evoStatusQuery.data?.state === 'open' || tenant?.whatsappConnected
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {evoStatusQuery.data?.state === 'open' || tenant?.whatsappConnected ? 'CONNECTED' : 'DISCONNECTED'}
                </span>
                {!(evoStatusQuery.data?.state === 'open' || tenant?.whatsappConnected) ? (
                  <button
                    onClick={() => evoConnectMutation.mutate(true)}
                    disabled={evoConnectMutation.isPending}
                    className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1.5"
                  >
                    {evoConnectMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
                    Connect via QR
                  </button>
                ) : (
                  <button
                    onClick={() => evoDisconnectMutation.mutate()}
                    disabled={evoDisconnectMutation.isPending}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition-colors"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </div>

            {evoStatusQuery.data?.qr && evoStatusQuery.data?.state !== 'open' && (
              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-white dark:bg-zinc-950 border border-emerald-500/30">
                <div className="p-2 bg-white rounded-xl border border-zinc-200">
                  {String(evoStatusQuery.data.qr).startsWith('data:image') ? (
                    <img src={evoStatusQuery.data.qr} alt="WhatsApp QR Code" className="w-40 h-40 object-contain" />
                  ) : (
                    <QRCodeSVG value={evoStatusQuery.data.qr} size={160} />
                  )}
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="font-bold text-on-surface dark:text-white">Scan with WhatsApp Mobile App</div>
                  <p className="text-zinc-500">Open WhatsApp → Settings → Linked Devices → Link a Device, then scan this QR code.</p>
                </div>
              </div>
            )}

            <p className="text-xs text-zinc-500">
              Evolution API connects via your clinic&apos;s WhatsApp number immediately. For high-volume verified templates, switch to Meta Cloud API above.
            </p>
          </div>
        )}
      </div>

      {/* =========================================================================
          CHANNEL 2: MULTI-TENANT EMAIL (AWS SES & CUSTOM SMTP)
         ========================================================================= */}
      <div className="bg-surface dark:bg-dark-surface border border-border dark:border-dark-border rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border dark:border-dark-border pb-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-on-surface dark:text-white">
                  Multi-Tenant Transactional Email (AWS SES)
                </h3>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                  $0.10 / 1,000
                </span>
              </div>
              <p className="text-xs text-on-surface-variant dark:text-zinc-400 mt-0.5">
                Handles booking confirmations with .ics calendar files, receipts, intake instructions, and 24h reminders.
              </p>
            </div>
          </div>

          {/* Email Tier Selector */}
          <div className="flex flex-wrap p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl border border-border dark:border-dark-border gap-1">
            <button
              onClick={() => setEmailMode('DEFAULT')}
              className={`px-3 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'DEFAULT'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Tier 1: Qmova SES
            </button>
            <button
              onClick={() => setEmailMode('CUSTOM_EMAIL')}
              className={`px-3 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'CUSTOM_EMAIL'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Verify My Email (SES)
            </button>
            <button
              onClick={() => setEmailMode('CUSTOM_DOMAIN')}
              className={`px-3 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'CUSTOM_DOMAIN'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Tier 2: Custom Domain (DKIM)
            </button>
            <button
              onClick={() => setEmailMode('CUSTOM_SMTP')}
              className={`px-3 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'CUSTOM_SMTP'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Tier 3: Custom SMTP / Gmail
            </button>
          </div>
        </div>

        {/* Health & Verification Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 font-semibold">Status:</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  emailMode === 'DEFAULT' || (emailMode === 'CUSTOM_SMTP' && emailSettings?.hasSmtpConfig) || emailSettings?.sesVerificationStatus === 'SUCCESS'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {emailMode === 'DEFAULT'
                  ? 'PLATFORM READY'
                  : emailMode === 'CUSTOM_SMTP'
                    ? (emailSettings?.hasSmtpConfig ? 'SMTP CONFIGURED' : 'SMTP REQUIRED')
                    : (emailSettings?.sesVerificationStatus || 'NOT_STARTED')}
              </span>
            </div>
            <div className="text-zinc-500">
              24h Bounce Rate: <strong className="text-on-surface dark:text-white">{Number(emailSettings?.bounceRate24h || 0).toFixed(2)}%</strong>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isEmailPaused}
              onChange={(e) => setIsEmailPaused(e.target.checked)}
              className="w-4 h-4 rounded text-rose-600"
            />
            <span className="font-semibold text-zinc-600 dark:text-zinc-300">Pause Email Sending</span>
          </label>
        </div>

        {/* Sender Info Form */}
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                Sender Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Macheni Health Centre"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                Customer Reply-To Email
              </label>
              <input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="practicemanager@drmakambeni.co.za"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none font-mono"
              />
            </div>
          </div>

          {/* SINGLE CUSTOM EMAIL VERIFICATION ON AWS SES */}
          {emailMode === 'CUSTOM_EMAIL' && (
            <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border space-y-4">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                    Your Clinic / Business Email Address
                  </label>
                  <input
                    type="email"
                    value={customFromEmail}
                    onChange={(e) => setCustomFromEmail(e.target.value)}
                    placeholder="bookings@yourclinic.com or clinic@gmail.com"
                    className="w-full max-w-md px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleVerifyCustomEmail}
                    disabled={verifyingEmailIdentity}
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-1.5"
                  >
                    {verifyingEmailIdentity && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Send SES Verification Link
                  </button>
                  <button
                    onClick={handleRefreshSesStatus}
                    disabled={refreshingSesStatus}
                    className="px-3 py-2 text-xs font-bold rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300 transition-colors flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingSesStatus ? 'animate-spin' : ''}`} />
                    Refresh Status
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-zinc-500">
                AWS will send a one-click verification email to this inbox. Once clicked, all patient tickets &amp; calendar invites will be sent from this address.
              </p>
            </div>
          )}

          {/* TIER 2: CUSTOM DOMAIN & DKIM DNS RECORDS */}
          {emailMode === 'CUSTOM_DOMAIN' && (
            <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                    Your Custom Clinic Domain
                  </label>
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="drmakambeni.co.za"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                    Custom From Address (optional)
                  </label>
                  <input
                    type="email"
                    value={customFromEmail}
                    onChange={(e) => setCustomFromEmail(e.target.value)}
                    placeholder={customDomain ? `bookings@${customDomain}` : 'bookings@clinic.co.za'}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleVerifyDomain}
                  disabled={verifyingDomain}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-1.5"
                >
                  {verifyingDomain && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Generate DKIM Records
                </button>
                <button
                  onClick={handleRefreshSesStatus}
                  disabled={refreshingSesStatus}
                  className="px-3 py-2 text-xs font-bold rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300 transition-colors flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingSesStatus ? 'animate-spin' : ''}`} />
                  Refresh DNS Status
                </button>
              </div>

              {/* DNS Records Table */}
              {emailSettings?.dnsRecords && emailSettings.dnsRecords.length > 0 && (
                <div className="space-y-3 pt-3">
                  <div className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    Paste these DKIM CNAME records into your DNS provider (Cloudflare, GoDaddy, Route53):
                  </div>
                  <div className="space-y-2">
                    {emailSettings.dnsRecords.map((rec: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-border dark:border-dark-border flex items-center justify-between text-xs font-mono"
                      >
                        <div className="flex items-center gap-3 overflow-x-auto">
                          <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-bold">
                            {rec.type}
                          </span>
                          <span className="text-zinc-500 select-all">{rec.name}</span>
                          <span className="text-zinc-400">→</span>
                          <span className="text-blue-600 dark:text-blue-400 select-all">{rec.value}</span>
                        </div>
                        <button
                          onClick={() => copyToClipboard(rec.value)}
                          className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors text-zinc-400 hover:text-zinc-700"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TIER 3: CUSTOM SMTP CREDENTIALS (GMAIL / OUTLOOK / ZOHO / SENDGRID) */}
          {emailMode === 'CUSTOM_SMTP' && (
            <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-on-surface dark:text-white">Connect Your Own Email / SMTP Server</h4>
                  <p className="text-[11px] text-zinc-500">Encrypted at rest with AES-256-GCM. Use Gmail App Passwords, Google Workspace, Microsoft 365, or Zoho.</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setSmtpHost('smtp.gmail.com'); setSmtpPort('587'); setSmtpSecure(false); }}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white dark:bg-zinc-800 border border-border dark:border-zinc-700 hover:border-blue-500"
                  >
                    Preset: Gmail
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSmtpHost('smtp.office365.com'); setSmtpPort('587'); setSmtpSecure(false); }}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white dark:bg-zinc-800 border border-border dark:border-zinc-700 hover:border-blue-500"
                  >
                    Preset: M365
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSmtpHost('smtp.zoho.com'); setSmtpPort('465'); setSmtpSecure(true); }}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white dark:bg-zinc-800 border border-border dark:border-zinc-700 hover:border-blue-500"
                  >
                    Preset: Zoho
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">SMTP Host</label>
                  <input
                    type="text"
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">Port</label>
                  <input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder="587"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={smtpSecure}
                      onChange={(e) => setSmtpSecure(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    SSL/TLS (Port 465)
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">SMTP Username</label>
                  <input
                    type="text"
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="clinic@gmail.com"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">
                    Password / App Password
                  </label>
                  <input
                    type="password"
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    placeholder={emailSettings?.hasSmtpConfig ? '•••••••••••• (saved)' : 'App Password'}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">From Email (optional)</label>
                  <input
                    type="email"
                    value={smtpFrom}
                    onChange={(e) => setSmtpFrom(e.target.value)}
                    placeholder="bookings@clinic.com"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleTestSmtp}
                  disabled={testingSmtp}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 text-zinc-800 dark:text-zinc-200 transition-colors flex items-center gap-1.5"
                >
                  {testingSmtp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  Verify SMTP Connection
                </button>
              </div>
            </div>
          )}

          {/* Email Branding, Footer & Review Link */}
          <div className="p-5 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 border border-border dark:border-dark-border space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-blue-500" />
                <h4 className="text-xs font-bold text-on-surface dark:text-white uppercase tracking-wider">
                  Email Visual Branding &amp; Footer
                </h4>
              </div>
              <button
                type="button"
                onClick={() => loadEmailPreview()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-white dark:bg-zinc-800 border border-border dark:border-zinc-700 hover:border-blue-500 text-on-surface dark:text-white transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-blue-500" />
                Preview Email Templates
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">
                  Primary Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="w-9 h-9 rounded-lg border border-border dark:border-dark-border cursor-pointer bg-transparent p-0.5"
                  />
                  <input
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="flex-1 px-2.5 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">
                  Accent Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-9 h-9 rounded-lg border border-border dark:border-dark-border cursor-pointer bg-transparent p-0.5"
                  />
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="flex-1 px-2.5 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border font-mono outline-none"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">
                  Email Logo URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://yourdomain.com/logo.png"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">
                  Footer Business Address
                </label>
                <input
                  type="text"
                  value={footerAddress}
                  onChange={(e) => setFooterAddress(e.target.value)}
                  placeholder="123 Main Street, Cape Town"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 uppercase mb-1">
                  Google Review URL (for post-visit feedback emails)
                </label>
                <input
                  type="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border outline-none"
                />
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3">
              <input
                type="email"
                placeholder="test@example.com"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none w-56 font-mono"
              />
              <button
                onClick={handleTestEmail}
                disabled={testingEmail}
                className="px-3 py-2 text-xs font-bold rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 transition-colors flex items-center gap-1.5"
              >
                {testingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send Test Email
              </button>
            </div>

            <button
              onClick={() => saveEmailMutation.mutate()}
              disabled={saveEmailMutation.isPending}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-1.5 shadow-sm"
            >
              {saveEmailMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Email Configuration
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          CHANNEL 3: REAL-TIME PWA & W3C WEB PUSH PROTOCOL ($0.00)
         ========================================================================= */}
      <div className="bg-surface dark:bg-dark-surface border border-border dark:border-dark-border rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="flex items-center gap-3 border-b border-border dark:border-dark-border pb-6 mb-6">
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-on-surface dark:text-white">
                PWA Live Tracking & W3C Web Push Protocol
              </h3>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                $0.00 Zero Fee
              </span>
            </div>
            <p className="text-xs text-on-surface-variant dark:text-zinc-400 mt-0.5">
              100% free delivery to Android, Chrome, Edge, and iOS Safari PWA lock screens.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border">
            <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
              VAPID Cryptographic Keys
            </div>
            <div className="flex items-center gap-2 mt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-bold text-on-surface dark:text-white">Active (W3C Push Protocol)</span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">Talks directly to FCM & Apple APNs without intermediaries.</div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border">
            <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
              Live Presence Engine
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold text-on-surface dark:text-white">Redis 30s Heartbeat Active</span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">Automatically silences paid WhatsApp when patient is on tab.</div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border">
            <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
              iOS Safari Protocol
            </div>
            <div className="text-xs font-bold text-on-surface dark:text-white mt-1">
              Screen Wake Lock + Fallback Chime
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">Falls back to surgical WhatsApp if non-standalone iOS tab closes.</div>
          </div>
        </div>
      </div>

      {/* Email Template Live Preview Modal */}
      {showEmailPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowEmailPreview(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-zinc-950 border border-border dark:border-zinc-800 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-border dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-sm text-on-surface dark:text-white">
                  Live Rendered Email Preview
                </h4>
                <p className="text-xs text-zinc-500 truncate max-w-lg">
                  Subject: <strong className="text-zinc-800 dark:text-zinc-200">{previewData?.subject || 'Loading...'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEmailPreview(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-border dark:border-zinc-800 flex flex-wrap gap-1.5 bg-zinc-50 dark:bg-zinc-900/50">
              {[
                { key: 'APPOINTMENT_BOOKED', label: 'Booking + .ics' },
                { key: 'TICKET_INTAKE', label: 'Walk-in Pass' },
                { key: 'APPOINTMENT_REMINDER_24H', label: '24h Reminder' },
                { key: 'VISIT_COMPLETED_REVIEW', label: 'Review / CSAT' },
                { key: 'SCHEDULE_DELAY', label: 'Delay Notice' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => loadEmailPreview(item.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    previewTemplateType === item.key
                      ? 'bg-blue-600 text-white'
                      : 'bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-border dark:border-zinc-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-auto bg-zinc-100 dark:bg-zinc-900 p-4">
              {loadingPreview ? (
                <div className="h-96 flex items-center justify-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="w-5 h-5 animate-spin" /> Rendering branded template...
                </div>
              ) : previewData?.html ? (
                <iframe
                  title="Email template preview"
                  srcDoc={previewData.html}
                  className="w-full h-[520px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white"
                />
              ) : (
                <div className="h-64 flex items-center justify-center text-xs text-zinc-500">
                  Preview unavailable
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

