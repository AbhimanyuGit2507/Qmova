import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Languages } from 'lucide-react';
import { toast } from 'sonner';
import { asLanguage, LANGUAGES, savedLanguage, setLanguage, tr, useLanguage, type Language } from '@/lib/i18n';

let shellsOpen = 0;

/**
 * Applies the language of a customer page: `?lang=` in the link first, then the
 * choice remembered on this device. A kiosk is shared, so it remembers nothing.
 */
export function useCustomerLanguage(mode: 'personal' | 'kiosk' | 'off') {
  const language = useLanguage();
  const router = useRouter();
  const fromLink = asLanguage(router.query.lang);
  const ready = router.isReady;

  useEffect(() => {
    if (mode === 'off' || !ready) return;
    const wanted = fromLink ?? (mode === 'personal' ? savedLanguage() : null);
    if (wanted) void setLanguage(wanted, { remember: mode === 'personal' && Boolean(fromLink) });
  }, [mode, ready, fromLink]);

  useEffect(() => {
    if (mode === 'off') return;
    shellsOpen += 1;
    return () => {
      shellsOpen -= 1;
      // Staff screens are English only: leave no trace when moving there without a reload.
      setTimeout(() => {
        if (shellsOpen > 0) return;
        void setLanguage('en', { remember: false });
        document.documentElement.lang = 'en';
      }, 0);
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'off') document.documentElement.lang = language;
  }, [mode, language]);
}

export async function chooseLanguage(code: Language, remember: boolean) {
  if (!(await setLanguage(code, { remember }))) {
    toast.error(tr('That language could not be loaded. Check your connection and try again.'));
  }
}

export function LanguageSwitcher() {
  const language = useLanguage();
  return (
    <div className="relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-container-low px-2.5 text-xs font-semibold uppercase text-on-surface focus-within:ring-2 focus-within:ring-ring hover:bg-surface-container">
      <Languages className="size-4 text-on-surface-variant" aria-hidden="true" />
      <span aria-hidden="true">{language}</span>
      {/* The native list covers the button, so phones show their own large picker. */}
      <select
        aria-label={tr('Language')}
        value={language}
        onChange={(e) => void chooseLanguage(e.target.value as Language, true)}
        className="absolute inset-0 cursor-pointer text-base normal-case opacity-0"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </div>
  );
}
