import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Field, Input, Notice } from '@/components/ui';
import { cn } from '@/lib/utils';

type RegistrarTab = 'hostinger' | 'namecheap' | 'cloudflare' | 'direct';

interface CustomDomainStatusPayload {
  domain: string | null;
  status: 'NONE' | 'PENDING_DNS' | 'VERIFIED' | 'ERROR';
  isApex: boolean;
  hostLabel: string;
  registrableDomain: string | null;
  detectedProvider: RegistrarTab | 'godaddy';
  nameservers: string[];
  verificationToken: string | null;
  cnameTarget: string;
  serverIp: string | null;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  error: string | null;
  checks: {
    routingOk: boolean;
    ownershipOk: boolean;
    httpsReady: boolean;
    resolvedIps: string[];
    resolvedCnames: string[];
    resolvedTxt: string[];
    viaProxy: boolean;
  };
  recommendedRecords: Array<{
    type: 'A' | 'CNAME' | 'TXT';
    host: string;
    value: string;
    ttl: string;
    required: boolean;
    purpose: string;
  }>;
}

const REGISTRAR_GUIDES: Record<
  RegistrarTab,
  { label: string; steps: string[]; note: string }
> = {
  hostinger: {
    label: 'Hostinger',
    steps: [
      'Log in to Hostinger hPanel -> Domains -> click Manage on your domain.',
      'Open DNS / Nameservers -> Manage DNS records.',
      'Add the record below (enter only "@" for root domains or the prefix e.g. "book" in Name).',
      'Click Add Record, wait 1–2 minutes, then click Verify & Provision SSL below.',
    ],
    note: 'Hostinger automatically appends your domain name in the Name column — do not type your full domain twice.',
  },
  namecheap: {
    label: 'Namecheap',
    steps: [
      'Sign in to Namecheap -> Domain List -> Manage next to your domain.',
      'Click the Advanced DNS tab (requires Namecheap BasicDNS or PremiumDNS).',
      'Click Add New Record, select the exact Type and Host below, and save.',
      'Wait 1–5 minutes for propagation, then click Verify & Provision SSL.',
    ],
    note: 'In Namecheap Advanced DNS, enter only "@" or "book" as Host — never "book.yourdomain.com".',
  },
  cloudflare: {
    label: 'Cloudflare',
    steps: [
      'Open your zone in Cloudflare Dashboard -> DNS -> Records.',
      'Click Add record and enter the Name and Target / IPv4 address below.',
      'You may leave Proxy status On (Orange Cloud) or DNS Only (Grey Cloud) — both work.',
      'Click Verify & Provision SSL to confirm live routing.',
    ],
    note: 'If Proxied (Orange) is enabled, ensure SSL/TLS encryption mode in Cloudflare is set to Full or Full (Strict).',
  },
  direct: {
    label: 'Direct DNS / Any Registrar',
    steps: [
      'Open DNS Zone Management at your registrar (GoDaddy, Porkbun, Route53, Domains.co.za, etc.).',
      'Add the A record (for root domain) or CNAME record (for booking subdomain) below.',
      'Optionally add the TXT record if pre-verifying before DNS cutover.',
      'Return here and click Verify & Provision SSL.',
    ],
    note: 'Automated HTTPS SSL certificates provision automatically on the first request once DNS resolves.',
  },
};

interface CustomDomainPanelProps {
  tenantId: string;
  isEntitled: boolean;
  isWhiteLabelEntitled: boolean;
  onRequestUpgrade?: () => void;
}

export function CustomDomainPanel({
  tenantId,
  isEntitled,
  isWhiteLabelEntitled,
  onRequestUpgrade,
}: CustomDomainPanelProps) {
  const queryClient = useQueryClient();
  const [domainInput, setDomainInput] = useState('');
  const [registrarOverride, setRegistrarOverride] = useState<RegistrarTab | null>(null);
  const [showSubpathGuide, setShowSubpathGuide] = useState(false);

  const { data: statusData, isLoading } = useQuery<CustomDomainStatusPayload | null>({
    queryKey: ['tenant', tenantId, 'custom-domain'],
    queryFn: () => fetchApi(`/tenant/${tenantId}/custom-domain`),
    enabled: Boolean(tenantId),
  });

  const activeRegistrar: RegistrarTab = useMemo(() => {
    if (registrarOverride) return registrarOverride;
    const detected = statusData?.detectedProvider;
    if (
      detected === 'hostinger' ||
      detected === 'namecheap' ||
      detected === 'cloudflare'
    ) {
      return detected;
    }
    return 'hostinger';
  }, [registrarOverride, statusData?.detectedProvider]);

  const connectMutation = useMutation({
    mutationFn: (domain: string) =>
      fetchApi<CustomDomainStatusPayload>(`/tenant/${tenantId}/custom-domain`, {
        method: 'POST',
        body: JSON.stringify({ domain }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['tenant', tenantId, 'custom-domain'], res);
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Domain saved. Add the DNS record below, then verify.');
    },
    onError: (err: AnyFixMe) => {
      toast.error(err?.message || 'Unable to connect domain');
    },
  });

  const verifyMutation = useMutation({
    mutationFn: () =>
      fetchApi<CustomDomainStatusPayload>(`/tenant/${tenantId}/custom-domain/verify`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['tenant', tenantId, 'custom-domain'], res);
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      if (res?.status === 'VERIFIED') {
        toast.success(`Verified! https://${res.domain}/booking is now live.`);
      } else {
        toast.warning(res?.error || 'DNS propagation is still pending.');
      }
    },
    onError: (err: AnyFixMe) => {
      toast.error(err?.message || 'Verification check failed');
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${tenantId}/custom-domain`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setDomainInput('');
      queryClient.invalidateQueries({ queryKey: ['tenant', tenantId, 'custom-domain'] });
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Custom domain disconnected');
    },
    onError: (err: AnyFixMe) => {
      toast.error(err?.message || 'Failed to disconnect domain');
    },
  });

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val);
    toast.success(`${label} copied`);
  };

  const connectedDomain = statusData?.domain;
  const isVerified = statusData?.status === 'VERIFIED';
  const liveBookingUrl = connectedDomain ? `https://${connectedDomain}/booking` : '';
  const cleanPreviewHost = (domainInput || connectedDomain || 'book.yourdomain.com')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];

  const guide = REGISTRAR_GUIDES[activeRegistrar];

  return (
    <div id="custom-domain" className="space-y-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Globe className="size-4 text-primary" />
              Pure White-Label &amp; Custom Booking Domain
            </h3>
            {isVerified ? (
              <Badge tone="success" size="sm">Live &amp; Verified</Badge>
            ) : connectedDomain ? (
              <Badge tone="warning" size="sm">Awaiting DNS</Badge>
            ) : !isEntitled ? (
              <Badge tone="warning" size="sm">Enterprise / Custom Domain</Badge>
            ) : null}
            {isWhiteLabelEntitled && (
              <Badge tone="info" size="sm">White-Label Active</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            Serve your global booking flow on <code className="font-mono text-on-surface">yourdomain.com/booking</code> or{' '}
            <code className="font-mono text-on-surface">book.yourdomain.com/booking</code> with automatic SSL and zero platform branding.
          </p>
        </div>

        {!isEntitled && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onRequestUpgrade?.()}
          >
            <Sparkles className="size-3.5 text-warning" />
            Upgrade Plan
          </Button>
        )}
      </div>

      {!isEntitled ? (
        <Notice tone="info" title="Unlock Pure White-Label Custom Domains">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              Connect any domain via Hostinger, Namecheap, Cloudflare, or direct DNS to turn{' '}
              <code className="font-mono">yourdomain.com/booking</code> into a pure white-label booking experience.
            </span>
            <Link href="/dashboard/settings/billing">
              <Button type="button" size="xs" variant="outline">
                View Enterprise Plan
              </Button>
            </Link>
          </div>
        </Notice>
      ) : isLoading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-on-surface-variant">
          <Loader2 className="size-4 animate-spin" />
          Loading domain configuration…
        </div>
      ) : (
        <div className="space-y-4">
          {/* Domain Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!domainInput.trim()) return;
              connectMutation.mutate(domainInput.trim());
            }}
            className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface-container-low/40 p-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1 min-w-0">
              <Field
                label="Customer Booking Domain or Subdomain"
                hint={`Resulting global booking URL: https://${cleanPreviewHost}/booking`}
              >
                <Input
                  type="text"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder={connectedDomain || 'e.g. clinic.com or book.clinic.com'}
                  className="font-mono text-xs"
                />
              </Field>
            </div>
            <div className="flex items-center gap-2 shrink-0 sm:pb-6">
              <Button
                type="submit"
                size="sm"
                loading={connectMutation.isPending}
                disabled={!domainInput.trim()}
              >
                {connectedDomain ? 'Update Domain' : 'Connect Domain'}
              </Button>
              {connectedDomain && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => disconnectMutation.mutate()}
                  loading={disconnectMutation.isPending}
                  aria-label="Disconnect custom domain"
                >
                  <Trash2 className="size-3.5 text-danger" />
                </Button>
              )}
            </div>
          </form>

          {/* DNS Wizard & Live Verification */}
          {connectedDomain && statusData && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-5">
              {/* Header Status Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-on-surface">
                      {connectedDomain}
                    </span>
                    <Badge tone={statusData.isApex ? 'neutral' : 'info'} size="sm">
                      {statusData.isApex ? 'Apex Root Domain' : 'Subdomain (CNAME)'}
                    </Badge>
                    {statusData.detectedProvider !== 'direct' && (
                      <Badge tone="neutral" size="sm" className="capitalize">
                        Detected DNS: {statusData.detectedProvider}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Global Booking URL:{' '}
                    <a
                      href={liveBookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        'font-mono underline-offset-2 hover:underline',
                        isVerified ? 'text-success font-medium' : 'text-on-surface-variant',
                      )}
                    >
                      {liveBookingUrl}
                    </a>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {isVerified && (
                    <a href={liveBookingUrl} target="_blank" rel="noopener noreferrer">
                      <Button type="button" size="xs" variant="outline">
                        <ExternalLink className="size-3.5" />
                        Open /booking
                      </Button>
                    </a>
                  )}
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => verifyMutation.mutate()}
                    loading={verifyMutation.isPending}
                  >
                    <RefreshCw className="size-3.5" />
                    Verify DNS &amp; Provision SSL
                  </Button>
                </div>
              </div>

              {/* Verification Diagnostic Pills */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-container-low/40 px-3 py-2 text-xs">
                  {statusData.checks.routingOk ? (
                    <CheckCircle2 className="size-4 text-success shrink-0" />
                  ) : (
                    <AlertCircle className="size-4 text-warning shrink-0" />
                  )}
                  <div>
                    <div className="font-medium text-on-surface">DNS Routing</div>
                    <div className="text-[11px] text-on-surface-variant">
                      {statusData.checks.routingOk
                        ? statusData.checks.viaProxy
                          ? 'Active via Edge Proxy'
                          : 'Pointed to platform'
                        : 'Waiting for DNS update'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-container-low/40 px-3 py-2 text-xs">
                  {statusData.checks.ownershipOk ? (
                    <ShieldCheck className="size-4 text-success shrink-0" />
                  ) : (
                    <AlertCircle className="size-4 text-warning shrink-0" />
                  )}
                  <div>
                    <div className="font-medium text-on-surface">Ownership Proof</div>
                    <div className="text-[11px] text-on-surface-variant">
                      {statusData.checks.ownershipOk
                        ? 'TXT or HTTP verified'
                        : 'Pending DNS or TXT check'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-container-low/40 px-3 py-2 text-xs">
                  {isVerified ? (
                    <CheckCircle2 className="size-4 text-success shrink-0" />
                  ) : (
                    <AlertCircle className="size-4 text-outline shrink-0" />
                  )}
                  <div>
                    <div className="font-medium text-on-surface">Auto-SSL (HTTPS)</div>
                    <div className="text-[11px] text-on-surface-variant">
                      {isVerified ? 'Issued & auto-renewing' : 'Provisions automatically on verify'}
                    </div>
                  </div>
                </div>
              </div>

              {statusData.error && (
                <Notice tone="warning" title="Verification Details">
                  <p className="text-xs">{statusData.error}</p>
                </Notice>
              )}

              {/* Registrar Selector Tabs */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
                  {(Object.keys(REGISTRAR_GUIDES) as RegistrarTab[]).map((tabKey) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setRegistrarOverride(tabKey)}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                        activeRegistrar === tabKey
                          ? 'bg-primary text-white'
                          : 'bg-muted/50 text-on-surface-variant hover:text-on-surface',
                      )}
                    >
                      {REGISTRAR_GUIDES[tabKey].label}
                    </button>
                  ))}
                </div>

                {/* DNS Records Table */}
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 text-[11px] uppercase text-on-surface-variant">
                      <tr>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Name / Host</th>
                        <th className="px-3 py-2">Value / Points To</th>
                        <th className="px-3 py-2">TTL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {statusData.recommendedRecords.map((rec, i) => (
                        <tr key={i} className="bg-card">
                          <td className="px-3 py-2.5 font-mono font-semibold text-on-surface">
                            {rec.type}
                            {!rec.required && (
                              <span className="ml-1.5 text-[10px] font-sans font-normal text-on-surface-variant">
                                (optional)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => copyText(rec.host, 'Host')}
                              className="inline-flex items-center gap-1.5 rounded bg-muted/60 px-2 py-0.5 font-mono text-on-surface hover:bg-muted cursor-pointer"
                            >
                              {rec.host}
                              <Copy className="size-3 text-outline" />
                            </button>
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => copyText(rec.value, 'Value')}
                              className="inline-flex items-center gap-1.5 rounded bg-muted/60 px-2 py-0.5 font-mono text-on-surface hover:bg-muted break-all cursor-pointer"
                            >
                              {rec.value}
                              <Copy className="size-3 shrink-0 text-outline" />
                            </button>
                            <p className="mt-1 text-[11px] text-on-surface-variant">
                              {rec.purpose}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-on-surface-variant">{rec.ttl}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Provider Step-by-Step Instructions */}
                <div className="rounded-lg bg-muted/30 p-3.5 text-xs space-y-1.5">
                  <div className="font-semibold text-on-surface">
                    {guide.label} Setup Steps:
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-on-surface-variant">
                    {guide.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                  <p className="pt-1 text-[11px] text-primary font-medium">{guide.note}</p>
                </div>
              </div>

              {/* Co-existence Subpath Guide for keeping existing website on apex domain */}
              {!statusData.isApex && (
                <div className="rounded-lg border border-border">
                  <button
                    type="button"
                    onClick={() => setShowSubpathGuide((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-on-surface hover:bg-muted/30 cursor-pointer"
                  >
                    <span>
                      Already have a website on{' '}
                      <code className="font-mono">{statusData.registrableDomain}</code>? Keep it live and map{' '}
                      <code className="font-mono">{statusData.registrableDomain}/booking</code>
                    </span>
                    <ChevronDown
                      className={cn(
                        'size-4 text-outline transition-transform',
                        showSubpathGuide && 'rotate-180',
                      )}
                    />
                  </button>
                  {showSubpathGuide && (
                    <div className="border-t border-border p-3.5 space-y-3 text-xs text-on-surface-variant">
                      <p>
                        Point <code className="font-mono">{connectedDomain}</code> via the CNAME above, then add either rule on your main site so visitors opening{' '}
                        <code className="font-mono">https://{statusData.registrableDomain}/booking</code> land seamlessly on your booking portal:
                      </p>
                      <div className="space-y-1">
                        <div className="font-semibold text-on-surface">Hostinger / Apache (.htaccess redirect):</div>
                        <pre className="overflow-x-auto rounded bg-muted p-2.5 font-mono text-[11px] text-on-surface">
{`Redirect 302 /booking https://${connectedDomain}/booking`}
                        </pre>
                      </div>
                      <div className="space-y-1">
                        <div className="font-semibold text-on-surface">Cloudflare / Nginx invisible proxy (keeps /booking URL):</div>
                        <pre className="overflow-x-auto rounded bg-muted p-2.5 font-mono text-[11px] text-on-surface">
{`location ^~ /booking {
  proxy_pass https://${connectedDomain}/booking;
  proxy_set_header Host ${connectedDomain};
}`}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

