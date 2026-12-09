import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Moon, Search, Sun, Check, ChevronLeft } from 'lucide-react';
import { getContrastForeground } from '@yq/shared';
import { useTheme } from '../ThemeProvider';
import { TenantSupportFooter } from '../TenantSupportFooter';
import { cn } from '@/lib/utils';

export interface PortalTenantMeta {
  id?: string;
  name?: string;
  subdomain?: string;
  customPortalDomain?: string | null;
  customPortalDomainVerified?: boolean;
  supportEmail?: string;
  supportPhone?: string;
  showSupportInfo?: boolean;
  branding?: {
    primaryColor?: string;
    secondaryColor?: string;
    logoUrl?: string;
  } | null;
  planFeatures?: {
    customBranding?: boolean;
    poweredByBadge?: boolean;
    whiteLabeling?: boolean;
  } | null;
  customerExperience?: {
    themeMode?: 'light' | 'dark' | 'system';
    portal?: {
      faviconUrl?: string;
      whiteLabelEnabled?: boolean;
    };
    pwa?: {
      enabled?: boolean;
      appName?: string;
      promptMessage?: string;
    };
  } | null;
}

export interface CustomerPortalShellProps {
  title: string;
  description?: string;
  tenant?: PortalTenantMeta | null;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  lookupHref?: string;
  headerRight?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
  hasStickyFooter?: boolean;
  children: React.ReactNode;
}

const WIDTH_CLASS = {
  sm: 'max-w-lg',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
  xl: 'max-w-5xl',
};

export function CustomerPortalShell({
  title,
  description,
  tenant,
  subtitle,
  backHref,
  onBack,
  backLabel = 'Back',
  lookupHref,
  headerRight,
  maxWidth = 'lg',
  hasStickyFooter = false,
  children,
}: CustomerPortalShellProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [logoError, setLogoError] = useState(false);

  const brandColor =
    tenant?.planFeatures?.customBranding !== false && tenant?.branding?.primaryColor
      ? tenant.branding.primaryColor
      : '#4f46e5';
  const brandForeground = getContrastForeground(brandColor);

  const isWhiteLabel =
    tenant?.planFeatures?.whiteLabeling === true ||
    tenant?.customPortalDomainVerified === true;

  const showPoweredBy =
    !isWhiteLabel &&
    tenant?.planFeatures?.poweredByBadge !== false;

  const displayName = tenant?.name || 'Booking Portal';
  const logoUrl = tenant?.branding?.logoUrl;
  const faviconUrl =
    tenant?.customerExperience?.portal?.faviconUrl ||
    (isWhiteLabel ? logoUrl : undefined);

  useEffect(() => {
    setLogoError(false);
  }, [logoUrl]);

  // Honor tenant theme preference once when the visitor hasn't stored a personal theme override
  useEffect(() => {
    if (typeof window === 'undefined' || !tenant?.customerExperience?.themeMode) return;
    try {
      const stored = localStorage.getItem('theme');
      if (!stored) {
        setTheme(tenant.customerExperience.themeMode);
      }
    } catch {
      // ignore storage errors
    }
  }, [tenant?.customerExperience?.themeMode, setTheme]);

  const manifestHref =
    typeof window !== 'undefined'
      ? `/api/manifest?host=${encodeURIComponent(window.location.hostname)}${tenant?.subdomain ? `&subdomain=${encodeURIComponent(tenant.subdomain)}` : ''}`
      : tenant?.subdomain
        ? `/api/manifest?subdomain=${encodeURIComponent(tenant.subdomain)}`
        : '/api/manifest';

  return (
    <div
      className="min-h-dvh flex flex-col bg-canvas text-on-surface selection:bg-primary/15"
      style={
        {
          '--brand': brandColor,
          '--brand-fg': brandForeground,
        } as React.CSSProperties
      }
    >
      <Head>
        <title>{title}</title>
        {description && <meta name="description" content={description} />}
        <meta name="theme-color" content={brandColor} />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        {faviconUrl && <link rel="icon" href={faviconUrl} />}
        <link rel="manifest" href={manifestHref} />
        {tenant?.customerExperience?.pwa?.enabled !== false && (
          <>
            <meta name="mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-title" content={tenant?.customerExperience?.pwa?.appName || displayName} />
          </>
        )}
      </Head>

      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/85 backdrop-blur-md">
        <div className={cn('mx-auto flex min-h-14 sm:min-h-16 items-center justify-between gap-3 px-4 sm:px-6', WIDTH_CLASS[maxWidth])}>
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {(onBack || backHref) && (
              onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={backLabel}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <ChevronLeft className="size-4" />
                </button>
              ) : (
                <Link
                  href={backHref!}
                  aria-label={backLabel}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors"
                >
                  <ChevronLeft className="size-4" />
                </Link>
              )
            )}

            {logoUrl && !logoError ? (
              <div className="size-9 sm:size-10 shrink-0 rounded-xl border border-border bg-white p-1 flex items-center justify-center overflow-hidden">
                <img
                  src={logoUrl}
                  alt={displayName}
                  onError={() => setLogoError(true)}
                  className="size-full object-contain"
                />
              </div>
            ) : (
              <div
                className="size-9 sm:size-10 shrink-0 rounded-xl flex items-center justify-center font-bold text-sm shadow-xs"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                aria-hidden="true"
              >
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-sm sm:text-base font-bold tracking-tight text-on-surface leading-tight">
                {displayName}
              </p>
              {subtitle && (
                <p className="truncate text-[11px] sm:text-xs font-medium text-on-surface-variant leading-tight mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {headerRight}
            {lookupHref && (
              <Link
                href={lookupHref}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface-container-low px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
              >
                <Search className="size-3.5 text-on-surface-variant" />
                <span className="hidden sm:inline">Find Ticket</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
            >
              {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <main
        id="portal-main"
        className={cn(
          'mx-auto w-full flex-1 px-4 sm:px-6 pt-5 sm:pt-7',
          hasStickyFooter ? 'pb-28 sm:pb-12' : 'pb-10 sm:pb-12',
          WIDTH_CLASS[maxWidth],
        )}
      >
        {children}
      </main>

      <footer className={cn('mx-auto w-full px-4 sm:px-6', WIDTH_CLASS[maxWidth], hasStickyFooter ? 'pb-24 sm:pb-8' : 'pb-8')}>
        {tenant && <TenantSupportFooter tenant={tenant} />}
        {showPoweredBy && (
          <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-on-surface-variant/75">
            <span>Powered by</span>
            <span className="font-bold tracking-tight text-on-surface-variant">Qmova</span>
          </div>
        )}
      </footer>
    </div>
  );
}

export interface ProgressStepItem {
  id: string;
  label: string;
}

export function StepProgressBar({
  steps,
  currentStepIndex,
  onStepClick,
}: {
  steps: ProgressStepItem[];
  currentStepIndex: number;
  onStepClick?: (index: number) => void;
}) {
  if (steps.length <= 1) return null;

  return (
    <nav aria-label="Booking steps" className="mb-5 sm:mb-6">
      <ol className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentStepIndex;
          const isCurrent = idx === currentStepIndex;
          const clickable = Boolean(onStepClick && isCompleted);

          return (
            <React.Fragment key={step.id}>
              <li className="shrink-0">
                <button
                  type="button"
                  disabled={!clickable}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => clickable && onStepClick?.(idx)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
                    isCurrent
                      ? 'shadow-xs'
                      : isCompleted
                        ? 'bg-success-soft text-success hover:opacity-85 cursor-pointer'
                        : 'bg-surface-container text-on-surface-variant/75 cursor-default',
                  )}
                  style={
                    isCurrent
                      ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                      : undefined
                  }
                >
                  <span
                    className={cn(
                      'inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold',
                      isCurrent
                        ? 'bg-white/20'
                        : isCompleted
                          ? 'bg-success/15 text-success'
                          : 'bg-surface-container-high text-on-surface-variant',
                    )}
                  >
                    {isCompleted ? <Check className="size-2.5" strokeWidth={3} /> : idx + 1}
                  </span>
                  <span>{step.label}</span>
                </button>
              </li>
              {idx < steps.length - 1 && (
                <li aria-hidden="true" className="h-px w-3 sm:w-5 shrink-0 bg-border" />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export function PortalStickyFooter({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:mt-6 sm:rounded-2xl sm:border sm:bg-card/80 sm:p-4',
        className,
      )}
    >
      <div className="mx-auto max-w-2xl flex items-center justify-between gap-3">
        {children}
      </div>
    </div>
  );
}

