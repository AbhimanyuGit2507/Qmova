import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
  IsArray,
  IsInstance,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class AdminCreatePlanDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  billingInterval?: string;

  /** In minor units (cents). */
  @IsOptional()
  @IsInt()
  price?: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsInt()
  trialDays?: number;

  /** Feature name to value, or a plain list of names. */
  @IsOptional()
  @IsInstance(Object)
  features?: object;

  @IsOptional()
  @IsObject()
  limits?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  status?: string;
}

/** The service leaves the type and the status of a saved plan alone. */
export class AdminUpdatePlanDto extends PartialType(
  OmitType(AdminCreatePlanDto, ['type', 'status'] as const),
) {}

/** normalizePriceBook checks each row and says what is wrong with it. */
export class PlanPricesDto {
  @IsOptional()
  @IsArray({ message: 'prices must be a list.' })
  prices!: unknown[];
}

/** A plan, or an enterprise inquiry. */
export class StatusDto {
  @IsString()
  @MaxLength(50)
  status!: string;
}

export class DuplicatePlanDto {
  @IsString()
  @MaxLength(200)
  name!: string;
}
