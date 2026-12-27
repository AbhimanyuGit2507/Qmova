import type { CookieOptions, Response } from 'express';

function cookieOptions(): CookieOptions {
  const live = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: live,
    // Our pages and our API share one site, so other sites never need it.
    sameSite: 'lax',
    path: '/',
    domain:
      process.env.COOKIE_DOMAIN ||
      (live ? process.env.FRONTEND_DOMAIN || '.qmova.yqbuddy.com' : undefined),
  };
}

/**
 * Signs the browser in. The session only ever travels in this cookie, never in
 * a web address, where it would end up in history, logs and shared links.
 */
export function setSessionCookie(res: Response, accessToken: string) {
  res.cookie('token', accessToken, {
    ...cookieOptions(),
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie('token', cookieOptions());
}
