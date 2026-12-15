import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bell,
  Copy,
  Eye,
  Loader2,
  Mail,
  Palette,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { FeatureGuard } from '../../guards/FeatureGuard';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Switch,
  Tabs,
} from '../../ui';

export default function EmailChannel() {
  const queryClient = useQueryClient();

  const { data: tenant, isLoading: loadingTenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const { data: emailSettings, refetch: refetchEmail } = useQuery({
    queryKey: ['communication', 'email', 'settings'],
    queryFn: () => fetchApi('/communication/email/settings'),
  });

  const [emailMode, setEmailMode] = useState<
    'DEFAULT' | 'CUSTOM_EMAIL' | 'CUSTOM_DOMAIN' | 'CUSTOM_SMTP'
  >('DEFAULT');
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

  const [brandColor, setBrandColor] = useState('#4E8C3E');
  const [accentColor, setAccentColor] = useState('#D16838');
  const [logoUrl, setLogoUrl] = useState('');
  const [footerAddress, setFooterAddress] = useState('');
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [previewTemplateType, setPreviewTemplateType] = useState<string>('APPOINTMENT_BOOKED');
  const [previewData, setPreviewData] = useState<{ subject?: string; html?: string } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFrom, setSmtpFrom] = useState('');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  // load saved email settings once per fetch (render-time, no effect)
  const [emailFrom, setEmailFrom] = useState<unknown>(null);
  if (emailSettings && emailSettings !== emailFrom) {
    setEmailFrom(emailSettings);
    if (emailSettings.senderMode) setEmailMode(emailSettings.senderMode);
    if (emailSettings.displayName !== undefined) setDisplayName(emailSettings.displayName || '');
    if (emailSettings.replyToEmail !== undefined) setReplyTo(emailSettings.replyToEmail || '');
    if (emailSettings.customDomain !== undefined) setCustomDomain(emailSettings.customDomain || '');
    if (emailSettings.customFromEmail !== undefined) {
      setCustomFromEmail(emailSettings.customFromEmail || '');
    }
    if (typeof emailSettings.isEmailPaused === 'boolean') {
      setIsEmailPaused(emailSettings.isEmailPaused);
    }
    if (emailSettings.brandColor) setBrandColor(emailSettings.brandColor);
    if (emailSettings.accentColor) setAccentColor(emailSettings.accentColor);
    if (emailSettings.logoUrl !== undefined) setLogoUrl(emailSettings.logoUrl || '');
    if (emailSettings.footerAddress !== undefined) {
      setFooterAddress(emailSettings.footerAddress || '');
    }
    if (emailSettings.googleReviewUrl !== undefined) {
      setGoogleReviewUrl(emailSettings.googleReviewUrl || '');
    }
  }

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
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Domain configuration failed');
    } finally {
      setVerifyingDomain(false);
    }
  };

  const handleVerifyCustomEmail = async () => {
    if (!customFromEmail || !customFromEmail.includes('@')) {
      toast.error('Please enter a valid email address (e.g. clinic@gmail.com or desk@clinic.co.za)');
      return;
    }
    setVerifyingEmailIdentity(true);
    try {
      const res: AnyFixMe = await fetchApi('/communication/email/identity/verify', {
        method: 'POST',
        body: JSON.stringify({ email: customFromEmail.trim() }),
      });
      await refetchEmail();
      if (res.status === 'SUCCESS') {
        toast.success(`${customFromEmail} is verified on AWS SES!`);
      } else {
        toast.success(
          `Verification email sent to ${customFromEmail}! Click the link in your inbox, then click Refresh Status.`,
        );
      }
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Email verification request failed');
    } finally {
      setVerifyingEmailIdentity(false);
    }
  };

  const handleRefreshSesStatus = async () => {
    setRefreshingSesStatus(true);
    try {
      const res: AnyFixMe = await fetchApi('/communication/email/verify-status', { method: 'POST' });
      await refetchEmail();
      if (res.status === 'SUCCESS') {
        toast.success('Verified! Your custom domain/email is live on AWS SES.');
      } else {
        toast.info(
          `Verification status: ${res.status || 'PENDING'}. Please confirm DNS/inbox verification.`,
        );
      }
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to check SES status');
    } finally {
      setRefreshingSesStatus(false);
    }
  };

  const handleTestSmtp = async () => {
    if (!smtpHost || !smtpUser || !smtpPass) {
      toast.error('Enter SMTP Host, Username, and Password/App Password first');
      return;
    }
    setTestingSmtp(true);
    try {
      const res: AnyFixMe = await fetchApi('/communication/email/smtp/test', {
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
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to test SMTP connection');
    } finally {
      setTestingSmtp(false);
    }
  };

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
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to update email settings'),
  });

  const handleTestEmail = async () => {
    if (!testEmailTo) {
      toast.error('Enter email address to test');
      return;
    }
    setTestingEmail(true);
    try {
      const res: AnyFixMe = await fetchApi('/communication/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: testEmailTo, subject: 'Qmova System Verification Email' }),
      });
      if (res.success) {
        toast.success('Test email dispatched successfully!');
      } else {
        toast.error(`Email error: ${res.error}`);
      }
    } catch (err: AnyFixMe) {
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
      const res: AnyFixMe = await fetchApi(
        `/notifications/email/preview?templateType=${encodeURIComponent(tplType)}`,
      );
      setPreviewData({ subject: res.subject, html: res.html });
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to render email preview');
    } finally {
      setLoadingPreview(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  const emailStatusLabel =
    emailMode === 'DEFAULT'
      ? 'PLATFORM READY'
      : emailMode === 'CUSTOM_SMTP'
        ? emailSettings?.hasSmtpConfig
          ? 'SMTP CONFIGURED'
          : 'SMTP REQUIRED'
        : emailSettings?.sesVerificationStatus || 'NOT_STARTED';

  const emailStatusHealthy =
    emailMode === 'DEFAULT' ||
    (emailMode === 'CUSTOM_SMTP' && emailSettings?.hasSmtpConfig) ||
    emailSettings?.sesVerificationStatus === 'SUCCESS';

  return (
    <div className="space-y-6">
      {/* CHANNEL 2: MULTI-TENANT EMAIL (AWS SES & CUSTOM SMTP) */}
      <SectionCard>
        <SectionCardHeader
          icon={<Mail className="text-primary" />}
          title={
            <span className="inline-flex items-center gap-2">
              Multi-Tenant Transactional Email (AWS SES)
              <Badge tone="info" size="sm">
                $0.10 / 1,000
              </Badge>
            </span>
          }
          description="Sends booking confirmations with .ics calendar attachments, receipts, intake instructions, and 24h reminders."
          actions={
            <Tabs
              variant="pills"
              aria-label="Email delivery mode"
              value={emailMode}
              onChange={setEmailMode}
              items={[
                { id: 'DEFAULT', label: 'Tier 1: Qmova SES' },
                { id: 'CUSTOM_EMAIL', label: 'Verify Email' },
                { id: 'CUSTOM_DOMAIN', label: 'Tier 2: DKIM Domain' },
                { id: 'CUSTOM_SMTP', label: 'Tier 3: Custom SMTP' },
              ]}
            />
          }
        />

        <SectionCardBody className="space-y-5">
          {/* Health & Pause Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-container-low px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="font-medium text-on-surface-variant">Status:</span>
                <Badge dot tone={emailStatusHealthy ? 'success' : 'warning'} size="sm">
                  {emailStatusLabel}
                </Badge>
              </div>
              <span className="text-on-surface-variant">
                24h Bounce Rate:{' '}
                <strong className="tabular-nums text-on-surface">
                  {Number(emailSettings?.bounceRate24h || 0).toFixed(2)}%
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-medium text-on-surface-variant">Pause Email Sending</span>
              <Switch
                checked={isEmailPaused}
                onCheckedChange={setIsEmailPaused}
                aria-label="Pause Email Sending"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Sender Display Name">
              <Input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Macheni Health Centre"
              />
            </Field>

            <Field label="Customer Reply-To Email">
              <Input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="practicemanager@drmakambeni.co.za"
                className="font-mono text-xs"
              />
            </Field>
          </div>

          {emailMode === 'CUSTOM_EMAIL' && (
            <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                <Field label="Your Clinic / Business Email Address" className="max-w-md flex-1">
                  <Input
                    type="email"
                    value={customFromEmail}
                    onChange={(e) => setCustomFromEmail(e.target.value)}
                    placeholder="bookings@yourclinic.com or clinic@gmail.com"
                    className="font-mono text-xs"
                  />
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleVerifyCustomEmail}
                    disabled={verifyingEmailIdentity}
                    loading={verifyingEmailIdentity}
                  >
                    {verifyingEmailIdentity && <Loader2 className="size-3.5 animate-spin" />}
                    Send SES Verification Link
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRefreshSesStatus}
                    disabled={refreshingSesStatus}
                  >
                    <RefreshCw
                      className={refreshingSesStatus ? 'size-3.5 animate-spin' : 'size-3.5'}
                    />
                    Refresh Status
                  </Button>
                </div>
              </div>
              <p className="text-xs text-on-surface-variant">
                AWS sends a one-click verification email to this inbox. Once clicked, patient
                tickets and calendar invites send from this address.
              </p>
            </div>
          )}

          {emailMode === 'CUSTOM_DOMAIN' && (
            <FeatureGuard
              featureKey="customDomain"
              featureName="Custom Email Domain"
              description="Send customer notifications from your own verified domain (DKIM/SPF) on Enterprise plans."
            >
              <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Your Custom Clinic Domain">
                  <Input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="drmakambeni.co.za"
                    className="font-mono text-xs"
                  />
                </Field>
                <Field label="Custom From Address (optional)">
                  <Input
                    type="email"
                    value={customFromEmail}
                    onChange={(e) => setCustomFromEmail(e.target.value)}
                    placeholder={
                      customDomain ? `bookings@${customDomain}` : 'bookings@clinic.co.za'
                    }
                    className="font-mono text-xs"
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleVerifyDomain}
                  disabled={verifyingDomain}
                  loading={verifyingDomain}
                >
                  {verifyingDomain && <Loader2 className="size-3.5 animate-spin" />}
                  Generate DKIM Records
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRefreshSesStatus}
                  disabled={refreshingSesStatus}
                >
                  <RefreshCw
                    className={refreshingSesStatus ? 'size-3.5 animate-spin' : 'size-3.5'}
                  />
                  Refresh DNS Status
                </Button>
              </div>

              {emailSettings?.dnsRecords && emailSettings.dnsRecords.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-medium text-on-surface-variant">
                    Add these DKIM CNAME records in your DNS provider (Cloudflare, GoDaddy, Route53):
                  </div>
                  <div className="space-y-2">
                    {emailSettings.dnsRecords.map((rec: AnyFixMe, idx: number) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 font-mono text-xs"
                      >
                        <div className="flex items-center gap-3 overflow-x-auto">
                          <Badge tone="neutral" size="sm">
                            {rec.type}
                          </Badge>
                          <span className="select-all text-on-surface-variant">{rec.name}</span>
                          <span className="text-on-surface-variant">→</span>
                          <span className="select-all text-primary">{rec.value}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => copyToClipboard(rec.value)}
                          aria-label="Copy DNS record value"
                        >
                          <Copy className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </FeatureGuard>
          )}

          {emailMode === 'CUSTOM_SMTP' && (
            <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-on-surface">
                    Connect Your Own Email / SMTP Server
                  </h4>
                  <p className="text-xs text-on-surface-variant">
                    Encrypted at rest with AES-256-GCM. Use Gmail App Passwords, Google Workspace,
                    Microsoft 365, or Zoho.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setSmtpHost('smtp.gmail.com');
                      setSmtpPort('587');
                      setSmtpSecure(false);
                    }}
                  >
                    Preset: Gmail
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setSmtpHost('smtp.office365.com');
                      setSmtpPort('587');
                      setSmtpSecure(false);
                    }}
                  >
                    Preset: M365
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setSmtpHost('smtp.zoho.com');
                      setSmtpPort('465');
                      setSmtpSecure(true);
                    }}
                  >
                    Preset: Zoho
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="SMTP Host">
                  <Input
                    type="text"
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                    className="font-mono text-xs"
                  />
                </Field>
                <Field label="Port">
                  <Input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder="587"
                    className="font-mono text-xs"
                  />
                </Field>
                <div className="flex items-end pb-1.5">
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-on-surface">
                    <Switch
                      checked={smtpSecure}
                      onCheckedChange={setSmtpSecure}
                      aria-label="Use SSL/TLS on port 465"
                    />
                    SSL/TLS (Port 465)
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="SMTP Username">
                  <Input
                    type="text"
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="clinic@gmail.com"
                    className="font-mono text-xs"
                  />
                </Field>
                <Field label="Password / App Password">
                  <Input
                    type="password"
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    placeholder={emailSettings?.hasSmtpConfig ? '•••••••••••• (saved)' : 'App Password'}
                    className="font-mono text-xs"
                  />
                </Field>
                <Field label="From Email (optional)">
                  <Input
                    type="email"
                    value={smtpFrom}
                    onChange={(e) => setSmtpFrom(e.target.value)}
                    placeholder="bookings@clinic.com"
                    className="font-mono text-xs"
                  />
                </Field>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestSmtp}
                  disabled={testingSmtp}
                  loading={testingSmtp}
                >
                  {testingSmtp ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-3.5" />
                  )}
                  Verify SMTP Connection
                </Button>
              </div>
            </div>
          )}

          {/* Email Branding & Footer */}
          <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="size-4 text-primary" />
                <h4 className="text-xs font-semibold text-on-surface">
                  Email Visual Branding &amp; Footer
                </h4>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => loadEmailPreview()}>
                <Eye className="size-3.5 text-primary" />
                Preview Email Templates
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
              <Field label="Primary Color">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    aria-label="Primary email color picker"
                    className="size-9 shrink-0 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-0.5"
                  />
                  <Input
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </Field>

              <Field label="Accent Color">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    aria-label="Accent email color picker"
                    className="size-9 shrink-0 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-0.5"
                  />
                  <Input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </Field>

              <Field label="Email Logo URL (HTTPS)" className="sm:col-span-2">
                <Input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://yourdomain.com/logo.png"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Footer Business Address">
                <Input
                  type="text"
                  value={footerAddress}
                  onChange={(e) => setFooterAddress(e.target.value)}
                  placeholder="123 Main Street, Cape Town"
                />
              </Field>
              <Field label="Google Review URL (post-visit emails)">
                <Input
                  type="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                />
              </Field>
            </div>
          </div>
        </SectionCardBody>

        <SectionCardFooter className="flex-wrap">
          <div className="flex items-center gap-2">
            <Input
              type="email"
              placeholder="test@example.com"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              className="h-8 w-52 font-mono text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTestEmail}
              disabled={testingEmail}
              loading={testingEmail}
            >
              {testingEmail ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Send Test Email
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => saveEmailMutation.mutate()}
            disabled={saveEmailMutation.isPending}
            loading={saveEmailMutation.isPending}
          >
            {saveEmailMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
            Save Email Configuration
          </Button>
        </SectionCardFooter>
      </SectionCard>

      {/* CHANNEL 3: REAL-TIME PWA & WEB PUSH */}
      <SectionCard>
        <SectionCardHeader
          icon={<Bell className="text-primary" />}
          title={
            <span className="inline-flex items-center gap-2">
              PWA Live Tracking &amp; W3C Web Push Protocol
              <Badge tone="info" size="sm">
                $0.00 Zero Fee
              </Badge>
            </span>
          }
          description="100% free delivery to Android, Chrome, Edge, and iOS Safari PWA lock screens."
        />

        <SectionCardBody>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface-container-low p-4">
              <div className="text-xs font-medium text-on-surface-variant">
                VAPID Cryptographic Keys
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <ShieldCheck className="size-4 text-success" />
                <span className="text-xs font-semibold text-on-surface">
                  Active (W3C Push Protocol)
                </span>
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                Talks directly to FCM &amp; Apple APNs without intermediaries.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-container-low p-4">
              <div className="text-xs font-medium text-on-surface-variant">
                Live Presence Engine
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <Badge dot tone="success" size="sm">
                  Redis 30s Heartbeat Active
                </Badge>
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                Automatically silences paid WhatsApp when the customer tab is active.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-container-low p-4">
              <div className="text-xs font-medium text-on-surface-variant">iOS Safari Protocol</div>
              <div className="mt-1.5 text-xs font-semibold text-on-surface">
                Screen Wake Lock + Fallback Chime
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                Falls back to surgical WhatsApp if a non-standalone iOS tab closes.
              </p>
            </div>
          </div>
        </SectionCardBody>
      </SectionCard>

      {/* Live Rendered Email Preview Dialog */}
      <Dialog
        open={showEmailPreview}
        onOpenChange={(open) => {
          if (!open) setShowEmailPreview(false);
        }}
        size="xl"
        flush
      >
        <DialogHeader onClose={() => setShowEmailPreview(false)}>
          <DialogTitle>Live Rendered Email Preview</DialogTitle>
          <DialogDescription>
            Subject:{' '}
            <strong className="text-on-surface">{previewData?.subject || 'Loading...'}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="border-b border-border bg-surface-container-low px-5 py-2.5">
          <Tabs
            variant="pills"
            aria-label="Email template type preview selector"
            value={previewTemplateType}
            onChange={(key) => loadEmailPreview(key)}
            items={[
              { id: 'APPOINTMENT_BOOKED', label: 'Booking + .ics' },
              { id: 'TICKET_INTAKE', label: 'Walk-in Pass' },
              { id: 'APPOINTMENT_REMINDER_24H', label: '24h Reminder' },
              { id: 'VISIT_COMPLETED_REVIEW', label: 'Review / CSAT' },
              { id: 'SCHEDULE_DELAY', label: 'Delay Notice' },
            ]}
          />
        </div>

        <DialogBody className="bg-surface-container p-4">
          {loadingPreview ? (
            <div className="flex h-96 items-center justify-center gap-2 text-xs text-on-surface-variant">
              <Loader2 className="size-5 animate-spin" /> Rendering branded template...
            </div>
          ) : previewData?.html ? (
            <iframe
              title="Email template preview"
              srcDoc={previewData.html}
              className="h-[520px] w-full rounded-xl border border-border bg-white"
            />
          ) : (
            <div className="flex h-64 items-center justify-center text-xs text-on-surface-variant">
              Preview unavailable
            </div>
          )}
        </DialogBody>
      </Dialog>
    </div>
  );
}
