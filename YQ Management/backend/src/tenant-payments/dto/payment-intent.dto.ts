import { IsOptional, IsString, MaxLength } from 'class-validator';
import { IsNumberLike } from '../../common/number-like';

/** Body of POST /tenant-payments/intent. */
export class PaymentIntentDto {
  /** Cents. Only used when the visit itself does not say what is owed. */
  @IsOptional()
  @IsNumberLike()
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  visitId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  visitStepId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  appointmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customerEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  returnOrigin?: string;
}

/** Body of POST /tenant-payments/public/intent: a customer is not signed in. */
export class PublicPaymentIntentDto extends PaymentIntentDto {
  /** The service refuses a missing one in its own words. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tenantId!: string;
}

/** Body of POST /tenant-payments/pay-link. */
export class PayLinkDto {
  @IsString()
  @MaxLength(100)
  visitId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  visitStepId?: string;
}
