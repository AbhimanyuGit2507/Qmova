import { getCountries, getCountryCallingCode } from 'react-phone-number-input/input';
import { detectCountryByTimezone } from './zone-country';

export { countryForZone, detectCountryByTimezone, getInitialCountryIso } from './zone-country';

// Missing before Chrome 81 and Safari 14.1, where the country code is shown instead.
const regionNames =
  typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;

export const countryCodes = getCountries().map(country => {
  let name: string = country;
  try {
    name = regionNames?.of(country) || country;
  } catch {
    // Ignore invalid region codes
  }
  return {
    code: `+${getCountryCallingCode(country)}`,
    country,
    name
  };
});

export const getCountryByCode = (code: string) => {
  return countryCodes.find(c => c.code === code);
};

export const getCountryByAbbr = (abbr: string) => {
  return countryCodes.find(c => c.country === abbr);
};

let cachedCountryObj: { code: string; country: string; name: string } | null = null;
let inFlightDetectionPromise: Promise<{ code: string; country: string; name: string }> | null = null;

export const detectCountryCode = async (
  preferredCountry?: string | null,
): Promise<{ code: string; country: string; name: string }> => {
  if (preferredCountry && /^[A-Z]{2}$/i.test(preferredCountry.trim())) {
    const found = getCountryByAbbr(preferredCountry.trim().toUpperCase());
    if (found) return found;
  }
  if (cachedCountryObj) return cachedCountryObj;
  if (inFlightDetectionPromise) return inFlightDetectionPromise;

  inFlightDetectionPromise = (async () => {
    // 1. Check user choice or session storage
    if (typeof window !== 'undefined') {
      try {
        const userChoice = localStorage.getItem('qmova_scanner_country');
        if (userChoice) {
          const found = getCountryByAbbr(userChoice);
          if (found) {
            cachedCountryObj = found;
            return found;
          }
        }
        const cached = sessionStorage.getItem('yq_detected_country');
        if (cached) {
          const found = getCountryByAbbr(cached);
          if (found) {
            cachedCountryObj = found;
            return found;
          }
        }
      } catch {
        // Storage restricted
      }
    }

    // 2. Use navigator timezone / language cleanly without third-party IP leakage
    const abbr = detectCountryByTimezone();
    const countryObj = getCountryByAbbr(abbr) || countryCodes[0];
    cachedCountryObj = countryObj;
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('yq_detected_country', countryObj.country);
      } catch {}
    }
    return countryObj;
  })();

  try {
    const result = await inFlightDetectionPromise;
    return result;
  } finally {
    inFlightDetectionPromise = null;
  }
};

