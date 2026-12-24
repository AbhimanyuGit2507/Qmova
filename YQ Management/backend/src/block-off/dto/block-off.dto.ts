import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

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
}
