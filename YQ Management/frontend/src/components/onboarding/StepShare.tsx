import * as React from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  LayoutDashboard,
  MessageCircle,
  PartyPopper,
  Tv,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, CardContent, Input, Notice, Skeleton } from '@/components/ui';
import { getTenantUrl } from '@/lib/utils';
import { AiSetupCard } from './AiSetupCard';

interface Props {
  subdomain?: string;
  tenantId?: string;
  industryKey?: string;
  businessName: string;
  offeringName: string;
  walkIn: boolean;
  serviceId: string;
  aiDismissed: boolean;
  onDismissAi: () => void;
  finishing: boolean;
  finishError?: string;
  onBack: () => void;
  onFinish: () => void;
}

/** Step 3: Booking link + QR poster download, AI stage drafter, and Go-Live Launch Kit. */
export function StepShare({
  subdomain,
  tenantId,
  industryKey,
  businessName,
  offeringName,
  walkIn,
  serviceId,
  aiDismissed,
  onDismissAi,
  finishing,
  finishError,
  onBack,
  onFinish,
}: Props) {
  const link = subdomain ? getTenantUrl(subdomain, '/booking') : '';
  const tvLink = tenantId ? `/tv/${tenantId}` : '/dashboard/display-picker';
  const [copied, setCopied] = React.useState(false);
  const qrRef = React.useRef<HTMLDivElement>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy. Select the link and copy it by hand.');
    }
  };

  const downloadQr = () => {
    const svg = qrRef.current?.querySelector('svg');
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subdomain || 'booking'}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const launchActions = [
    {
      icon: LayoutDashboard,
      title: 'Open Service Desk',
      note: 'Manage live walk-ins & bookings',
      href: '/dashboard/service-desk',
      ready: true,
    },
    {
      icon: UserCheck,
      title: 'Preview My Desk',
      note: 'See the staff & specialist view',
      href: '/dashboard/my-desk',
      ready: true,
    },
    {
      icon: Tv,
      title: 'Launch Lobby TV',
      note: 'Open ticket-only board on any TV',
      href: tvLink,
      external: true,
      ready: true,
    },
    {
      icon: MessageCircle,
      title: 'Connect WhatsApp',
      note: 'Optional · AI booking & alerts',
      href: '/dashboard/settings/integrations?tab=whatsapp',
      ready: false,
    },
    {
      icon: CreditCard,
      title: 'Set up payments',
      note: 'Optional · Stripe or Paystack deposits',
      href: '/dashboard/settings/payments',
      ready: false,
    },
    {
      icon: Users,
      title: 'Invite your team',
      note: 'Optional · Assign desk roles',
      href: '/dashboard/settings/team',
      ready: false,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-200/80 mb-1">
          <PartyPopper className="size-3.5" aria-hidden /> Live on your 14-day Growth trial
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-on-surface">
          {businessName || 'Your workspace'} is ready
        </h1>
        <p className="text-sm text-on-surface-variant">
          Customers can already book {offeringName ? `"${offeringName}"` : 'with you'}
          {walkIn ? ' or join your walk-in queue' : ''} using the link or door QR below.
        </p>
      </header>

      <Card>
        <CardContent className="grid grid-cols-1 gap-6 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <div
            ref={qrRef}
            className="mx-auto flex size-44 items-center justify-center rounded-2xl border border-border bg-white p-3 shadow-xs"
          >
            {link ? (
              <QRCodeSVG value={link} size={152} level="M" role="img" aria-label={`QR code for ${link}`} />
            ) : (
              <Skeleton className="size-36" />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="onb-booking-link" className="text-sm font-medium text-on-surface">
                Your live booking link
              </label>
              {link ? (
                <Input id="onb-booking-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
              ) : (
                <Skeleton className="h-10" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={copy} disabled={!link}>
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
              <Button type="button" variant="outline" onClick={downloadQr} disabled={!link}>
                <Download className="size-4" aria-hidden /> Download QR
              </Button>
              {link && (
                <Button
                  type="button"
                  variant="ghost"
                  render={<a href={link} target="_blank" rel="noreferrer" />}
                  nativeButton={false}
                >
                  <ExternalLink className="size-4" aria-hidden /> Preview
                </Button>
              )}
            </div>
            <p className="sr-only" role="status" aria-live="polite">
              {copied ? 'Link copied to the clipboard' : ''}
            </p>
          </div>
        </CardContent>
      </Card>

      {!aiDismissed && (
        <AiSetupCard
          serviceId={serviceId}
          offeringName={offeringName}
          industryKey={industryKey}
          onDismiss={onDismissAi}
        />
      )}

      {/* Go-Live Launch Kit: clarifies immediately usable vs optional finishing steps */}
      <section aria-labelledby="launch-kit-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="launch-kit-heading" className="text-sm font-semibold text-on-surface">
            Your launch kit
          </h2>
          <Link href="/dashboard/setup-guide" className="text-xs font-medium text-primary hover:underline">
            Full setup checklist →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {launchActions.map((item) => {
            const inner = (
              <div className="group flex h-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-primary/60 hover:bg-primary/[0.03]">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                      item.ready ? 'bg-[#06141D] text-[#F5A623]' : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    <item.icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-on-surface">{item.title}</p>
                    <p className="truncate text-xs text-on-surface-variant">{item.note}</p>
                  </div>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-on-surface-variant transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </div>
            );
            return item.external ? (
              <a key={item.title} href={item.href} target="_blank" rel="noreferrer" className="block">
                {inner}
              </a>
            ) : (
              <Link key={item.title} href={item.href} className="block">
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      {finishError && (
        <Notice tone="danger" title="Could not finish">
          {finishError}
        </Notice>
      )}

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack} disabled={finishing}>
          Back
        </Button>
        <Button type="button" size="lg" loading={finishing} onClick={onFinish}>
          Go to my dashboard
        </Button>
      </div>
    </div>
  );
}
