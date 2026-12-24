import { tr } from '@/lib/i18n';
import React from 'react';
import { Mail, Phone } from 'lucide-react';

interface TenantSupportFooterProps {
  tenant: {
    supportEmail?: string;
    supportPhone?: string;
    showSupportInfo?: boolean;
    [key: string]: AnyFixMe;
  } | null;
}

export function TenantSupportFooter({ tenant }: TenantSupportFooterProps) {
  if (!tenant) return null;

  const showSupport = tenant.showSupportInfo !== false;
  const hasContactInfo = !!tenant.supportEmail || !!tenant.supportPhone;

  if (!showSupport || !hasContactInfo) return null;

  return (
    <div className="w-full text-center mt-12 pt-6 pb-8 border-t border-border">
      <p className="text-sm text-on-surface-variant font-medium mb-2">{tr('Need help?')}</p>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm">
        {tenant.supportEmail && (
          <a
            href={`mailto:${tenant.supportEmail}`}
            className="flex items-center gap-1.5 font-medium hover:opacity-80 transition-opacity"
            style={{ color: 'var(--brand-ink, var(--primary))' }}
          >
            <Mail className="size-4" strokeWidth={1.75} />
            {tenant.supportEmail}
          </a>
        )}

        {tenant.supportEmail && tenant.supportPhone && (
          <span className="hidden sm:inline text-on-surface-variant/30">•</span>
        )}

        {tenant.supportPhone && (
          <a
            href={`tel:${tenant.supportPhone}`}
            className="flex items-center gap-1.5 font-medium hover:opacity-80 transition-opacity"
            style={{ color: 'var(--brand-ink, var(--primary))' }}
          >
            <Phone className="size-4" strokeWidth={1.75} />
            {tenant.supportPhone}
          </a>
        )}
      </div>
    </div>
  );
}
