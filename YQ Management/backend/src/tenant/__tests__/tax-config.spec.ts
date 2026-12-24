import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateTenantDto } from '../dto/update-tenant.dto';

const VAT = {
  country: 'ZA',
  taxRegime: 'VAT',
  businessLegalName: 'Sunrise Clinic (Pty) Ltd',
  taxNumber: '4123456789',
  defaultTaxRatePercent: 15,
  taxInclusive: true,
};
const problems = async (body: object) =>
  (
    await validate(plainToInstance(UpdateTenantDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  ).map((e) => e.property);

describe('changing the business settings', () => {
  it('accepts what the tax page sends', async () => {
    expect(await problems({ taxConfig: VAT, invoicePrefix: 'SC' })).toEqual([]);
  });

  it.each([
    [{ taxConfig: { ...VAT, defaultTaxRatePercent: -5 } }, 'taxConfig'],
    [{ taxConfig: { ...VAT, defaultTaxRatePercent: 150 } }, 'taxConfig'],
    [{ taxConfig: { ...VAT, country: 'XX' } }, 'taxConfig'],
    [{ invoicePrefix: '' }, 'invoicePrefix'],
    [{ invoicePrefix: 'A/B' }, 'invoicePrefix'],
  ])('refuses %j', async (body, field) => {
    expect(await problems(body)).toEqual([field]);
  });

  it('never takes the connection or the invoice count from a browser', async () => {
    const own = {
      whatsappInstanceId: 'tenant_other',
      whatsappConnected: true,
      whatsappPhone: '27825550000',
      metaCloudPhoneNumberId: '1',
      invoiceCounter: 0,
    };
    expect(await problems(own)).toEqual(Object.keys(own));
  });
});
