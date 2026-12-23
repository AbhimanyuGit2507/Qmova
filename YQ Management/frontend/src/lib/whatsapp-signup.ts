/** The numbers Facebook's sign-up window reports back while it is open. */
export type SignupEvent =
  | { type: 'finished'; wabaId: string; phoneNumberId: string }
  | { type: 'cancelled' }
  | { type: 'error' };

/** Any page can post a message to this window, so only Facebook's own counts. */
export function readSignupEvent(origin: string, data: unknown): SignupEvent | null {
  let host: string;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:') return null;
    host = url.hostname;
  } catch {
    return null;
  }
  if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return null;

  let message: { type?: string; event?: string; data?: Record<string, unknown> };
  try {
    message = typeof data === 'string' ? JSON.parse(data) : (data as typeof message);
  } catch {
    return null;
  }
  if (message?.type !== 'WA_EMBEDDED_SIGNUP') return null;
  if (message.event === 'CANCEL') return { type: 'cancelled' };
  if (message.event === 'ERROR') return { type: 'error' };
  const wabaId = message.data?.waba_id;
  const phoneNumberId = message.data?.phone_number_id;
  if (!wabaId || !phoneNumberId) return null;
  return { type: 'finished', wabaId: String(wabaId), phoneNumberId: String(phoneNumberId) };
}

interface FacebookSdk {
  init(options: Record<string, unknown>): void;
  login(
    done: (response: { authResponse?: { code?: string } | null }) => void,
    options: Record<string, unknown>,
  ): void;
}

declare global {
  interface Window {
    FB?: FacebookSdk;
  }
}

let loading: Promise<FacebookSdk> | null = null;

/** Loads Facebook's script. Called ahead of the click so the popup is not blocked. */
export function loadFacebook(appId: string, version: string): Promise<FacebookSdk> {
  loading ??= new Promise<FacebookSdk>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://connect.facebook.net/en_US/sdk.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (!window.FB) return reject(new Error('Facebook did not load.'));
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      resolve(window.FB);
    };
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Facebook did not load.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export interface SignupResult {
  code: string;
  wabaId: string;
  phoneNumberId: string;
}

/** Opens the sign-up window. Resolves null when the person closes it. */
export function openSignup(sdk: FacebookSdk, configId: string): Promise<SignupResult | null> {
  return new Promise((resolve, reject) => {
    let ids: { wabaId: string; phoneNumberId: string } | null = null;
    let code: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (act: () => void) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      act();
    };
    // The numbers and the code arrive separately, in either order.
    const settle = () => {
      if (ids && code) finish(() => resolve({ code: code!, ...ids! }));
    };
    const onMessage = (event: MessageEvent) => {
      const signup = readSignupEvent(event.origin, event.data);
      if (!signup) return;
      if (signup.type === 'cancelled') return finish(() => resolve(null));
      if (signup.type === 'error')
        return finish(() => reject(new Error('Facebook could not finish the set-up. Please try again.')));
      ids = signup;
      settle();
    };

    window.addEventListener('message', onMessage);
    sdk.login(
      (response) => {
        code = response.authResponse?.code || null;
        if (!code) return finish(() => resolve(null));
        settle();
        if (!ids)
          timer = setTimeout(
            () => finish(() => reject(new Error('Facebook did not send your number. Please try again.'))),
            10000,
          );
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: { setup: {} },
      },
    );
  });
}
