import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { encryptColumn } from '../../crypto/field-crypto';
import { PaymentProviderName } from '@prisma/client';

@Injectable()
export class BillingConfigService {
  private readonly logger = new Logger(BillingConfigService.name);

  constructor(private readonly prisma: PrismaService) {}

  getOzowSiteCode(): string {
    return process.env.OZOW_SITE_CODE || '';
  }

  getOzowPrivateKey(): string {
    return process.env.OZOW_PRIVATE_KEY || '';
  }

  getOzowApiKey(): string {
    return process.env.OZOW_API_KEY || '';
  }

  getOzowBaseUrl(): string {
    return process.env.OZOW_BASE_URL || 'https://pay.ozow.com';
  }

  getOzowSandbox(): boolean {
    const val = process.env.OZOW_SANDBOX;
    if (val !== undefined) {
      return val === 'true';
    }
    return true;
  }

  getOzowWebhookSecret(): string {
    return process.env.OZOW_WEBHOOK_SECRET || '';
  }

  getBackendUrl(): string {
    return process.env.BACKEND_URL || 'http://localhost:3000';
  }

  getFrontendUrl(): string {
    return process.env.FRONTEND_URL || 'http://localhost:3001';
  }

  getSesRegion(): string {
    return process.env.AWS_REGION || 'af-south-1';
  }

  getSesSenderEmail(): string {
    return (
      process.env.SES_DEFAULT_FROM_EMAIL ||
      'notifications@mail.qmova.yqbuddy.com'
    );
  }

  getJwtSecret(): string {
    return process.env.JWT_SECRET || '';
  }

  async getActivePaymentProviders(): Promise<PaymentProviderName[]> {
    const providers = await this.prisma.paymentProvider.findMany({
      where: { active: true },
    });
    return providers.map((p) => p.name);
  }

  async getDefaultPaymentProvider(): Promise<PaymentProviderName> {
    const provider = await this.prisma.paymentProvider.findFirst({
      where: { active: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!provider) {
      throw new BadRequestException('No active payment provider configured');
    }
    return provider.name;
  }

  async ensurePaymentProvidersExist(): Promise<void> {
    const existing = await this.prisma.paymentProvider.count();
    if (existing === 0) {
      await this.prisma.paymentProvider.create({
        data: {
          name: PaymentProviderName.OZOW,
          sandboxEnabled: this.getOzowSandbox(),
          siteCode: this.getOzowSiteCode(),
          privateKey: encryptColumn(
            'PaymentProvider',
            'privateKey',
            this.getOzowPrivateKey(),
          ),
          baseUrl: this.getOzowBaseUrl(),
          config: {
            sandbox: this.getOzowSandbox(),
            countryCode: 'ZA',
          },
        },
      });
      this.logger.log('Default Ozow payment provider seed created');
    }
  }
}
