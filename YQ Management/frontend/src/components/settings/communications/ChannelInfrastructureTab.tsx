import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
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

  // Local State: WhatsApp Meta
  const [provider, setProvider] = useState<'META_CLOUD' | 'EVOLUTION'>(
    tenant?.whatsappProvider || 'META_CLOUD'
  );
  const [metaToken, setMetaToken] = useState('');
  const [metaPhoneId, setMetaPhoneId] = useState('');
  const [metaWabaId, setMetaWabaId] = useState('');
  const [testWaPhone, setTestWaPhone] = useState('');
  const [testingWa, setTestingWa] = useState(false);

  // Local State: Email SES
  const [emailMode, setEmailMode] = useState<'DEFAULT' | 'CUSTOM_DOMAIN' | 'CUSTOM_SMTP'>(
    emailSettings?.senderMode || 'DEFAULT'
  );
  const [displayName, setDisplayName] = useState(emailSettings?.displayName || '');
  const [replyTo, setReplyTo] = useState(emailSettings?.replyToEmail || '');
  const [customDomain, setCustomDomain] = useState(emailSettings?.customDomain || '');
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);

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
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-on-surface dark:text-white">Evolution API Instance</h4>
                <p className="text-xs text-zinc-500">
                  Instance ID: <span className="font-mono">{tenant?.whatsappInstanceId || 'Not provisioned'}</span>
                </p>
              </div>
              <span
                className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                  tenant?.whatsappConnected
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                }`}
              >
                {tenant?.whatsappConnected ? 'CONNECTED' : 'DISCONNECTED'}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              Evolution API connects via WhatsApp Web session emulation. For enterprise volume, Meta Cloud API is recommended.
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
          <div className="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl border border-border dark:border-dark-border">
            <button
              onClick={() => setEmailMode('DEFAULT')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'DEFAULT'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Tier 1: Instant Default
            </button>
            <button
              onClick={() => setEmailMode('CUSTOM_DOMAIN')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'CUSTOM_DOMAIN'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Tier 2: Custom Domain (DKIM)
            </button>
            <button
              onClick={() => setEmailMode('CUSTOM_SMTP')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                emailMode === 'CUSTOM_SMTP'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Tier 3: Custom SMTP
            </button>
          </div>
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

          {/* TIER 2: CUSTOM DOMAIN & DKIM DNS RECORDS */}
          {emailMode === 'CUSTOM_DOMAIN' && (
            <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-border dark:border-dark-border space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1">
                    Your Custom Clinic Domain
                  </label>
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="drmakambeni.co.za"
                    className="w-full max-w-md px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>
                <button
                  onClick={handleVerifyDomain}
                  disabled={verifyingDomain}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-1.5 self-end"
                >
                  {verifyingDomain && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Generate DKIM Records
                </button>
              </div>

              {/* DNS Records Table */}
              {emailSettings?.dnsRecords && emailSettings.dnsRecords.length > 0 && (
                <div className="space-y-3 pt-3">
                  <div className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                    Paste these 3 CNAMEs + 1 MX record into your DNS provider (Cloudflare, GoDaddy, Route53):
                  </div>
                  <div className="space-y-2">
                    {emailSettings.dnsRecords.map((rec: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-border dark:border-dark-border flex items-center justify-between text-xs font-mono"
                      >
                        <div className="flex items-center gap-3">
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

          {/* Action Row */}
          <div className="flex items-center justify-between pt-2">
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
    </div>
  );
}

