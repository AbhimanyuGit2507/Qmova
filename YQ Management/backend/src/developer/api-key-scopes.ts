/** What an API key may be used for. New scopes are added here and nowhere else. */
export const API_KEY_SCOPES = [
  'visits:read',
  'visits:write',
  'appointments:read',
  'catalog:read',
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

/** Given to a key created without choosing: changing data is always a choice. */
export const DEFAULT_SCOPES: ApiKeyScope[] = API_KEY_SCOPES.filter((s) =>
  s.endsWith(':read'),
);
