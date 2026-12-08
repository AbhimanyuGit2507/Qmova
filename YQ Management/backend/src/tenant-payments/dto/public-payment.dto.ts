import {
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

/** Body of POST /tenant-payments/public/paystack/verify (anyone can call it). */
export class PaystackVerifyDto {
  @IsString()
  @MaxLength(100)
  @Matches(/^[A-Za-z0-9_.=-]+$/, { message: 'Invalid reference' })
  reference: string;
}

/** Body of POST /tenant-payments/public/payment/:id/complete. */
export class CompletePublicPaymentDto {
  @IsOptional()
  @IsUUID()
  settledByPaymentId?: string;
}
