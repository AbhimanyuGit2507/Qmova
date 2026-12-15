import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PersonalSettingsBodyDto } from './auth.dto';

const errorsFor = async (body: Record<string, unknown>) =>
  (
    await validate(plainToInstance(PersonalSettingsBodyDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  ).map((e) => e.property);

describe('PersonalSettingsBodyDto.signupPlan', () => {
  it.each(['basic', 'growth', 'plus', 'enterprise'])(
    'accepts %s',
    async (plan) => {
      expect(
        await errorsFor({ onboardingCompleted: true, signupPlan: plan }),
      ).toEqual([]);
    },
  );

  it.each(['trial', 'pro', 'GROWTH', '', 'growth; drop'])(
    'rejects %p',
    async (plan) => {
      expect(await errorsFor({ signupPlan: plan })).toEqual(['signupPlan']);
    },
  );

  it('stays optional', async () => {
    expect(await errorsFor({ onboardingCompleted: true })).toEqual([]);
  });
});
