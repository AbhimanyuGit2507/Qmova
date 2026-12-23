import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  Matches,
  MinLength,
  IsBoolean,
  IsIn,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { SIGNUP_PLAN_TIERS } from '@yq/shared';

export class LoginDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class VerifyOtpDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  otp: string;
}

export class RegisterDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @Matches(/[A-Z]/, {
    message: 'Password must contain at least one uppercase letter',
  })
  @Matches(/[0-9]/, { message: 'Password must contain at least one number' })
  password: string;
}

export class CreateWorkspaceDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/i, {
    message:
      'Invalid subdomain format. Use only lowercase letters, numbers, and hyphens.',
  })
  subdomain: string;

  @IsOptional()
  branding?: any;
}

export class JoinWorkspaceDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}

export class UpdatePersonalSettingsDto {
  @IsOptional()
  @IsString()
  theme?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsBoolean()
  notificationsEnabled?: boolean;
}

/*
 * Request bodies for the auth endpoints. Each one only accepts the listed
 * fields, as plain strings/booleans, so a JSON object can never reach a
 * database filter (e.g. email: { "contains": "@" }).
 */
const NEW_PASSWORD_MIN = 8;

export class LoginBodyDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;
}

export class RegisterBodyDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(NEW_PASSWORD_MIN, {
    message: `Password must be at least ${NEW_PASSWORD_MIN} characters long`,
  })
  @MaxLength(200)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  /** Team invite code: the new account joins that team instead of getting its own business. */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  inviteCode?: string;
}

export class EmailOtpDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(/^[0-9]{4,8}$/, { message: 'Invalid code' })
  otp: string;
}

export class ResendOtpDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsIn(['signup', 'login', 'reset'])
  purpose: 'signup' | 'login' | 'reset';
}

export class EmailOnlyDto {
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto extends EmailOtpDto {
  @IsString()
  @MinLength(NEW_PASSWORD_MIN, {
    message: `Password must be at least ${NEW_PASSWORD_MIN} characters long`,
  })
  @MaxLength(200)
  password: string;
}

export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentPassword?: string;

  @IsString()
  @MinLength(NEW_PASSWORD_MIN, {
    message: `Password must be at least ${NEW_PASSWORD_MIN} characters long`,
  })
  @MaxLength(200)
  newPassword: string;
}

export class SwitchTenantDto {
  @IsUUID()
  tenantId: string;
}

export class InviteCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  inviteCode: string;
}

export class PersonalSettingsBodyDto {
  @IsOptional() @IsString() @MaxLength(32) theme?: string;
  @IsOptional() @IsString() @MaxLength(16) language?: string;
  @IsOptional() @IsBoolean() notificationsEnabled?: boolean;
  @IsOptional() @IsString() @MaxLength(120) fullName?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
  @IsOptional() @IsString() @MaxLength(120) companyName?: string;
  @IsOptional() @IsString() @MaxLength(63) subdomain?: string;
  @IsOptional() @IsString() @MaxLength(64) timezone?: string;
  @IsOptional() @IsString() @MaxLength(300) address?: string;
  @IsOptional() @IsBoolean() weeklyReport?: boolean;
  @IsOptional() @IsBoolean() onboardingCompleted?: boolean;
  /** Tier picked on /pricing before sign-up (`?plan=`); billing offers it first. */
  @IsOptional() @IsIn(SIGNUP_PLAN_TIERS) signupPlan?: string;
}
