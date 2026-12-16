import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsTimeZone,
} from 'class-validator';
import { SmartRulesDto } from './smart-rules.dto';

/**
 * Body of POST /location. The global pipe rejects unknown keys, so a client
 * can never set columns such as tenantId through this route.
 */
export class CreateLocationDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalFloors?: number;

  @IsOptional()
  @IsTimeZone()
  timezone?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50000)
  checkinRadiusMeters?: number | null;

  // Free-form JSON columns: shape is owned by the schedule and branch editors.
  @IsOptional()
  businessHours?: any;

  @IsOptional()
  @IsArray()
  exceptionDates?: string[];

  @IsOptional()
  communicationConfig?: any;

  @IsOptional()
  @ValidateNested()
  @Type(() => SmartRulesDto)
  smartRules?: SmartRulesDto;
}

export class UpdateLocationDto extends PartialType(CreateLocationDto) {}
