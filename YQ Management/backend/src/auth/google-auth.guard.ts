import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import {
  GOOGLE_STATE_COOKIE,
  connectsWorkspace,
  createGoogleState,
  readGoogleState,
  scopesFor,
  toGoogleIntent,
  type GoogleIntent,
} from './google-oauth-state';

export type GoogleRequest = Request & { googleIntent?: GoogleIntent };

const isCallback = (req: Request) => req.path.endsWith('/callback');

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  // Google returns by a top-level navigation, which "lax" allows.
  sameSite: 'lax' as const,
  path: '/auth/google',
});

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<GoogleRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    if (isCallback(req)) {
      const cookies = req.cookies as Record<string, unknown> | undefined;
      const intent = readGoogleState(
        req.query.state,
        cookies?.[GOOGLE_STATE_COOKIE],
      );
      res.clearCookie(GOOGLE_STATE_COOKIE, cookieOptions());
      if (!intent) {
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
        res.redirect(`${frontendUrl}/login?error=GOOGLE_SESSION_EXPIRED`);
        return false;
      }
      req.googleIntent = intent;
    }
    return (await super.canActivate(context)) as boolean;
  }

  getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<GoogleRequest>();
    if (isCallback(req)) return {};
    const intent = toGoogleIntent(req.query.intent);
    const state = createGoogleState(intent);
    context
      .switchToHttp()
      .getResponse<Response>()
      .cookie(GOOGLE_STATE_COOKIE, state, {
        ...cookieOptions(),
        maxAge: 10 * 60 * 1000,
      });
    return {
      state,
      scope: scopesFor(intent),
      ...(connectsWorkspace(intent)
        ? { accessType: 'offline', prompt: 'consent select_account' }
        : { prompt: 'select_account' }),
    };
  }
}
