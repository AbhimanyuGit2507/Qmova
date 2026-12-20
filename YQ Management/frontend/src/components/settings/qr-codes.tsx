import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, QrCode, ScanLine } from 'lucide-react';
import { getTenantUrl } from '../../lib/utils';
import {
  Button,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';

export default function QRCodesSettings() {
  const { data: tenant = null, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  if (isLoading) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }

  const verifiedCustomDomain =
    tenant?.customPortalDomainStatus === 'VERIFIED'
      ? tenant?.customPortalDomain
      : null;
  const publicPortalUrl =
    tenant?.subdomain || verifiedCustomDomain
      ? getTenantUrl(tenant?.subdomain || '', '', verifiedCustomDomain)
      : '';

  const handlePrint = () => {
    const printWindow = window.open('', '', 'width=800,height=800');
    if (!printWindow) return;

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const safeName = escapeHtml(tenant?.name || 'Your Business');
    const safeUrl = escapeHtml(publicPortalUrl);

    const svgElement = document.getElementById('qr-code-svg');
    const svgHtml = svgElement ? svgElement.outerHTML : '';

    printWindow.document.write(`
      <html>
        <head>
          <title>Print QR Code - ${safeName}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #fff; color: #000; }
            .container { text-align: center; max-width: 800px; width: 100%; padding: 60px; border: 2px solid #e5e7eb; border-radius: 24px; }
            h1 { font-size: 48px; margin-bottom: 16px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; }
            p { color: #4b5563; margin-bottom: 48px; font-size: 24px; font-weight: 500; }
            .qr-wrapper { margin: 0 auto 48px; display: flex; justify-content: center; }
            .qr-wrapper svg { width: 450px !important; height: 450px !important; }
            .url { background: #f3f4f6; padding: 16px 32px; border-radius: 12px; font-family: monospace; font-size: 20px; word-break: break-all; font-weight: 600; color: #111827; }
            @media print {
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .container { border: none; padding: 0; margin-top: 10vh; }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>${safeName}</h1>
            <p>Scan to Check-in</p>
            <div class="qr-wrapper">
              ${svgHtml}
            </div>
            <div class="url">${safeUrl}</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<QrCode strokeWidth={1.75} />}
        title="QR Code Check-in"
        description="Download or print your self-serve check-in QR poster."
        actions={
          <Button type="button" size="sm" onClick={handlePrint}>
            <Printer className="size-3.5" strokeWidth={1.75} />
            Print Flyer
          </Button>
        }
      />

      <SectionCardBody className="p-0">
        <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="flex flex-col justify-center gap-3 p-6">
            <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-info-soft text-primary">
              <ScanLine className="size-5" strokeWidth={1.75} />
            </div>
            <h3 className="text-sm font-semibold text-on-surface">Self-Serve Check-In</h3>
            <p className="max-w-sm text-xs leading-relaxed text-on-surface-variant">
              Place this QR code at reception or in your waiting area so visitors can scan with their phone camera to view live wait times, submit intake forms, and join the queue without installing an app.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center bg-surface-container-low/50 p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface">
              {tenant?.name || 'Your Business'}
            </p>
            <p className="mt-0.5 text-xs text-on-surface-variant">Scan to Check-in</p>

            <div className="my-5 rounded-xl border border-border bg-white p-3.5 shadow-xs">
              <QRCodeSVG
                id="qr-code-svg"
                value={publicPortalUrl}
                size={200}
                level="Q"
                includeMargin={true}
                fgColor="#0F172A"
              />
            </div>

            <code className="max-w-full break-all rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-[11px] text-on-surface-variant">
              {publicPortalUrl}
            </code>
          </div>
        </div>
      </SectionCardBody>
    </SectionCard>
  );
}
