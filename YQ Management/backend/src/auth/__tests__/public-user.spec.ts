import { toPublicUser } from '../auth.controller';

describe('toPublicUser', () => {
  it('drops the password hash and OTP columns', () => {
    const out = toPublicUser({
      id: 'u1',
      email: 'a@example.test',
      password: '$2b$10$hash',
      otpCode: '123456',
      otpExpiresAt: new Date(),
    });
    expect(out).toEqual({ id: 'u1', email: 'a@example.test' });
  });

  it('passes null through', () => {
    expect(toPublicUser(null)).toBeNull();
  });
});
