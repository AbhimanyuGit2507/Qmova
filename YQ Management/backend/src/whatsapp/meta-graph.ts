/**
 * The one place that knows which Graph API version we call. Meta retires a
 * version roughly two years after release (v21.0 stops on 21 Jan 2027), so
 * META_GRAPH_VERSION lets operations move without a code change.
 */
export const DEFAULT_META_GRAPH_VERSION = 'v26.0';

export function metaGraphVersion(): string {
  const configured = (process.env.META_GRAPH_VERSION || '').trim();
  return /^v\d+\.\d+$/.test(configured)
    ? configured
    : DEFAULT_META_GRAPH_VERSION;
}

export function metaGraphUrl(path: string): string {
  return `https://graph.facebook.com/${metaGraphVersion()}/${path.replace(/^\/+/, '')}`;
}

export interface MetaApiError {
  code?: number;
  error_subcode?: number;
  message?: string;
  error_user_msg?: string;
  error_data?: { details?: string };
}

export interface MetaResponse<T> {
  ok: boolean;
  status: number;
  data: T & { error?: MetaApiError };
}

/** Graph call with a timeout. Throws only when Meta could not be reached. */
export async function metaRequest<T = Record<string, unknown>>(
  pathOrUrl: string,
  token: string | null,
  init: { method?: 'GET' | 'POST'; json?: unknown; form?: FormData } = {},
): Promise<MetaResponse<T>> {
  const url = pathOrUrl.startsWith('https://')
    ? pathOrUrl
    : metaGraphUrl(pathOrUrl);
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.json !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(url, {
    method: init.method || 'GET',
    headers,
    body: init.form ?? (init.json ? JSON.stringify(init.json) : undefined),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await res.json().catch(() => ({}))) as MetaResponse<T>['data'];
  return { ok: res.ok && !data?.error, status: res.status, data };
}

export const META_ERROR_WINDOW_CLOSED = 131047;

const REASONS: Record<number, string> = {
  0: 'WhatsApp did not accept the saved access token. Reconnect your WhatsApp account.',
  4: 'Too many messages were sent at once. Please try again shortly.',
  10: 'Your WhatsApp account has not given permission to send messages. Reconnect it.',
  190: 'Your WhatsApp connection has expired. Reconnect your WhatsApp account.',
  368: 'WhatsApp has temporarily restricted this account for breaking its rules.',
  80007: 'Your WhatsApp account reached its sending limit. Try again later.',
  130403: 'This customer has blocked your WhatsApp number.',
  130429: 'Too many messages were sent at once. Please try again shortly.',
  130472: 'WhatsApp chose not to deliver this message to this customer.',
  130497: 'Your WhatsApp account may not message customers in this country.',
  131005:
    'Your WhatsApp account has not given permission to send messages. Reconnect it.',
  131008: 'Some details needed for this message were missing.',
  131009: 'Some details in this message were not accepted.',
  131016: 'WhatsApp is temporarily unavailable.',
  131021: 'You cannot message your own WhatsApp number.',
  131026:
    'This number could not receive the message. It may not be on WhatsApp.',
  131030:
    'Your WhatsApp account is still in test mode and can only message approved test numbers.',
  131031:
    'WhatsApp has locked this business account. Check WhatsApp Manager for details.',
  131037: 'WhatsApp has not approved your business display name yet.',
  131042:
    'There is a payment problem on your WhatsApp account. Check the payment method in WhatsApp Manager.',
  131045:
    'Your WhatsApp number is not fully registered. Reconnect your WhatsApp account.',
  131047:
    'More than 24 hours have passed since this customer last messaged you, so only an approved message can be sent.',
  131048:
    'WhatsApp paused sending because customers reported or blocked recent messages.',
  131049: 'WhatsApp held this message back to limit how many a customer gets.',
  131050: 'This customer asked WhatsApp not to receive promotional messages.',
  131051: 'WhatsApp does not support this type of message.',
  131052: 'The attached file could not be read.',
  131053: 'The attached file could not be sent. Try a smaller file.',
  131056: 'Too many messages went to this customer at once. Try again shortly.',
  131057: 'Your WhatsApp account is being updated. Try again in a few minutes.',
  132000: 'The approved message did not match the details we sent.',
  132001: 'This message has not been approved by WhatsApp yet.',
  132005: 'The approved message became too long with these details.',
  132007: 'WhatsApp rejected the wording of this message.',
  132012: 'The approved message did not match the details we sent.',
  132015: 'WhatsApp paused this message because of customer feedback.',
  132016: 'WhatsApp disabled this message because of customer feedback.',
  133005: 'The two-step verification PIN for this WhatsApp number is wrong.',
  133006: 'This WhatsApp number must be verified before it can send messages.',
  133008: 'Too many wrong PIN attempts. Try again later.',
  133010: 'This WhatsApp number is not registered yet. Reconnect it.',
  133015: 'This number was recently removed from WhatsApp. Try again later.',
  133016:
    'Too many connection attempts for this number. Try again in 72 hours.',
};

export function explainMetaError(error?: MetaApiError | null): string {
  const code = Number(error?.code);
  return (
    REASONS[code] ||
    'WhatsApp could not deliver this message. Please try again later.'
  );
}
