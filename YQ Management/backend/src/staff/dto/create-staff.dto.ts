import type { Week } from '@yq/shared';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateStaffDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  color?: string;

  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000)
  capacity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;

  /** Opening blocks per day, like a branch. Null follows the branch. */
  @IsOptional()
  @IsObject()
  weeklySchedule?: Partial<Week> | null;

  @IsOptional()
  @IsArray()
  exceptionDates?: {
    date: string;
    reason?: string;
    allDay?: boolean;
    startTime?: string;
    endTime?: string;
  }[];

  /** IDs of services this person can do. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1_000)
  @IsString({ each: true })
  serviceIds?: string[];
}

export class StaffServicesDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1_000)
  @IsString({ each: true })
  serviceIds?: string[];
}

export class StaffStatusDto {
  @IsString()
  availabilityStatus!: string;

  @IsOptional()
  @IsString()
  stationLabel?: string | null;
}
