import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

export class GeneratePaymentLinkDto {
  @IsString()
  @IsNotEmpty()
  planId: string;

  /** monthly or yearly, in any letter case. Defaults to monthly. */
  @IsOptional()
  @IsString()
  @MaxLength(10)
  billingInterval?: string;

  @IsOptional()
  @IsIn(['OZOW', 'STRIPE', 'RAZORPAY', 'PAYSTACK'])
  provider?: 'OZOW' | 'STRIPE' | 'RAZORPAY' | 'PAYSTACK';

  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  /** Price-book currency for the international (Stripe) checkout, e.g. GBP. */
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  /** Razorpay only: 'order' (one period) or 'subscription' (default). */
  @IsOptional()
  @IsIn(['order', 'subscription'])
  mode?: 'order' | 'subscription';
}

/** One of the two; without either, the newest open checkout is cancelled. */
export class CancelPaymentDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  transactionRef?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  transactionId?: string;
}
