import { PartialType } from '@nestjs/mapped-types';
import { PaymentTiming } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/**
 * Body of POST /service. The global pipe rejects unknown keys, so a client
 * can never set columns such as tenantId through this route.
 */
export class CreateServiceDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  /** Groups services on larger sites. An empty string clears it. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @IsString()
  @MaxLength(80)
  department?: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(500)
  queueIds?: string[];

  /** Staff who can deliver this service (replaces the current list). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(500)
  staffIds?: string[];

  /** Rooms, chairs or equipment this service uses (replaces the list). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(500)
  resourceIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  expectedDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  bufferDuration?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  concurrentSlots?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maxOverdueMinutes?: number;

  @IsOptional()
  @IsBoolean()
  allowAppointments?: boolean;

  @IsOptional()
  @IsBoolean()
  allowProviderSelection?: boolean;

  @IsOptional()
  @IsBoolean()
  asksPartySize?: boolean;

  @IsOptional()
  @IsBoolean()
  requireManualCheckIn?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  appointmentGranularityMins?: number;

  @IsOptional()
  @IsString()
  dateSelectionType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxDaysInAdvance?: number;

  @IsOptional()
  @IsBoolean()
  useLocationHours?: boolean;

  // Free-form JSON columns: shape is owned by the offering editor.
  @IsOptional()
  businessHoursOverride?: any;

  @IsOptional()
  exceptionDatesOverride?: any;

  @IsOptional()
  formConfig?: any;

  @IsOptional()
  communicationConfig?: any;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  /** Minor units (cents). */
  @IsOptional()
  @IsInt()
  @Min(0)
  basePrice?: number | null;

  @IsOptional()
  @IsString()
  priceCurrency?: string;

  @IsOptional()
  @IsEnum(PaymentTiming)
  paymentTiming?: PaymentTiming;

  @IsOptional()
  @IsString()
  checkinPayMode?: string;

  @IsOptional()
  @IsBoolean()
  allowOfflinePayment?: boolean;

  @IsOptional()
  @IsBoolean()
  allowUnpaidCheckout?: boolean;

  @IsOptional()
  @IsBoolean()
  autoSendInvoice?: boolean;

  @IsOptional()
  @IsBoolean()
  enableCatalog?: boolean;

  @IsOptional()
  @IsString()
  slaMode?: string;

  @IsOptional()
  @IsString()
  slaPolicyId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  warningThresholdMins?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  breachThresholdMins?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  escalationPhones?: string[];

  /** Tell the team again every so many minutes; null: once. */
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsInt()
  @Min(5)
  @Max(240)
  repeatMins?: number | null;
}

export class UpdateServiceDto extends PartialType(CreateServiceDto) {}
