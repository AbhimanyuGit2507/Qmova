// Apart from country-codes.ts, which brings the phone rules of every country along.

const ZONE_COUNTRY: Record<string, string> = {
  'America/New_York': 'US',
  'America/Los_Angeles': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Europe/London': 'GB',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Rome': 'IT',
  'Europe/Madrid': 'ES',
  'Europe/Amsterdam': 'NL',
  'Europe/Zurich': 'CH',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Helsinki': 'FI',
  'Europe/Lisbon': 'PT',
  'Europe/Athens': 'GR',
  'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ',
  'Europe/Budapest': 'HU',
  'Europe/Bucharest': 'RO',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Tel_Aviv': 'IL',
  'Asia/Istanbul': 'TR',
  'Asia/Shanghai': 'CN',
  'Asia/Hong_Kong': 'HK',
  'Asia/Taipei': 'TW',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Asia/Bangkok': 'TH',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Jakarta': 'ID',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Manila': 'PH',
  'Asia/Singapore': 'SG',
  'Africa/Cairo': 'EG',
  'Africa/Lagos': 'NG',
  'Africa/Nairobi': 'KE',
  'Africa/Johannesburg': 'ZA',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'America/Buenos_Aires': 'AR',
  'America/Santiago': 'CL',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Montreal': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU',
  'Pacific/Auckland': 'NZ',
  'Europe/Dublin': 'IE',
  'Europe/Vienna': 'AT',
  'Europe/Brussels': 'BE',
  'Europe/Kyiv': 'UA',
  'Europe/Kiev': 'UA',
  'Asia/Karachi': 'PK',
  'Asia/Dhaka': 'BD',
  'Asia/Colombo': 'LK',
  'Asia/Kathmandu': 'NP',
  'Asia/Qatar': 'QA',
  'Asia/Bahrain': 'BH',
  'Asia/Kuwait': 'KW',
  'Asia/Muscat': 'OM',
  'Africa/Harare': 'ZW',
  'Africa/Gaborone': 'BW',
  'Africa/Windhoek': 'NA',
  'Africa/Accra': 'GH',
  'Africa/Casablanca': 'MA',
  'America/Detroit': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
};

/** The country a timezone belongs to; undefined when it does not say. */
export const countryForZone = (timezone?: string | null): string | undefined => {
  if (!timezone) return undefined;
  if (ZONE_COUNTRY[timezone]) return ZONE_COUNTRY[timezone];
  // Pattern match by continent/region prefix
  if (timezone.startsWith('Australia/')) return 'AU';
  if (timezone.startsWith('Pacific/Auckland') || timezone.startsWith('Pacific/Chatham')) return 'NZ';
  if (timezone.startsWith('America/Argentina/')) return 'AR';
  return undefined;
};

export const detectCountryByTimezone = (): string => {
  try {
    return countryForZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? 'US';
  } catch {
    return 'US';
  }
};

export const getInitialCountryIso = (preferredCountry?: string | null): string => {
  if (preferredCountry && /^[A-Z]{2}$/i.test(preferredCountry.trim())) {
    return preferredCountry.trim().toUpperCase();
  }
  if (typeof window !== 'undefined') {
    try {
      const userChoice = localStorage.getItem('qmova_scanner_country');
      if (userChoice) return userChoice;
      const cached = sessionStorage.getItem('yq_detected_country');
      if (cached) return cached;
    } catch {
      // Storage restricted
    }
  }
  return detectCountryByTimezone();
};
