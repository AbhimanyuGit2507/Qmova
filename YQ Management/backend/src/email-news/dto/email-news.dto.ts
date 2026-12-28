import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { IMPORT_MAX } from '../contacts.service';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const given = (_: object, v: unknown) => v !== undefined && v !== null;

export class JoinNewsDto {
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsIn(['BOOKING', 'KIOSK', 'STATUS_PAGE'])
  source?: 'BOOKING' | 'KIOSK' | 'STATUS_PAGE';
}

export class StopReasonDto {
  @IsString()
  @MaxLength(500)
  reason: string;
}

export class NewsSettingsDto {
  @IsOptional()
  @IsBoolean()
  collect?: boolean;

  @ValidateIf(given)
  @IsString()
  @MaxLength(300)
  optInText?: string | null;

  @IsOptional()
  @IsBoolean()
  confirmFirst?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  maxPerWeek?: number;
}

const HOW = 'Say in a few words how they agreed.';
const SURE = 'Please confirm that these people agreed to get your news.';

export class AddContactDto {
  @IsString()
  @MaxLength(254)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @Transform(trim)
  @IsString({ message: HOW })
  @MinLength(3, { message: HOW })
  @MaxLength(500)
  how: string;

  @Equals(true, { message: SURE })
  agreed: true;
}

export class ImportContactsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'There are no addresses in the list.' })
  @ArrayMaxSize(IMPORT_MAX, {
    message: `Add at most ${IMPORT_MAX} people at a time.`,
  })
  @IsObject({ each: true })
  rows: { email: string; name?: string }[];

  @Transform(trim)
  @IsString({ message: HOW })
  @MinLength(3, { message: HOW })
  @MaxLength(500)
  how: string;

  @Equals(true, { message: SURE })
  agreed: true;
}

export class CreateCampaignDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  template?: string;
}

export class SaveCampaignDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  subject?: string;

  @ValidateIf(given)
  @IsString()
  @MaxLength(300)
  preheader?: string | null;

  /** Checked part by part in blocks.ts. */
  @IsOptional()
  @IsArray()
  blocks?: unknown[];

  /** Checked in audience.ts. */
  @IsOptional()
  @IsObject()
  audience?: Record<string, unknown>;
}

export class AudienceDto {
  @IsObject()
  audience: Record<string, unknown>;
}

export class LaunchDto {
  @IsOptional()
  @IsDateString()
  at?: string;
}

export class PlatformEmailDto {
  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  pausedReason?: string;

  @IsOptional()
  @IsBoolean()
  reviewTrials?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(90)
  quotaShare?: number;
}

export class BusinessNewsDto {
  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reason?: string;

  @ValidateIf(given)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  monthlyLimit?: number | null;
}

export class ReasonDto {
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Write a short reason, the business will read it.' })
  @MaxLength(300)
  reason: string;
}

export class UnblockDto {
  @IsString()
  @MaxLength(254)
  email: string;
}
