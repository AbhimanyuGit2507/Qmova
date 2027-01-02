import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsNumberLike } from '../../common/number-like';

export class AdminTestEmailDto {
  @IsString()
  @MaxLength(254)
  to!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  subject?: string;

  @IsOptional()
  @IsIn(['standard', 'otp'])
  type?: 'standard' | 'otp';
}

export class AdminTestWhatsappDto {
  @IsString()
  @MaxLength(40)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  message?: string;

  @IsOptional()
  @IsIn(['standard', 'otp'])
  type?: 'standard' | 'otp';
}

export class SystemToggleDto {
  @IsString()
  @MaxLength(100)
  service!: string;

  @IsBoolean()
  enabled!: boolean;
}

export class TestPaymentDto {
  @IsOptional()
  @IsNumberLike()
  amount?: number;

  @IsOptional()
  @IsBoolean()
  isTestMode?: boolean;
}
