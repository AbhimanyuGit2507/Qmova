import { StepTrigger, StepType } from '@prisma/client';
import { PartialType, PickType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInstance,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Every column of a stage in a template. */
export class AddBlueprintStepDto {
  @IsInt()
  stepOrder!: number;

  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string | null;

  @IsOptional()
  @IsEnum(StepType)
  type?: StepType;

  @IsOptional()
  @IsEnum(StepTrigger)
  trigger?: StepTrigger;

  @IsOptional()
  @IsBoolean()
  isOptional?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresQrScan?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresStaffAction?: boolean;

  @IsOptional()
  @IsInt()
  deferredByDays?: number | null;

  @IsOptional()
  @IsInt()
  deferredByHours?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  entitlementUnit?: string | null;

  @IsOptional()
  @IsInt()
  entitlementFixed?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  entitlementFormula?: string | null;

  @IsOptional()
  @IsBoolean()
  allowPartialRedemption?: boolean;

  @IsOptional()
  @IsBoolean()
  preventDoubleRedemption?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  customerInstruction?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  staffInstruction?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  locationDescription?: string | null;

  @IsOptional()
  @IsBoolean()
  notifyCustomerOnActivation?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  outcomeOptions?: string[];

  @IsOptional()
  @IsInt()
  stepPrice?: number | null;

  @IsOptional()
  @IsBoolean()
  isPriceVariable?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  category?: string | null;

  @IsOptional()
  @IsObject()
  customerView?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isSystem?: boolean;

  @IsOptional()
  @IsInt()
  bufferDuration?: number | null;

  @IsOptional()
  @IsInt()
  concurrentSlots?: number | null;

  @IsOptional()
  @IsInt()
  expectedDuration?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedStaffRoles?: string[];

  /** Free-form JSON columns: an object or a list. */
  @IsOptional()
  @IsInstance(Object)
  notificationRules?: object;

  @IsOptional()
  @IsInstance(Object)
  orderItems?: object;

  @IsOptional()
  @IsBoolean()
  orderMultiSelect?: boolean;

  @IsOptional()
  @IsBoolean()
  orderShowPrices?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  orderCatalogId?: string | null;
}

export class UpdateBlueprintStepDto extends PartialType(AddBlueprintStepDto) {}

export class CreateBlueprintDto {
  @IsString()
  @MaxLength(200)
  key!: string;

  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  businessTypes?: string[];

  /** Left out or null: for every business. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tenantId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => AddBlueprintStepDto)
  steps?: AddBlueprintStepDto[];
}

export class UpdateBlueprintDto extends PartialType(
  PickType(CreateBlueprintDto, [
    'name',
    'description',
    'businessTypes',
  ] as const),
) {}

export class PushBlueprintDto {
  @IsString()
  @MaxLength(100)
  tenantId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string;
}
