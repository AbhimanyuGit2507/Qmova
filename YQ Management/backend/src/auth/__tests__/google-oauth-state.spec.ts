import {
  createGoogleState,
  readGoogleState,
  scopesFor,
  toGoogleIntent,
} from '../google-oauth-state';

describe('Google sign-in state', () => {
  it('accepts only the state issued to this browser', () => {
    const state = createGoogleState('signup');
    expect(readGoogleState(state, state)).toBe('signup');
    expect(readGoogleState(state, createGoogleState('signup'))).toBeNull();
    expect(readGoogleState(state, undefined)).toBeNull();
    expect(readGoogleState('login', undefined)).toBeNull();
  });

  it('treats an unknown intent as a normal login, so SSO rules still apply', () => {
    expect(toGoogleIntent('anything')).toBe('login');
    expect(toGoogleIntent(['link_tenant'])).toBe('login');
  });

  it('asks for calendar access only when connecting a workspace', () => {
    expect(scopesFor('login')).toEqual(['email', 'profile']);
    expect(scopesFor('link_tenant').join()).toContain('calendar');
  });
});
