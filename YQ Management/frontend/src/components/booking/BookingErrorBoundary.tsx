import { tr } from '@/lib/i18n';
import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  RefreshCw,
  Phone,
  Mail,
  MessageSquare,
  Store,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  RotateCcw,
  LifeBuoy,
} from 'lucide-react';
import { buildBrandTheme, DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';

interface Props {
  tenant?: AnyFixMe;
  selectedLocationId?: string | null;
  onRetry?: () => void;
  onPayAtCounter?: () => void;
  onReset?: () => void;
  primaryColor?: string;
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
  copied: boolean;
}

export class BookingErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    showDetails: false,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { 
      hasError: true, 
      error 
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[BookingErrorBoundary] Caught booking flow error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  public handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onRetry) {
      this.props.onRetry();
    }
  };

  public handlePayAtCounter = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onPayAtCounter) {
      this.props.onPayAtCounter();
    }
  };

  public handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  public handleCopyDiagnostics = () => {
    const { error, errorInfo } = this.state;
    const diagnosticText = `Booking Portal Diagnostic
Business: ${this.props.tenant?.name || 'N/A'} (ID: ${this.props.tenant?.id || 'N/A'})
URL: ${typeof window !== 'undefined' ? window.location.href : 'N/A'}
Error: ${error?.name}: ${error?.message}
Stack:
${error?.stack || 'N/A'}
Component Stack:
${errorInfo?.componentStack || 'N/A'}`;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(diagnosticText)
        .then(() => {
          this.setState({ copied: true });
          setTimeout(() => this.setState({ copied: false }), 2500);
        })
        .catch(() => {});
    }
  };

  public render() {
    if (this.state.hasError) {
      const { tenant, selectedLocationId, primaryColor = DEFAULT_BRAND_COLOR } = this.props;
      const { error, showDetails, copied } = this.state;
      const isDark =
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
      const brandTheme = buildBrandTheme(primaryColor, isDark);

      const locations: AnyFixMe[] = Array.isArray(tenant?.locations) ? tenant.locations : [];
      const location = locations.find(l => l.id === selectedLocationId) || locations[0];

      const tenantName = tenant?.name || 'Customer Support';
      const supportPhone = tenant?.supportPhone || tenant?.phone || (location?.phone as string) || '';
      const whatsappPhone = tenant?.whatsappPhone || tenant?.supportPhone || tenant?.phone || '';
      const supportEmail = tenant?.supportEmail || tenant?.email || '';
      const hasDirectContact = Boolean(supportPhone || whatsappPhone || supportEmail);

      const cleanPhone = supportPhone.replace(/[^\d+]/g, '');
      const cleanWaPhone = whatsappPhone.replace(/[^\d]/g, '');
      const waText = encodeURIComponent(`Hi ${tenantName}, I am trying to book online and ran into an issue. Could you please help me confirm my booking?`);
      const emailSubject = encodeURIComponent(`Booking Assistance Request - ${tenantName}`);
      const emailBody = encodeURIComponent(`Hello ${tenantName} Team,\n\nI was attempting to book online at your portal but encountered an unexpected error.\n\nPlease reach out or assist me in completing my booking.\n\nThank you!`);

      return (
        <div className="w-full flex-1 flex flex-col justify-center py-6 px-2">
          <div className="bg-card border border-border rounded-xl p-6 sm:p-8 shadow-sm space-y-6 text-center max-w-lg mx-auto w-full">
            
            {/* Visual Icon Header */}
            <div className="flex flex-col items-center">
              <div 
                className="w-16 h-16 rounded-xl flex items-center justify-center mb-3"
                style={{ backgroundColor: brandTheme.brandSoft, color: brandTheme.brandInk }}
              >
                <LifeBuoy className="w-8 h-8 motion-safe:animate-pulse" aria-hidden="true" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-warning bg-warning-soft px-3 py-1 rounded-full border border-warning/25 mb-2">
                {tr('Booking Concierge')}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
                {tr('We hit a temporary bump')}
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-2 leading-relaxed">
                {tr('Your details are safe. You can try this step again, pay at the counter when you arrive, or contact {tenantName} to finish your booking.', { tenantName })}
              </p>
            </div>

            {/* Quick Action Buttons */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="w-full min-h-12 py-3 px-4 rounded-xl font-bold shadow-xs hover:opacity-90 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: brandTheme.brandSolid, color: brandTheme.brandFg }}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>{tr('Retry This Step')}</span>
              </button>

              {this.props.onPayAtCounter && (
                <button
                  type="button"
                  onClick={this.handlePayAtCounter}
                  className="w-full min-h-11 py-3 px-4 rounded-xl font-semibold text-xs sm:text-sm text-on-surface bg-surface-container hover:bg-surface-container-high transition-colors flex items-center justify-center gap-2 border border-border cursor-pointer"
                >
                  <Store className="w-4 h-4 text-success" aria-hidden="true" />
                  <span>{tr('Confirm & Pay at Counter Instead')}</span>
                </button>
              )}

              {this.props.onReset && (
                <button
                  type="button"
                  onClick={this.handleReset}
                  className="w-full min-h-11 py-2.5 px-4 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tr('Choose Services Again')}</span>
                </button>
              )}
            </div>

            {/* Tenant Customer Care Contacts */}
            {hasDirectContact && (
              <div className="pt-4 border-t border-border text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3 text-center">
                  {tr('Direct Support with {tenantName}', { tenantName })}
                </p>

                <div className="grid grid-cols-1 gap-2">
                  {supportPhone && (
                    <a
                      href={`tel:${cleanPhone}`}
                      className="flex min-h-12 items-center gap-3 p-3 rounded-xl bg-surface-container-low hover:bg-surface-container transition-colors border border-border"
                    >
                      <div className="w-9 h-9 rounded-lg bg-success-soft text-success flex items-center justify-center shrink-0">
                        <Phone className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-on-surface truncate">{tr('Call Front Desk')}</p>
                        <p className="text-xs text-on-surface-variant font-mono truncate">{supportPhone}</p>
                      </div>
                    </a>
                  )}

                  {whatsappPhone && (
                    <a
                      href={`https://wa.me/${cleanWaPhone}?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-12 items-center gap-3 p-3 rounded-xl bg-success-soft/60 hover:bg-success-soft transition-colors border border-success/25"
                    >
                      <div className="w-9 h-9 rounded-lg bg-success-soft text-success flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-on-surface truncate">{tr('Chat on WhatsApp')}</p>
                        <p className="text-[11px] text-on-surface-variant">{tr('Instant customer support')}</p>
                      </div>
                    </a>
                  )}

                  {supportEmail && (
                    <a
                      href={`mailto:${supportEmail}?subject=${emailSubject}&body=${emailBody}`}
                      className="flex min-h-12 items-center gap-3 p-3 rounded-xl bg-surface-container-low hover:bg-surface-container transition-colors border border-border"
                    >
                      <div className="w-9 h-9 rounded-lg bg-info-soft text-info flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-on-surface truncate">{tr('Email Customer Care')}</p>
                        <p className="text-xs text-on-surface-variant truncate">{supportEmail}</p>
                      </div>
                    </a>
                  )}
                </div>

                {location && (location.address || location.city) && (
                  <div className="mt-3 p-2.5 rounded-xl bg-surface-container-low text-xs text-on-surface-variant text-center border border-border">
                    <strong>{location.name}:</strong> {location.address ? `${location.address}, ` : ''}{location.city || ''}
                  </div>
                )}
              </div>
            )}

            {/* Diagnostic Information (Collapsible) */}
            <div className="pt-2 text-left">
              <button
                type="button"
                aria-expanded={showDetails}
                onClick={() => this.setState({ showDetails: !showDetails })}
                className="w-full min-h-11 flex items-center justify-between text-xs font-semibold text-on-surface-variant hover:text-on-surface py-1 px-1 transition-colors cursor-pointer"
              >
                <span>{tr('Diagnostic details (for staff)')}</span>
                {showDetails ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
              </button>

              {showDetails && (
                <div className="mt-2 p-3 bg-surface-container-low rounded-xl text-xs font-mono text-on-surface space-y-2 border border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-danger truncate">
                      {error?.name || 'Error'}: {error?.message || 'Unknown issue'}
                    </span>
                    <button
                      type="button"
                      onClick={this.handleCopyDiagnostics}
                      className="min-h-11 px-3 bg-card rounded-lg border border-border text-xs font-sans font-semibold text-on-surface flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{copied ? tr('Copied') : tr('Copy')}</span>
                    </button>
                  </div>
                  {error?.stack && (
                    <pre className="max-h-28 overflow-y-auto text-[11px] text-on-surface-variant whitespace-pre-wrap leading-tight">
                      {error.stack}
                    </pre>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

