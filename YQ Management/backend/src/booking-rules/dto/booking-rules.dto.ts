import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const FEE_TYPES = ['PERCENT', 'FIXED'] as const;
const CHARGE_KINDS = [
  'DEPOSIT',
  'CANCELLATION_FEE',
  'NO_SHOW_FEE',
  'REFUND',
  'ADJUSTMENT',
] as const;
const CHARGE_STATUSES = [
  'PENDING',
  'COLLECTED',
  'WAIVED',
  'REFUNDED',
  'FAILED',
] as const;
const FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY'] as const;

/** Body of PUT /cancellation-policies/default and /services/:serviceId. */
export class UpsertCancellationPolicyDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  freeCancelWindowHours?: number;

  @IsOptional()
  @IsEnum(FEE_TYPES)
  lateCancelFeeType?: (typeof FEE_TYPES)[number];

  /** Percent (0-100) or fixed minor units, depending on the type. */
  @IsOptional()
  @IsInt()
  @Min(0)
  lateCancelFeeValue?: number;

  @IsOptional()
  @IsEnum(FEE_TYPES)
  noShowFeeType?: (typeof FEE_TYPES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  noShowFeeValue?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  depositPercent?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateChargeDto {
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  @IsOptional()
  @IsUUID()
  visitId?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsEnum(CHARGE_KINDS)
  kind: (typeof CHARGE_KINDS)[number];

  /** Integer minor units (cents). */
  @IsInt()
  amount: number;

  @IsOptional()
  @Matches(/^[A-Za-z]{3}$/, { message: 'currency must be a 3-letter code' })
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsUUID()
  bookingPaymentId?: string;
}

export class CollectChargeDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  method?: string;

  @IsOptional()
  @IsUUID()
  bookingPaymentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Body for waive, refund: a reason is mandatory. */
export class ChargeReasonDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason: string;
}

export class ChargeNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListChargesQueryDto {
  @IsOptional()
  @IsEnum(CHARGE_STATUSES)
  status?: (typeof CHARGE_STATUSES)[number];

  @IsOptional()
  @IsEnum(CHARGE_KINDS)
  kind?: (typeof CHARGE_KINDS)[number];

  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  @IsOptional()
  @IsUUID()
  visitId?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class CreateWaitlistEntryDto {
  @IsUUID()
  serviceId: string;

  @IsUUID()
  locationId: string;

  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsUUID()
  staffId?: string;

  /** Earliest start the customer can do. */
  @IsOptional()
  @IsDateString()
  windowStart?: string;

  /** The slot must end by this time. */
  @IsOptional()
  @IsDateString()
  windowEnd?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class BookWaitlistEntryDto {
  @IsDateString()
  scheduledStart: string;

  @IsDateString()
  scheduledEnd: string;

  @IsOptional()
  @IsUUID()
  staffId?: string;

  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ListWaitlistQueryDto {
  @IsOptional()
  @IsEnum(['WAITING', 'OFFERED', 'BOOKED', 'CANCELLED', 'EXPIRED'])
  status?: 'WAITING' | 'OFFERED' | 'BOOKED' | 'CANCELLED' | 'EXPIRED';

  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;
}

export class ListOffersQueryDto {
  @IsOptional()
  @IsEnum(['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED'])
  status?: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED';

  @IsOptional()
  @IsUUID()
  entryId?: string;
}

export class RecurrenceDto {
  @IsEnum(FREQUENCIES)
  frequency: (typeof FREQUENCIES)[number];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  interval?: number;

  /** 0 = Sunday .. 6 = Saturday; weekly series only. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays?: number[];

  /** Total appointments including the first (max 60). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  occurrences?: number;

  /** Last allowed start (inclusive). Use this or occurrences. */
  @IsOptional()
  @IsDateString()
  until?: string;
}

export class CreateSeriesDto extends RecurrenceDto {
  @IsUUID()
  serviceId: string;

  @IsUUID()
  locationId: string;

  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsUUID()
  staffId?: string;

  /** Start of the first appointment. */
  @IsDateString()
  firstStart: string;

  /** Minutes per appointment; defaults to the service's expected duration. */
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  durationMins?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/** Same shape as creating, without writing anything. */
export class PreviewSeriesDto extends OmitType(CreateSeriesDto, [
  'customerId',
]) {
  /** Dates can be looked at before anyone is saved. */
  @IsOptional()
  @IsUUID()
  customerId?: string;
}

export class CancelSeriesRestDto {
  /** Cancel this appointment and every later one in the series. */
  @IsOptional()
  @IsUUID()
  fromAppointmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CancelOneDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
