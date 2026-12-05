/**
 * Jest stand-in for `web-push`. v4 ships as ES modules only, which Jest's
 * CommonJS runtime cannot load; unit tests never send real pushes.
 */
export const generateVAPIDKeys = jest.fn(() => ({
  publicKey: 'test-public-key',
  privateKey: 'test-private-key',
}));
export const setVapidDetails = jest.fn();
export const sendNotification = jest.fn(async () => ({ statusCode: 201 }));
export default { generateVAPIDKeys, setVapidDetails, sendNotification };
