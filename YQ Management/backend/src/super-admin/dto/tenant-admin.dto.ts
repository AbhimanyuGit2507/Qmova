import { OperatingMode, WhatsappProvider } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInstance,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsNumberLike } from '../../common/number-like';

/** Every column of a business that Qmova staff can set by hand. */
export class AdminUpdateTenantDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subdomain?: string;

  @IsOptional()
  @IsString()
  @MaxLength(253)
  customPortalDomain?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  customPortalDomainStatus?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customPortalDomainToken?: string | null;

  @IsOptional()
  @IsDateString()
  customPortalDomainVerifiedAt?: string | null;

  @IsOptional()
  @IsDateString()
  customPortalDomainLastCheckedAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  customPortalDomainError?: string | null;

  @IsOptional()
  @IsObject()
  customPortalDomainMeta?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  branding?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  whatsappInstanceId?: string | null;

  @IsOptional()
  @IsBoolean()
  whatsappConnected?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  whatsappPhone?: string | null;

  @IsOptional()
  @IsBoolean()
  chatbotEnabled?: boolean;

  @IsOptional()
  @IsObject()
  chatbotConfig?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  customerExperience?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  appointmentApprovalMode?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  operatingCountries?: string[];

  @IsOptional()
  @IsBoolean()
  autonomousEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  enableSmartReviews?: boolean;

  @IsOptional()
  @IsInt()
  reviewWaitThresholdMins?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ownerId?: string | null;

  @IsOptional()
  @IsBoolean()
  selfServeModeEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  selfServeOtpEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  showSupportInfo?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  supportEmail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  supportPhone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  businessType?: string;

  @IsOptional()
  @IsBoolean()
  strictPrivacyMode?: boolean;

  @IsOptional()
  @IsObject()
  aiConfig?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  setupComplete?: boolean;

  @IsOptional()
  @IsEnum(OperatingMode)
  operatingMode?: OperatingMode;

  @IsOptional()
  @IsInt()
  invoiceCounter?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  invoicePrefix?: string;

  @IsOptional()
  @IsBoolean()
  smsConnected?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  smsProvider?: string | null;

  @IsOptional()
  @IsObject()
  taxConfig?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  metaCloudAccountId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  metaCloudPhoneNumberId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  metaCloudToken?: string | null;

  @IsOptional()
  @IsEnum(WhatsappProvider)
  whatsappProvider?: WhatsappProvider;

  /** An object; older businesses have a list of widgets. */
  @IsOptional()
  @IsInstance(Object)
  staffViewLayout?: object;

  @IsOptional()
  @IsObject()
  communicationConfig?: Record<string, unknown>;
}

export class AssignPlanDto {
  @IsString()
  @MaxLength(100)
  planId!: string;

  @IsOptional()
  @IsNumberLike()
  durationMonths?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  billingInterval?: string;

  @IsOptional()
  @IsBoolean()
  isFree?: boolean;

  @IsOptional()
  @IsBoolean()
  isComplimentary?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  reason?: string;
}

export class ExtendSubscriptionDto {
  @IsOptional()
  @IsNumberLike()
  months?: number;

  @IsOptional()
  @IsNumberLike()
  days?: number;
}

/** For each limit, null takes the exception away again. */
export class CustomLimitsDto {
  @IsOptional()
  @IsNumber()
  maxVisits?: number | null;

  @IsOptional()
  @IsNumber()
  maxServices?: number | null;

  @IsOptional()
  @IsNumber()
  maxQueues?: number | null;

  @IsOptional()
  @IsNumber()
  maxLocations?: number | null;

  @IsOptional()
  @IsNumber()
  maxStaff?: number | null;

  /** Feature name to value; null takes the exception away again. */
  @IsOptional()
  @IsObject()
  customFeatures?: Record<string, boolean | string | number>;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  note?: string;
}

export class ApplyBlueprintDto {
  @IsString()
  @MaxLength(100)
  blueprintId!: string;

  @IsString()
  @MaxLength(100)
  serviceId!: string;
}
