/** Jest stand-in for `jose` (ESM-only). The concurrency spec never uses SSO. */
export const createRemoteJWKSet = jest.fn();
export const jwtVerify = jest.fn();
