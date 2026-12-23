import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { SystemLogService } from '../system-log/system-log.service';
import { EmailService } from '../email/email.service';
import {
  buildEnquirerConfirmation,
  buildTeamAlert,
  type InquiryDetails,
} from './enterprise-inquiry.email';

const NOT_BLANK = /\S/;
// Name and business end up in email headers, where a line break could add one.
const ONE_LINE = /^[^\r\n]*$/;

export class CreateEnterpriseInquiryDto {
  @IsString()
  @MaxLength(120)
  @Matches(NOT_BLANK, { message: 'Please enter your name.' })
  @Matches(ONE_LINE, { message: 'Your name must be on one line.' })
  name: string;

  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MaxLength(160)
  @Matches(NOT_BLANK, { message: 'Please enter your business name.' })
  @Matches(ONE_LINE, { message: 'Your business name must be on one line.' })
  companyName: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(ONE_LINE, { message: 'Your phone number must be on one line.' })
  phone?: string;

  @IsString()
  @MaxLength(5000)
  @Matches(NOT_BLANK, { message: 'Please enter a message.' })
  message: string;

  /** Hidden from people on the public forms; only automated senders fill it in. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  website?: string;
}

@Injectable()
export class EnterpriseInquiryService {
  private readonly logger = new Logger(EnterpriseInquiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly systemLogService: SystemLogService,
    private readonly emailService: EmailService,
  ) {}

  async createInquiry(
    tenantId: string | undefined,
    dto: CreateEnterpriseInquiryDto,
  ): Promise<{ received: true }> {
    if (dto.website?.trim()) {
      this.logger.warn('Dropped an enquiry with the hidden field filled in');
      return { received: true };
    }

    const data = {
      name: dto.name.trim(),
      email: dto.email.trim().toLowerCase(),
      companyName: dto.companyName.trim(),
      phone: dto.phone?.trim() || undefined,
      message: dto.message.trim(),
    };

    let id: string;
    try {
      const inquiry = await this.prisma.enterpriseInquiry.create({
        data: { tenantId, ...data, status: 'PENDING' },
      });
      id = inquiry.id;
      await this.systemLogService.log('INFO', 'New enterprise inquiry', {
        inquiryId: id,
      });
    } catch (error) {
      await this.systemLogService.log(
        'ERROR',
        'Failed to create enterprise inquiry',
        { error: error instanceof Error ? error.message : String(error) },
      );
      throw new InternalServerErrorException('Failed to submit inquiry');
    }

    // The enquiry is saved, so a mail problem must not make the visitor send it again.
    await this.alertTeam({ id, ...data });
    await this.confirmToEnquirer(id, data.email);
    return { received: true };
  }

  private async alertTeam(inquiry: InquiryDetails): Promise<void> {
    const to = (process.env.SALES_ALERT_EMAIL || '')
      .split(',')
      .map((address) => address.trim())
      .filter(Boolean);
    if (to.length === 0) {
      return this.reportUnalerted(inquiry.id, 'SALES_ALERT_EMAIL is not set');
    }
    try {
      const result = await this.emailService.sendViaSes({
        to: to.length === 1 ? to[0] : to,
        replyTo: inquiry.email,
        ...buildTeamAlert(inquiry),
      });
      if (!result.success || result.mocked) {
        await this.reportUnalerted(
          inquiry.id,
          result.mocked
            ? 'no email provider is set up'
            : result.error || 'the email was refused',
        );
      }
    } catch (error) {
      await this.reportUnalerted(
        inquiry.id,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private async reportUnalerted(inquiryId: string, reason: string) {
    const message = `Nobody was emailed about enquiry ${inquiryId}: ${reason}. Read it in Super Admin.`;
    this.logger.error(message);
    try {
      await this.systemLogService.log('ERROR', message, { inquiryId });
    } catch {
      // Already in the application log above.
    }
  }

  private async confirmToEnquirer(id: string, email: string): Promise<void> {
    try {
      // Once a day per address, so the form cannot be used to flood an inbox.
      const today = await this.prisma.enterpriseInquiry.count({
        where: { email, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
      });
      if (today > 1) return;
      const result = await this.emailService.sendViaSes({
        to: email,
        ...buildEnquirerConfirmation(),
      });
      if (!result.success) {
        this.logger.warn(`Confirmation for enquiry ${id} was not sent`);
      }
    } catch {
      this.logger.warn(`Confirmation for enquiry ${id} was not sent`);
    }
  }

  async getAllInquiries() {
    return this.prisma.enterpriseInquiry.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        tenant: {
          select: { name: true, subdomain: true },
        },
      },
    });
  }

  async updateInquiryStatus(id: string, status: string) {
    return this.prisma.enterpriseInquiry.update({
      where: { id },
      data: { status },
    });
  }
}
