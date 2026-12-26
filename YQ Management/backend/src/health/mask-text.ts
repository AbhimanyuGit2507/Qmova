/**
 * Hides customer details and secrets in free text before it leaves the server.
 * Patterns cannot recognise a person's name, so callers must also avoid sending
 * fields that hold customer data in the first place.
 */
const RULES: [pattern: RegExp, replacement: string][] = [
  // A visit's access token is a UUID and opens the customer's page, so ids are
  // cut short. The start is enough to match log lines with each other.
  [
    /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    '$1…',
  ],
  [/:\/\/[^\s/@]+@/g, '://[login]@'],
  [/\?[\w.[\]-]+=[^\s"']*/g, '?[query]'],
  [/\b(Bearer|Basic)\s+[^\s"',]+/gi, '$1 [secret]'],
  [/\beyJ[\w-]+(?:\.[\w-]+)+/g, '[secret]'],
  [
    /\b(\w*(?:password|passwd|secret|token|api[-_]?key|cookie))(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi,
    '$1$2[secret]',
  ],
  [
    /\b(otp|pin|passcode|verification code)\b\D{0,12}\d{4,8}\b/gi,
    '$1 [secret]',
  ],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  // Keys and tokens: long runs of letters that also hold a digit.
  [/\b(?=[\w-]*\d)[\w-]{24,}/g, '[secret]'],
  [/(?:\b[0-9a-f]{1,4}:){4,}[0-9a-f:]*/gi, '[ip]'],
  // Phone numbers and IPv4 addresses, but not dates or shortened ids.
  [/(?<![\w.-])(?!\d{4}-\d\d-\d\d)\+?\d[\d ().-]{6,}\d(?![\w…])/g, '[number]'],
];

export function maskText(text: string): string {
  return RULES.reduce((out, [pattern, by]) => out.replace(pattern, by), text);
}
