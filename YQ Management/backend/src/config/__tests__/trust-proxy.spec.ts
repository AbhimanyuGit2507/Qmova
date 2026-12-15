/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call */
// express resolves 'trust proxy' with proxy-addr; it ships no types.
const { compile } = require('proxy-addr');
import { resolveTrustProxy } from '../trust-proxy';

describe('resolveTrustProxy', () => {
  const trust = compile(
    (resolveTrustProxy({}) as string).split(',').map((s) => s.trim()),
  );

  it('trusts docker / loopback hops', () => {
    expect(trust('172.18.0.5', 0)).toBe(true);
    expect(trust('127.0.0.1', 0)).toBe(true);
    expect(trust('10.0.0.4', 0)).toBe(true);
  });

  it('ignores public hops', () => {
    expect(trust('8.8.8.8', 0)).toBe(false);
  });

  it('parses a numeric TRUST_PROXY', () => {
    expect(resolveTrustProxy({ TRUST_PROXY: '1' })).toBe(1);
  });

  it('passes other TRUST_PROXY values through', () => {
    expect(resolveTrustProxy({ TRUST_PROXY: 'loopback' })).toBe('loopback');
  });
});
