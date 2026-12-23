import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, ExternalLink, Globe, MonitorSmartphone, QrCode, Tv } from 'lucide-react';
import { departmentsOf } from '@/lib/departments';
import { fetchApi } from '../../lib/api';
import { getTenantUrl, slugify } from '../../lib/utils';
import { useLocation } from '../LocationContext';
import { WhatsAppStatusIndicator } from '../WhatsAppStatusIndicator';
import { Dialog, DialogDescription, DialogTitle, Button, Switch } from '../ui';

const PrintQRModal = dynamic(() => import('../PrintQRModal'), { ssr: false });

interface DisplaysDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Everything a customer sees outside the dashboard, in one place:
 * booking portal, door QR, self check-in kiosk and lobby TV screens.
 */
export function DisplaysDialog({ open, onOpenChange }: DisplaysDialogProps) {
  const { activeLocationId, allowedLocations: locations } = useLocation();
  const [qrOpen, setQrOpen] = useState(false);
  const [printTickets, setPrintTickets] = useState(false);

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    enabled: open,
  });

  // Proves to the server that a join came from our kiosk. Owners, admins and managers only.
  const { data: kiosk, error: kioskError, refetch: retryKioskKey } = useQuery({
    queryKey: ['tenant', 'kiosk-key'],
    queryFn: () => fetchApi('/tenant/kiosk-key'),
    enabled: open,
  });

  const subdomain: string = tenant?.subdomain || '';
  const customDomain =
    tenant?.customPortalDomainStatus === 'VERIFIED' ? tenant?.customPortalDomain : null;
  const url = (path: string) => getTenantUrl(subdomain, path, customDomain);

  const branchId = activeLocationId && activeLocationId !== 'all' ? activeLocationId : null;
  const branch = branchId ? locations.find((l: AnyFixMe) => l.id === branchId) : null;
  const queues: AnyFixMe[] = (tenant?.queues || []).filter(
    (q: AnyFixMe) => !branchId || q.locationId === branchId,
  );

  const portalUrl = url(branch ? `/booking/${slugify(branch.name)}` : '/booking');
  const kioskParams = new URLSearchParams({
    ...(branchId ? { locationId: branchId } : {}),
    ...(kiosk?.key ? { key: kiosk.key } : {}),
    ...(printTickets ? { print: '1' } : {}),
  }).toString();
  const kioskUrl = url(`/kiosk/${tenant?.id}${kioskParams ? `?${kioskParams}` : ''}`);
  const departments = departmentsOf(tenant?.services || []);
  const tvUrl = (queueId?: string, department?: string) => {
    const params = new URLSearchParams();
    if (queueId) params.set('queueId', queueId);
    if (department) params.set('department', department);
    if (branchId) params.set('locationId', branchId);
    const qs = params.toString();
    return url(`/tv/${tenant?.id}${qs ? `?${qs}` : ''}`);
  };

  const copy = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).then(
      () => toast.success(`${label} copied`),
      () => toast.error('Could not copy. Select and copy the link instead.'),
    );
  };

  const ready = Boolean(tenant?.id);
  // Staff without the right to the key still get a working link; a failed load must not hand out a weaker one.
  const kioskKeyFailed = Boolean(kioskError) && (kioskError as { status?: number }).status !== 403;
  const kioskReady = ready && !kioskKeyFailed && (Boolean(kiosk) || Boolean(kioskError));

  return (
    <>
      <Dialog open={open && !qrOpen} onOpenChange={onOpenChange}>
        <div className="space-y-4">
          <div className="space-y-1">
            <DialogTitle>Displays & QR</DialogTitle>
            <DialogDescription>
              What your customers see{branch ? ` at ${branch.name}` : ''}. Links open in a new tab.
            </DialogDescription>
          </div>

          <div className="space-y-2">
            <Row
              icon={<Globe className="size-4 text-primary" strokeWidth={1.75} />}
              title="Booking portal"
              detail="Customers book or join the line online."
            >
              <Button type="button" variant="ghost" size="icon-sm" disabled={!ready} onClick={() => copy(portalUrl, 'Portal link')} aria-label="Copy portal link">
                <Copy className="size-3.5" />
              </Button>
              <OpenLink href={portalUrl} disabled={!ready} label="Open booking portal" />
            </Row>

            <Row
              icon={<QrCode className="size-4 text-primary" strokeWidth={1.75} />}
              title="Door QR code"
              detail="Print a poster so walk-ins can scan and join."
            >
              <Button type="button" variant="outline" size="sm" disabled={!ready} onClick={() => setQrOpen(true)}>
                Print
              </Button>
            </Row>

            <div className="rounded-xl border border-border">
              <Row
                bare
                icon={<MonitorSmartphone className="size-4 text-primary" strokeWidth={1.75} />}
                title="Self check-in kiosk"
                detail="Run on a tablet at the entrance."
              >
                <Button type="button" variant="ghost" size="icon-sm" disabled={!kioskReady} onClick={() => copy(kioskUrl, 'Kiosk link')} aria-label="Copy kiosk link">
                  <Copy className="size-3.5" />
                </Button>
                <OpenLink href={kioskUrl} disabled={!kioskReady} label="Open kiosk" />
              </Row>
              {kioskKeyFailed && (
                <p role="alert" className="flex items-center justify-between gap-2 px-4 pb-3 text-xs text-danger">
                  Could not prepare the kiosk link.
                  <Button type="button" variant="outline" size="sm" onClick={() => void retryKioskKey()}>
                    Try again
                  </Button>
                </p>
              )}
              <div className="flex items-start justify-between gap-3 border-t border-border px-4 py-3">
                <span className="text-xs text-on-surface-variant">
                  <span id="kiosk-print-label" className="block text-sm font-medium text-on-surface">
                    Print a paper ticket
                  </span>
                  For a kiosk with a receipt printer. Open or copy the link again after changing this.
                </span>
                <Switch checked={printTickets} onCheckedChange={setPrintTickets} aria-labelledby="kiosk-print-label" />
              </div>
            </div>

            <div className="rounded-xl border border-border">
              <Row
                bare
                icon={<Tv className="size-4 text-primary" strokeWidth={1.75} />}
                title="Lobby TV"
                detail="Shows who is being called, with voice announcements."
              >
                <OpenLink href={tvUrl()} disabled={!ready} label="Open lobby TV for all services" />
              </Row>
              {departments.length > 1 && (
                <ul aria-label="One department only" className="border-t border-border py-1">
                  {departments.map((name) => (
                    <li key={name}>
                      <a
                        href={ready ? tvUrl(undefined, name) : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-9 items-center justify-between gap-2 px-4 py-1.5 text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                      >
                        <span className="truncate">{name} department</span>
                        <ExternalLink className="size-3.5 shrink-0 text-outline" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {queues.length > 0 && (
                <ul className="max-h-40 overflow-y-auto border-t border-border py-1">
                  {queues.map((q) => (
                    <li key={q.id}>
                      <a
                        href={ready ? tvUrl(q.id) : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-9 items-center justify-between gap-2 px-4 py-1.5 text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                      >
                        <span className="truncate">{q.name}</span>
                        <ExternalLink className="size-3.5 shrink-0 text-outline" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border p-1">
            <WhatsAppStatusIndicator variant="row" />
          </div>
        </div>
      </Dialog>

      {qrOpen && (
        <PrintQRModal
          open={qrOpen}
          queues={queues}
          onClose={() => setQrOpen(false)}
        />
      )}
    </>
  );
}

function Row({
  icon,
  title,
  detail,
  children,
  bare = false,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  children: React.ReactNode;
  bare?: boolean;
}) {
  return (
    <div className={bare ? 'flex items-center gap-3 px-4 py-3' : 'flex items-center gap-3 rounded-xl border border-border px-4 py-3'}>
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-on-surface">{title}</span>
        <span className="block text-xs text-on-surface-variant">{detail}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1">{children}</span>
    </div>
  );
}

function OpenLink({ href, disabled, label }: { href: string; disabled: boolean; label: string }) {
  return (
    <a
      href={disabled ? undefined : href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      aria-disabled={disabled}
      className="inline-flex size-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface aria-disabled:pointer-events-none aria-disabled:opacity-50"
    >
      <ExternalLink className="size-3.5" />
    </a>
  );
}
