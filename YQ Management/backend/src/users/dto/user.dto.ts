import { Role } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const ROLES = Object.values(Role);

/** What an invite and a change of access have in common. */
class AccessDto {
  @IsIn(ROLES)
  role!: Role;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1_000)
  @IsString({ each: true })
  allowedLocationIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1_000)
  @IsString({ each: true })
  allowedServiceIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  allowedPages?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  /** Job title: picks the My Desk layout and, for clinical jobs, opens patient notes. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class CreateTeamMemberDto extends AccessDto {
  // A desk profile without an account has no email address.
  @ValidateIf((_, value) => Boolean(value))
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsBoolean()
  makeBookable?: boolean;

  @IsOptional()
  @IsBoolean()
  isKioskOnly?: boolean;

  @IsOptional()
  @IsString()
  templateId?: string;
}

export class UpdateAccessDto extends AccessDto {
  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  description?: string;
}

export class ChangeRoleDto {
  @IsIn(ROLES)
  role!: Role;
}

export class SendInviteDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MaxLength(200)
  code!: string;

  @IsString()
  @MaxLength(40)
  role!: string;
}

export class UpdateMeDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  description?: string;

  @IsOptional()
  @IsString()
  password?: string;
}
