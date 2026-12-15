import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSlaPolicyDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsInt()
  @Min(1)
  warningThresholdMins: number;

  @IsInt()
  @Min(1)
  breachThresholdMins: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  escalationPhones?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(500)
  serviceIds?: string[];
}

export class UpdateSlaPolicyDto extends PartialType(CreateSlaPolicyDto) {}
