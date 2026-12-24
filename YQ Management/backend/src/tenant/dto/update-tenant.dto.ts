import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsBoolean,
  IsObject,
  IsInt,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { TaxConfigDto } from './tax-config.dto';

export class UpdateTenantDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  subdomain?: string;

  @IsOptional()
  @IsString()
  businessType?: string;

  @IsOptional()
  @IsString()
  operatingMode?: string;

  @IsOptional()
  branding?: any;

  @IsOptional()
  customerExperience?: any;

  @IsOptional()
  staffViewLayout?: any;

  @IsOptional()
  @IsBoolean()
  chatbotEnabled?: boolean;

  @IsOptional()
  chatbotConfig?: any;

  @IsOptional()
  @IsString()
  supportEmail?: string;

  @IsOptional()
  @IsString()
  supportPhone?: string;

  @IsOptional()
  @IsBoolean()
  showSupportInfo?: boolean;

  @IsOptional()
  @IsBoolean()
  selfServeModeEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  enableSmartReviews?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  reviewWaitThresholdMins?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  googleReviewUrl?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => TaxConfigDto)
  taxConfig?: TaxConfigDto;

  @IsOptional()
  @Matches(/^[A-Za-z0-9-]{1,10}$/, {
    message: 'Start invoice numbers with 1 to 10 letters or digits.',
  })
  invoicePrefix?: string;

  @IsOptional()
  @IsBoolean()
  setupComplete?: boolean;

  @IsOptional()
  @IsBoolean()
  strictPrivacyMode?: boolean;

  @IsOptional()
  operatingCountries?: string[];

  @IsOptional()
  @IsString()
  appointmentApprovalMode?: string;
}
