import { test, expect } from '@playwright/test';
import {
  PORTAL_BASE_HEADER,
  portalBaseFromHeaders,
  withPortalBaseHeader,
} from '../../src/lib/portal-routes';

test.describe('portal base header', () => {
  test('strips a client-supplied value', () => {
    const h = withPortalBaseHeader(new Headers({ [PORTAL_BASE_HEADER]: '/t/evil', host: 'x' }));
    expect(h.get(PORTAL_BASE_HEADER)).toBeNull();
    expect(h.get('host')).toBe('x');
  });
  test('sets the middleware value', () => {
    expect(withPortalBaseHeader(new Headers(), '/t/acme').get(PORTAL_BASE_HEADER)).toBe('/t/acme');
  });
  test('reads only well-formed bases', () => {
    expect(portalBaseFromHeaders({ [PORTAL_BASE_HEADER]: '/t/acme' })).toBe('/t/acme');
    expect(portalBaseFromHeaders({ [PORTAL_BASE_HEADER]: ['/t/acme-2'] })).toBe('/t/acme-2');
    expect(portalBaseFromHeaders({})).toBe('');
    for (const bad of ['//evil.com', '/t/a/b', 'https://x', '/t/', '/t/a b'])
      expect(portalBaseFromHeaders({ [PORTAL_BASE_HEADER]: bad })).toBe('');
  });
});
