import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { fetchApi } from '../lib/api';

const PLATFORM_BASES = [
  process.env.NEXT_PUBLIC_DOMAIN_BASE || '',
  'qmova.yqbuddy.com',
  'qmova.com',
  'qmova.app',
]
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

function detectCustomDomainHost(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.body?.dataset?.portalWhiteLabel === 'true') return true;
  const host = window.location.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost')) {
    return false;
  }
  return !PLATFORM_BASES.some((base) => host === base || host.endsWith(`.${base}`));
}

/** Pages whose form fills the screen: the banner must not sit on top of it. */
const FORM_PAGES = ['/login', '/register', '/auth/forgot-password'];

export default function CookieConsent() {
  const onFormPage = FORM_PAGES.includes(useRouter().pathname);
  const [showBanner, setShowBanner] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [hasStickyFooter, setHasStickyFooter] = useState(false);
  const [isWhiteLabelOrCustom, setIsWhiteLabelOrCustom] = useState(false);
  const [isMarketing, setIsMarketing] = useState(false);

  const [preferences, setPreferences] = useState({
    necessary: true,
    analytics: false,
    functional: false,
    marketing: false,
  });

  useEffect(() => {
    const syncBodyFlags = () => {
      setHasStickyFooter(document.body?.dataset?.portalStickyFooter === 'true');
      setIsMarketing(document.body?.dataset?.siteSurface === 'marketing');
      setIsWhiteLabelOrCustom(detectCustomDomainHost());
    };

    const timer = setTimeout(() => {
      try {
        const consent = localStorage.getItem('qmova_cookie_consent');
        if (!consent) {
          setShowBanner(true);
        } else {
          setPreferences(JSON.parse(consent));
        }
      } catch {
        setShowBanner(true);
      }
      syncBodyFlags();
    }, 0);

    const observer = new MutationObserver(syncBodyFlags);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-portal-sticky-footer', 'data-portal-white-label', 'data-site-surface'],
    });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const handleAcceptAll = () => {
    const prefs = { necessary: true, analytics: true, functional: true, marketing: true };
    saveConsent(prefs);
  };

  const handleRejectNonEssential = () => {
    const prefs = { necessary: true, analytics: false, functional: false, marketing: false };
    saveConsent(prefs);
  };

  const handleSavePreferences = () => {
    saveConsent(preferences);
  };

  const saveConsent = async (prefs: AnyFixMe) => {
    try {
      localStorage.setItem('qmova_cookie_consent', JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
    setPreferences(prefs);
    setShowBanner(false);
    setShowModal(false);

    let anonymousId = '';
    try {
      anonymousId = localStorage.getItem('qmova_anonymous_id') || '';
      if (!anonymousId) {
        anonymousId = crypto.randomUUID();
        localStorage.setItem('qmova_anonymous_id', anonymousId);
      }
    } catch {
      return;
    }

    try {
      await fetchApi('/policies/cookie-preferences', {
        method: 'POST',
        body: JSON.stringify({
          anonymousId,
          preferences: prefs,
        }),
      });
    } catch {
      // non-fatal
    }
  };

  // The banner is fixed to the bottom: give the page the same room below so the
  // last actions can be scrolled clear of it.
  const bannerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const banner = bannerRef.current;
    if (!banner || (isMarketing && onFormPage)) return;
    const reserve = () => {
      document.body.style.paddingBottom = `${banner.offsetHeight}px`;
    };
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      document.body.style.paddingBottom = '';
    };
  }, [showBanner, showModal, hasStickyFooter, isMarketing, onFormPage]);

  if (!showBanner && !showModal) return null;

  return (
    <>
      {/* Banner — floating night-glass card on marketing site; full bar on app */}
      {showBanner && !showModal && (
        <div
          ref={bannerRef}
          data-testid="cookie-consent-banner"
          role="region"
          aria-label="Cookie consent"
          className={
            isMarketing
              ? `${
                  onFormPage
                    ? 'm-3 lg:m-0 lg:fixed lg:left-5 lg:bottom-5 z-[90]'
                    : 'fixed left-3 right-3 sm:left-auto sm:right-5 bottom-3 sm:bottom-5 z-[90]'
                } sm:max-w-[390px] rounded-2xl border border-white/15 bg-[rgba(10,30,43,0.92)] backdrop-blur-xl shadow-[0_24px_54px_-16px_rgba(3,12,18,0.65)] p-4 text-white`
              : hasStickyFooter
                ? 'fixed left-3 right-3 sm:left-auto sm:right-4 bottom-[calc(var(--portal-sticky-footer-h,5.5rem)+0.75rem)] sm:bottom-4 z-30 sm:max-w-md rounded-xl border border-border bg-card/98 backdrop-blur-md shadow-lg p-3.5 sm:p-4 text-on-surface'
                : 'fixed left-0 right-0 bottom-0 z-[90] border-t border-border bg-card/98 backdrop-blur-md shadow-xl p-4 md:p-5 text-on-surface'
          }
        >
          <div className={isMarketing || hasStickyFooter ? 'flex flex-col gap-3' : 'max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4'}>
            <div className="flex-1 min-w-0">
              <p className={isMarketing ? 'text-[13px] font-semibold text-white mb-0.5' : 'text-sm font-semibold text-on-surface mb-1'}>
                {isMarketing ? 'Cookies & privacy' : 'We respect your privacy'}
              </p>
              <p className={isMarketing ? 'text-[13px] leading-relaxed text-[#C3D5E0]' : 'text-xs leading-relaxed text-on-surface-variant max-w-3xl'}>
                {isMarketing ? 'Essential cookies keep sessions secure. Optional cookies help improve Qmova. ' : 'We use essential cookies to keep your session secure and optional cookies to improve your experience. '}
                {isWhiteLabelOrCustom ? (
                  <button
                    type="button"
                    onClick={() => setShowModal(true)}
                    className="font-semibold underline underline-offset-2 text-current hover:opacity-80 cursor-pointer"
                  >
                    View cookie details
                  </button>
                ) : (
                  <Link
                    href="/cookies"
                    className={
                      isMarketing
                        ? 'font-semibold underline underline-offset-2 text-[#FFE2A0] decoration-[#F5A623] hover:text-white'
                        : 'font-semibold underline underline-offset-2 text-primary hover:opacity-80'
                    }
                  >
                    Cookie Policy
                  </Link>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className={
                  isMarketing
                    ? 'h-11 px-3 rounded-full border border-white/20 bg-white/5 text-[13px] font-semibold text-white/90 hover:bg-white/12 transition-colors cursor-pointer'
                    : 'min-h-11 sm:min-h-9 px-3 py-2 rounded-lg border border-border bg-surface-container-low text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer'
                }
              >
                Preferences
              </button>
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className={
                  isMarketing
                    ? 'h-11 px-3 rounded-full border border-white/20 bg-white/5 text-[13px] font-semibold text-white/90 hover:bg-white/12 transition-colors cursor-pointer'
                    : 'min-h-11 sm:min-h-9 px-3 py-2 rounded-lg border border-border bg-surface-container-low text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer'
                }
              >
                Essential only
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className={
                  isMarketing
                    ? 'h-11 px-4 rounded-full bg-[#F5A623] text-[#06141D] text-[13px] font-bold hover:bg-[#FFC046] transition-colors cursor-pointer ml-auto sm:ml-0'
                    : 'min-h-11 sm:min-h-9 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer'
                }
              >
                Accept all
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preferences Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-modal-title"
          className="fixed inset-0 bg-zinc-950/55 dark:bg-black/80 backdrop-blur-xs z-[110] flex items-center justify-center p-4"
        >
          <div className="bg-card border border-border rounded-xl w-full max-w-xl max-h-[90dvh] overflow-hidden flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h2 id="cookie-modal-title" className="text-base font-semibold text-on-surface">
                Cookie Preferences
              </h2>
              <button
                type="button"
                aria-label="Close cookie preferences"
                onClick={() => setShowModal(false)}
                className="inline-flex size-9 items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-3">
              <p className="text-xs text-on-surface-variant">
                Manage how cookies are used on your device. Strictly necessary cookies keep booking sessions and security active.
              </p>

              <div className="space-y-2.5">
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-border">
                  <input type="checkbox" checked disabled aria-label="Strictly Necessary Cookies" className="mt-0.5 size-4 accent-primary" />
                  <div>
                    <h4 className="text-sm font-semibold text-on-surface">Strictly Necessary</h4>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Required for core booking state, security, and remembering your privacy preferences.
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.analytics}
                    onChange={(e) => setPreferences({ ...preferences, analytics: e.target.checked })}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <div>
                    <h4 className="text-sm font-semibold text-on-surface">Analytics</h4>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Helps measure wait-time accuracy and portal performance anonymously.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.functional}
                    onChange={(e) => setPreferences({ ...preferences, functional: e.target.checked })}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <div>
                    <h4 className="text-sm font-semibold text-on-surface">Functional</h4>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Remembers preferred branch, theme, and saved booking details.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.marketing}
                    onChange={(e) => setPreferences({ ...preferences, marketing: e.target.checked })}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <div>
                    <h4 className="text-sm font-semibold text-on-surface">Marketing</h4>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Used only on platform marketing pages, never on customer check-in portals.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-border flex items-center justify-end gap-2 bg-surface-container-low/60">
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className="min-h-10 px-4 py-2 rounded-lg border border-border bg-card text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={handleSavePreferences}
                className="min-h-10 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
