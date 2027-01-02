import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

class DeskPaymentDto {
  /** The address of an uploaded slip, or a reference typed by hand. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  proofUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  sendReceipt?: boolean;
}

/** Body of POST /tenant-payments/payment/:id/complete. */
export class CompletePaymentDto extends DeskPaymentDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  method?: string;
}

/** Body of POST /tenant-payments/manual. */
export class ManualPaymentDto extends DeskPaymentDto {
  @IsString()
  @MaxLength(100)
  visitId!: string;

  /** Cents; 0 is a free service. The service refuses a missing one. */
  @IsOptional()
  @IsNumber()
  amount!: number;

  /** The service counts one it does not know as "other". */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  method!: string;

  @IsOptional()
  @IsIn(['CHECKIN', 'CHECKOUT'])
  source?: 'CHECKIN' | 'CHECKOUT';
}
