import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class RefundPaymentDto {
  /** Minor units (cents). Leave out to refund everything that is left. */
  @IsOptional()
  @IsInt()
  @Min(1)
  amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  /** One value per refund the person means to make; repeats are ignored. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{8,100}$/)
  idempotencyKey?: string;
}
