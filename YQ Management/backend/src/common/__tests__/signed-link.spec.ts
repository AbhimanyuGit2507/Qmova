import { readLink, signLink } from '../signed-link';

describe('signed links', () => {
  it('gives back what was signed', () => {
    const token = signLink('alerts', ['user-1', 'waitTooLong']);
    expect(token).toMatch(/^[\w-]+\.[\w-]+$/);
    expect(readLink('alerts', token)).toEqual(['user-1', 'waitTooLong']);
  });

  it('refuses links that were changed, made for something else or are nonsense', () => {
    const token = signLink('alerts', ['user-1', 'waitTooLong']);
    const [, mark] = token.split('.');
    const other = Buffer.from(JSON.stringify(['user-2', 'waitTooLong']));
    expect(readLink('news', token)).toBeNull();
    expect(
      readLink('alerts', `${other.toString('base64url')}.${mark}`),
    ).toBeNull();
    for (const bad of ['', '.', 'a.b', `${token}.x`, null, 5, {}])
      expect(readLink('alerts', bad)).toBeNull();
  });
});
