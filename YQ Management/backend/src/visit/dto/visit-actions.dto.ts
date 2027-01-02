import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

// Bodies of what staff do with a visit. A field the service asks for in its
// own words is optional here, so that message still reaches the person.

/** Body of POST /visits/:id/resend-notification. */
export class ResendNotificationDto {
  @IsOptional()
  @IsIn(['ALL', 'EMAIL', 'WHATSAPP', 'PUSH'])
  channel?: 'ALL' | 'EMAIL' | 'WHATSAPP' | 'PUSH';
}

/** Body of POST /visits/:id/complete. */
export class CompleteVisitDto {
  @IsOptional()
  @IsBoolean()
  allowUnpaid?: boolean;

  @IsOptional()
  @IsBoolean()
  forceComplete?: boolean;

  @IsOptional()
  @IsBoolean()
  sendToPay?: boolean;
}

/** Body of POST /visits/:id/cancel. */
export class CancelVisitDto {
  /** The name of the person at the desk, or a role. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cancelledBy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  cancelReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reasonCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  refundApplicable?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  customMessage?: string;
}

/** Body of POST /visits/:id/no-show. */
export class NoShowDto {
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  reason?: string;
}

/** Body of POST /visits/validate. */
export class ValidateTicketDto {
  /** Whatever a QR code held: a ticket number, an id or a whole link. */
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  tokenId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  locationId?: string;

  @IsOptional()
  @IsBoolean()
  allowEarlyCheckIn?: boolean;
}

/** Body of POST /visits/:id/transfer. */
export class TransferVisitDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nextQueueId!: string;
}

/** Body of PATCH /visits/:id/notes. Empty text clears the note. */
export class VisitNotesDto {
  @IsOptional()
  @IsString()
  @MaxLength(100_000)
  notes!: string;
}

/** Body of PATCH /visits/:id/tags. */
export class VisitTagsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  tags!: string[];
}

/** Body of POST /visits/:id/attachments. */
export class AddAttachmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  kind?: string;

  /** The service keeps the first 200 characters. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  caption?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  visitStepId?: string;
}
