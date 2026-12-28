import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateSlaPolicyDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsInt()
  @Min(1)
  @Max(1440)
  warningThresholdMins: number;

  @IsInt()
  @Min(1)
  @Max(1440)
  breachThresholdMins: number;

  /** Also for services without limits of their own. */
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  /** Tell the team again every so many minutes; null: once. */
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsInt()
  @Min(5)
  @Max(240)
  repeatMins?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  escalationPhones?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(500)
  serviceIds?: string[];
}

export class UpdateSlaPolicyDto extends PartialType(CreateSlaPolicyDto) {}
