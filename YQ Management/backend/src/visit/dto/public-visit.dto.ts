import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type { ExtraChoice } from '../chosen-extras';
import { IsNumberLike } from '../../common/number-like';

// Bodies of the routes customers call from their phone or a kiosk. A field the
// handler or service asks for in its own words is optional here, so that
// message still reaches the customer.

/** Body of POST /public-visit/status-multiple and /stream-key. */
export class TicketTokensDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  tokens?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  token?: string;
}

/** Body of POST /token/request-otp. */
export class RequestBookingOtpDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serviceId!: string;

  @IsOptional()
  @IsBoolean()
  payAtCounter?: boolean;

  @IsOptional()
  @IsIn(['whatsapp', 'email'])
  preferredChannel?: 'whatsapp' | 'email';

  @IsOptional()
  @IsNumberLike()
  menuTotal?: number;

  @IsOptional()
  @IsNumberLike()
  accompanyingGuests?: number;
}

/** Body of POST /public-visit/request-recovery-otp. */
export class RequestRecoveryOtpDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  tenantId!: string;
}

/** Body of POST /public-visit/recover. */
export class RecoverTicketsDto extends RequestRecoveryOtpDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  otp!: string;
}

/** Body of POST /public-visit/lookup. */
export class LookupTicketsDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  contact?: string;
}

/** Body of POST /public-visit/:accessToken/cancel. */
export class CancelTicketDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  cancelReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

/** Body of POST /public-visit/:accessToken/rate. */
export class RateTicketDto {
  @IsNumberLike()
  rating!: number;

  /** The service keeps the first 2000 characters. */
  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  feedbackText?: string;

  @IsOptional()
  @IsObject()
  feedbackAnswers?: Record<string, unknown>;
}

/** Body of POST /public-visit/:accessToken/confirm. */
export class ConfirmArrivalDto {
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}

/** Body of POST /public-visit/:accessToken/running-late. */
export class RunningLateDto {
  @IsOptional()
  @IsNumberLike()
  minutes?: number;
}

/** Body of POST /public-visit/:accessToken/convert-to-booking. */
export class ConvertToBookingDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  scheduledFor?: string;
}

/** Body of POST /public-visit/:accessToken/reschedule. */
export class RescheduleTicketDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  scheduledTime!: string;
}

/** Body of POST /public-visit/telemetry. The service shortens long text. */
export class PortalEventDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tenantId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  locationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serviceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sessionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  eventType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  path?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deviceType?: string;

  @IsOptional()
  @IsBoolean()
  hasGeolocation?: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

/** Body of POST /public-visit/queue/:queueId/join (the kiosk). */
export class JoinQueueDto {
  /** Without a name the ticket is for a "Walk-in". */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serviceId?: string;

  @IsOptional()
  @IsNumberLike()
  accompanyingGuests?: number;

  @IsOptional()
  @IsObject()
  formResponses?: Record<string, unknown>;

  /** Sent by the kiosk but not used: the x-kiosk-key header proves it is one. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  source?: string;
}

/**
 * One service of a booking. The page also sends `orderSelections` and
 * `menuTotal`, which are left out: the server works out prices itself.
 */
export class BookingChoiceDto {
  @IsString()
  @MaxLength(100)
  serviceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  queueId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  providerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  scheduledFor?: string;

  /** The questions are the business's own, so the answers stay whole. */
  @IsOptional()
  @IsObject()
  formResponses?: Record<string, unknown>;

  @IsOptional()
  @IsNumberLike()
  accompanyingGuests?: number;

  /** Only which item and how many is read; see priceExtras. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  selectedItems?: ExtraChoice[];
}

/** Body of POST /public-visit/join-multiple (a booking or joining a line). */
export class JoinMultipleDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  customerName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  otp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  language?: string;

  @IsOptional()
  @IsBoolean()
  payAtCounter?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BookingChoiceDto)
  bookings!: BookingChoiceDto[];
}

/**
 * Body of POST /public-visit/confirm-counter-payment and
 * /abandon-pending-payment (also sent as a beacon when the page closes).
 */
export class PendingPaymentDto extends TicketTokensDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  visitIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(50)
  otp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  idempotencyKey?: string;
}
