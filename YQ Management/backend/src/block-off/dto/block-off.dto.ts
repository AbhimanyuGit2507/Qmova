import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class RepeatBlockOffDto {
  @IsIn(['DAY', 'WEEKDAY', 'WEEK'])
  every: 'DAY' | 'WEEKDAY' | 'WEEK';

  /** The last day it can happen on, by the calendar of the branch. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  until: string;
}

/** A time when nobody can book at a branch, or join one of its lines. */
export class CreateBlockOffDto {
  @IsOptional()
  @IsUUID()
  locationId?: string;

  /** Only this line, for example its lunch break. */
  @IsOptional()
  @IsUUID()
  queueId?: string;

  @IsISO8601()
  startTime: string;

  @IsISO8601()
  endTime: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => RepeatBlockOffDto)
  repeat?: RepeatBlockOffDto;
}
