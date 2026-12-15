/**
 * Tenant columns that hold credentials. Strip them from any tenant row a
 * logged-in user reads (every role, STAFF included). Settings screens read
 * status booleans instead (e.g. GET /whatsapp/meta/health `configured`).
 */
export function stripTenantSecrets<T extends object>(tenant: T) {
  const {
    metaCloudToken: _metaCloudToken,
    aiConfig: _aiConfig, // BYO Gemini / Groq keys
    customPortalDomainToken: _customPortalDomainToken,
    ...rest
  } = tenant as Record<string, unknown>;
  return rest as Omit<
    T,
    'metaCloudToken' | 'aiConfig' | 'customPortalDomainToken'
  >;
}
