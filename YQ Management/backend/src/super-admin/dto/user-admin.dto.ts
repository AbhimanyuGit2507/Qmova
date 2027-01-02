import { Role } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsNumberLike } from '../../common/number-like';

export class AdminCreateUserDto {
  @IsString()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  /** Empty means owner. */
  @IsOptional()
  @IsIn([...Object.values(Role), ''])
  role!: string;

  @IsString()
  @MaxLength(100)
  tenantId!: string;

  @IsOptional()
  @IsBoolean()
  isDemo?: boolean;

  @IsOptional()
  @IsNumberLike()
  demoDays?: number;
}

/** Every column of an account that Qmova staff can set by hand. */
export class AdminUpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  googleId?: string | null;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  isDemo?: boolean;

  @IsOptional()
  @IsNumberLike()
  demoDays?: number;

  @IsOptional()
  @IsDateString()
  demoExpiresAt?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedLocationIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedPages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedServiceIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsObject()
  personalSettings?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  tenantId?: string;
}

export class ToggleDemoDto {
  @IsBoolean()
  isDemo!: boolean;

  @IsOptional()
  @IsNumberLike()
  demoDays?: number;
}

export class AdminResetPasswordDto {
  @IsString()
  @MaxLength(200)
  password!: string;
}
