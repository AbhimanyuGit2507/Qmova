import { PolicyType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class AcceptPolicyDto {
  @IsEnum(PolicyType)
  type!: PolicyType;

  @IsString()
  @MaxLength(50)
  version!: string;
}

/** These go into the database row as they are: no other column may pass. */
class CookieChoicesDto {
  @IsOptional()
  @IsBoolean()
  necessary?: boolean;

  @IsOptional()
  @IsBoolean()
  analytics?: boolean;

  @IsOptional()
  @IsBoolean()
  functional?: boolean;

  @IsOptional()
  @IsBoolean()
  marketing?: boolean;
}

export class CookiePreferencesDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  anonymousId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CookieChoicesDto)
  preferences?: CookieChoicesDto;
}
