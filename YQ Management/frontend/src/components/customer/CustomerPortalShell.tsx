import { tr, useLanguage } from '@/lib/i18n';
import { LanguageSwitcher, useCustomerLanguage } from './LanguageSwitcher';
import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { MotionConfig } from 'framer-motion';
import { Moon, Search, Sun, Check, ChevronLeft } from 'lucide-react';
import { useTheme } from '../ThemeProvider';
import { TenantSupportFooter } from '../TenantSupportFooter';
import { cn } from '@/lib/utils';
import {
  resolvePortalTemplate,
  type PortalCornerStyle,
  type PortalMotionStyle,
  type PortalTemplateId,
} from '@yq/shared';
import {
  DEFAULT_BRAND_COLOR,
  buildBrandTheme,
  getBrandCssVars,
} from '@/lib/brand-theme';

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
    enabled?: boolean;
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
      templateId?: PortalTemplateId;
      cornerStyle?: PortalCornerStyle;
      motionStyle?: PortalMotionStyle;
    };
    pwa?: {
      enabled?: boolean;
      appName?: string;
      promptMessage?: string;
    };
  } | null;
}

export type CustomerPortalMode = 'standard' | 'compact' | 'kiosk' | 'tv' | 'minimal';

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
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  hasStickyFooter?: boolean;
  mode?: CustomerPortalMode;
  className?: string;
  children: React.ReactNode;
}

const WIDTH_CLASS: Record<NonNullable<CustomerPortalShellProps['maxWidth']>, string> = {
  sm: 'max-w-lg',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
  xl: 'max-w-5xl',
  full: 'max-w-none',
};

let stickyFooterMountCount = 0;

function syncStickyFooterFlag() {
  if (typeof document === 'undefined') return;
  if (stickyFooterMountCount > 0) {
    document.body.dataset.portalStickyFooter = 'true';
  } else {
    delete document.body.dataset.portalStickyFooter;
  }
}

export function CustomerPortalShell({
  title,
  description,
  tenant,
  subtitle,
  backHref,
  onBack,
  backLabel = tr('Back'),
  lookupHref,
  headerRight,
  maxWidth = 'lg',
  hasStickyFooter = false,
  mode = 'standard',
  className,
  children,
}: CustomerPortalShellProps) {
  useLanguage();
  useCustomerLanguage(mode === 'tv' ? 'off' : mode === 'kiosk' ? 'kiosk' : 'personal');
  const { resolvedTheme, setTheme } = useTheme();
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  const isBrandingAllowed =
    tenant?.planFeatures?.customBranding !== false &&
    tenant?.branding?.enabled !== false;

  const rawBrandColor =
    isBrandingAllowed && tenant?.branding?.primaryColor
      ? tenant.branding.primaryColor
      : DEFAULT_BRAND_COLOR;

  const isDark = resolvedTheme === 'dark';
  const brandTheme = buildBrandTheme(rawBrandColor, isDark);
  const brandVars = getBrandCssVars(rawBrandColor, isDark);

  const activeTemplate = resolvePortalTemplate(
    isBrandingAllowed ? tenant?.customerExperience?.portal?.templateId : undefined,
  );
  const cornerStyle =
    (isBrandingAllowed && tenant?.customerExperience?.portal?.cornerStyle) ||
    activeTemplate.corners;
  const motionStyle =
    (isBrandingAllowed && tenant?.customerExperience?.portal?.motionStyle) ||
    activeTemplate.motion;

  const isWhiteLabel =
    tenant?.planFeatures?.customBranding === true
      ? Boolean(
          tenant?.customerExperience?.portal?.whiteLabelEnabled ??
            (tenant?.planFeatures?.whiteLabeling === true ||
              tenant?.customPortalDomainVerified === true),
        )
      : false;

  const showPoweredBy =
    !isWhiteLabel &&
    tenant?.planFeatures?.poweredByBadge !== false;

  const displayName = tenant?.name || tr('Booking Portal');
  const logoUrl = isBrandingAllowed ? tenant?.branding?.logoUrl : undefined;
  const logoError = Boolean(logoUrl && failedLogoUrl === logoUrl);
  const faviconUrl =
    tenant?.customerExperience?.portal?.faviconUrl ||
    (isWhiteLabel ? logoUrl : undefined);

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

  // Expose white-label marker so CookieConsent avoids blocked SaaS routes on custom domains
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isWhiteLabel) {
      document.body.dataset.portalWhiteLabel = 'true';
    } else {
      delete document.body.dataset.portalWhiteLabel;
    }
    return () => {
      delete document.body.dataset.portalWhiteLabel;
    };
  }, [isWhiteLabel]);

  const manifestHref = tenant?.subdomain
    ? `/api/manifest?subdomain=${encodeURIComponent(tenant.subdomain)}`
    : '/api/manifest';

  const showChrome = mode === 'standard' || mode === 'compact';

  return (
    <MotionConfig reducedMotion={motionStyle === 'none' ? 'always' : 'user'}>
      <div
        className={cn(
          'min-h-dvh flex flex-col bg-canvas text-on-surface selection:bg-primary/15',
          className,
        )}
        data-brand-scope
        data-portal-template={activeTemplate.id}
        data-portal-corners={cornerStyle}
        data-portal-motion={motionStyle}
        style={brandVars}
      >
        <Head>
          <title>{title}</title>
          {description && <meta name="description" content={description} />}
          <meta name="theme-color" content={brandTheme.brandSolid} />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          {faviconUrl && <link rel="icon" href={faviconUrl} />}
          <link key="portal-manifest" rel="manifest" href={manifestHref} />
          {tenant?.customerExperience?.pwa?.enabled !== false && (
            <>
              <meta name="mobile-web-app-capable" content="yes" />
              <meta name="apple-mobile-web-app-capable" content="yes" />
              <meta name="apple-mobile-web-app-title" content={tenant?.customerExperience?.pwa?.appName || displayName} />
            </>
          )}
        </Head>

        {showChrome && (
          <a
            href="#portal-main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-lg focus:px-3 focus:py-2 focus:text-xs focus:font-semibold"
            style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
          >
            {tr('Skip to main content')}
          </a>
        )}

        {showChrome && (
          <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
            <div className={cn('mx-auto flex min-h-14 sm:min-h-16 items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6', WIDTH_CLASS[maxWidth])}>
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                {(onBack || backHref) && (
                  onBack ? (
                    <button
                      type="button"
                      onClick={onBack}
                      aria-label={backLabel}
                      className="inline-flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <Link
                      href={backHref!}
                      aria-label={backLabel}
                      className="inline-flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </Link>
                  )
                )}

                {logoUrl && !logoError ? (
                  <div className="size-10 shrink-0 rounded-xl border border-border bg-surface-container-lowest p-1 flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logoUrl}
                      alt={displayName}
                      onError={() => setFailedLogoUrl(logoUrl)}
                      className="size-full object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="size-10 shrink-0 rounded-xl flex items-center justify-center font-bold text-sm shadow-xs"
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
                    <p className="truncate text-xs sm:text-xs font-medium text-on-surface-variant leading-tight mt-0.5">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {headerRight}
                <LanguageSwitcher />
                {lookupHref && (
                  <Link
                    href={lookupHref}
                    aria-label={tr('Find Ticket')}
                    className="inline-flex min-h-11 sm:min-h-10 min-w-11 sm:min-w-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-container-low px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                  >
                    <Search className="size-3.5 text-on-surface-variant" aria-hidden="true" />
                    <span className="hidden sm:inline">{tr('Find Ticket')}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setTheme(isDark ? 'light' : 'dark')}
                  aria-label={isDark ? tr('Switch to light theme') : tr('Switch to dark theme')}
                  className="inline-flex size-11 sm:size-10 items-center justify-center rounded-xl border border-border bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
                >
                  {isDark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
          </header>
        )}

        {mode === 'kiosk' || mode === 'tv' ? (
          <main id="portal-main" className="flex-1 flex flex-col">
            {children}
          </main>
        ) : mode === 'minimal' ? (
          <main id="portal-main" className={cn('mx-auto w-full flex-1 flex flex-col items-center justify-center px-4 py-8', WIDTH_CLASS[maxWidth])}>
            <div className="mb-4 self-end">
              <LanguageSwitcher />
            </div>
            {children}
          </main>
        ) : (
          <>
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
                <div className="mt-4 flex items-center justify-center gap-1.5 text-xs font-medium text-on-surface-variant">
                  <span>{tr('Powered by')}</span>
                  <span className="font-bold tracking-tight text-on-surface">Qmova</span>
                </div>
              )}
            </footer>
          </>
        )}
      </div>
    </MotionConfig>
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
    <nav aria-label={tr('Booking steps')} className="mb-5 sm:mb-6">
      {/* Longer languages scroll sideways on a phone, so the keyboard must reach it too. */}
      <ol
        tabIndex={0}
        className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar rounded-lg py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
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
                    'inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    isCurrent
                      ? 'shadow-xs'
                      : isCompleted
                        ? 'bg-success-soft text-success hover:opacity-85 cursor-pointer'
                        : 'bg-surface-container text-on-surface-variant cursor-default',
                  )}
                  style={
                    isCurrent
                      ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                      : undefined
                  }
                >
                  <span
                    className={cn(
                      'inline-flex size-4 items-center justify-center rounded-full text-xs font-bold',
                      isCompleted
                        ? 'bg-success/15 text-success'
                        : !isCurrent && 'bg-surface-container-high text-on-surface-variant',
                    )}
                    style={
                      isCurrent
                        ? {
                            backgroundColor: 'color-mix(in oklab, var(--brand-fg) 18%, transparent)',
                            color: 'var(--brand-fg)',
                          }
                        : undefined
                    }
                  >
                    {isCompleted ? <Check className="size-2.5" strokeWidth={3} aria-hidden="true" /> : idx + 1}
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
  const ref = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    stickyFooterMountCount += 1;
    syncStickyFooterFlag();

    const el = ref.current;
    const updateHeight = () => {
      if (!el || typeof document === 'undefined') return;
      const isMobile = window.innerWidth < 640;
      if (isMobile) {
        document.body.style.setProperty('--portal-sticky-footer-h', `${el.offsetHeight}px`);
      } else {
        document.body.style.removeProperty('--portal-sticky-footer-h');
      }
    };

    updateHeight();
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(updateHeight) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', updateHeight);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateHeight);
      stickyFooterMountCount = Math.max(0, stickyFooterMountCount - 1);
      syncStickyFooterFlag();
      if (stickyFooterMountCount === 0 && typeof document !== 'undefined') {
        document.body.style.removeProperty('--portal-sticky-footer-h');
      }
    };
  }, []);

  return (
    <div
      ref={ref}
      data-testid="portal-sticky-footer"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:mt-6 sm:rounded-xl sm:border sm:bg-card sm:p-4',
        className,
      )}
    >
      <div className="mx-auto max-w-2xl flex items-center justify-between gap-3">
        {children}
      </div>
    </div>
  );
}
