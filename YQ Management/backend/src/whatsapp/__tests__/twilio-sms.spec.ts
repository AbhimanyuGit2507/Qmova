import { createHmac } from 'crypto';
import { SmsService } from '../sms/sms.service';
import { TwilioSmsProvider } from '../sms/twilio-sms.provider';

describe('SMS through Twilio', () => {
  const env = process.env;
  const provider = new TwilioSmsProvider();
  beforeEach(() => {
    process.env = {
      ...env,
      SMS_PROVIDER: 'twilio',
      TWILIO_ACCOUNT_SID: 'AC1',
      TWILIO_AUTH_TOKEN: 'secret',
      TWILIO_FROM: '+15550001111',
      TWILIO_MESSAGING_SERVICE_SID: '',
      SMS_STATUS_CALLBACK_URL: 'https://api.example.com/whatsapp/sms-status',
    };
  });
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('stays off unless it is both chosen and configured', () => {
    const sms = new SmsService({} as never, provider);
    expect(sms.isEnabled()).toBe(true);
    delete process.env.SMS_PROVIDER;
    expect(sms.isEnabled()).toBe(false);
    process.env.SMS_PROVIDER = 'twilio';
    delete process.env.TWILIO_AUTH_TOKEN;
    expect(sms.isEnabled()).toBe(false);
  });

  it('posts the message and returns the supplier id', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ sid: 'SM1' }),
    } as Response);
    const res = await provider.send({ to: '27821234567', body: 'Your turn' });
    expect(res).toEqual({ success: true, providerMessageId: 'SM1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/Accounts/AC1/Messages.json');
    const form = new URLSearchParams(init?.body as string);
    expect(form.get('To')).toBe('+27821234567');
    expect(form.get('From')).toBe('+15550001111');
  });

  it('explains a refusal in plain words', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ code: 21211 }),
    } as Response);
    expect(await provider.send({ to: '1', body: 'x' })).toMatchObject({
      success: false,
      error: 'This phone number is not valid.',
    });
  });

  it('accepts only correctly signed delivery reports', () => {
    const url = process.env.SMS_STATUS_CALLBACK_URL!;
    const params = { MessageStatus: 'undelivered', MessageSid: 'SM1' };
    const signature = createHmac('sha1', 'secret')
      .update(`${url}MessageSidSM1MessageStatusundelivered`)
      .digest('base64');
    expect(provider.verifyCallback(url, params, signature)).toBe(true);
    expect(
      provider.verifyCallback(url, { ...params, MessageSid: 'SM2' }, signature),
    ).toBe(false);
    expect(provider.verifyCallback(url, params, undefined)).toBe(false);
    expect(provider.parseCallback(params)?.status).toBe('FAILED');
  });
});
