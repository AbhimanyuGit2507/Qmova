import * as React from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink, PartyPopper } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, CardContent, Input, Notice, Skeleton } from '@/components/ui';
import { getTenantUrl } from '@/lib/utils';
import { AiSetupCard } from './AiSetupCard';

interface Props {
  subdomain?: string;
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

/** Step 3: the booking link and QR code, then the optional AI card. */
export function StepShare({
  subdomain,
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

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-on-surface">
          <PartyPopper className="size-6 text-primary" aria-hidden /> {businessName || 'Your workspace'} is ready
        </h1>
        <p className="text-sm text-on-surface-variant">
          Share this link or QR code so customers can book {offeringName ? `"${offeringName}"` : 'with you'}
          {walkIn ? ' or join your queue' : ''}.
        </p>
      </header>

      <Card>
        <CardContent className="grid grid-cols-1 gap-6 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <div
            ref={qrRef}
            className="mx-auto flex size-48 items-center justify-center rounded-xl border border-border bg-white p-3"
          >
            {link ? (
              <QRCodeSVG value={link} size={168} level="M" role="img" aria-label={`QR code for ${link}`} />
            ) : (
              <Skeleton className="size-40" />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="onb-booking-link" className="text-sm font-medium text-on-surface">
                Booking link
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

      {!aiDismissed && <AiSetupCard serviceId={serviceId} offeringName={offeringName} onDismiss={onDismissAi} />}

      <Notice tone="info" title="More you can set up later">
        Connect WhatsApp or Google, and invite your team, from{' '}
        <Link href="/dashboard/settings/integrations" className="font-semibold underline">
          Settings
        </Link>
        . Choose a plan any time from Billing.
      </Notice>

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
