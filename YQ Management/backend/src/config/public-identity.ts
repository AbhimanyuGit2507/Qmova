/**
 * Addresses Qmova shows to people. They come from the environment because the
 * mailboxes and domain belong to the operator; nothing is invented when unset.
 */
const clean = (value: string | undefined) => value?.trim() || undefined;

export const publicSiteUrl = () =>
  (clean(process.env.FRONTEND_URL) ?? 'https://qmova.yqbuddy.com').replace(
    /\/+$/,
    '',
  );

/** Our API as mail programs and browsers reach it. */
export const publicApiUrl = () =>
  (
    clean(process.env.BACKEND_PUBLIC_URL) ??
    clean(process.env.BACKEND_URL) ??
    'https://api.qmova.yqbuddy.com'
  ).replace(/\/+$/, '');

export const supportEmail = () => clean(process.env.SUPPORT_EMAIL);

/** For technical fields that need some address, such as a calendar organiser. */
export const systemEmail = () =>
  clean(process.env.SUPPORT_EMAIL) ??
  clean(process.env.SES_DEFAULT_FROM_EMAIL) ??
  `no-reply@${process.env.DOMAIN_BASE || 'qmova.yqbuddy.com'}`;
