import {
  IsArray,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateTenantDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsString()
  @MaxLength(100)
  subdomain!: string;

  @IsOptional()
  @IsObject()
  branding?: Record<string, unknown>;
}

/** The layouts, either inside `staffViewLayout` or as the body itself. */
export class StaffViewDto {
  @IsOptional()
  @IsObject()
  staffViewLayout?: {
    version?: number;
    templates?: unknown[];
    assignments?: Record<string, string>;
  };

  @IsOptional()
  @IsNumber()
  version?: number;

  @IsOptional()
  @IsArray()
  templates?: unknown[];

  /** Team member to layout. */
  @IsOptional()
  @IsObject()
  assignments?: Record<string, string>;
}

export class AssignStaffViewDto {
  @IsString()
  @MaxLength(100)
  staffId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  userId?: string;

  /** Null: back to the standard layout. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  templateId?: string | null;
}

export class CustomDomainDto {
  /** The service says what is wrong with a name that cannot be used. */
  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  domain?: string;
}
