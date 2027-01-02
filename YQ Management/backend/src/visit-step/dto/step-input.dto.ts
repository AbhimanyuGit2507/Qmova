import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** Body of the two submit-form routes: staff's and the customer's own. */
export class SubmitFormDto {
  /** The questions are the business's own, so the answers stay whole. */
  @IsOptional()
  @IsObject()
  formData?: Record<string, unknown>;
}

/**
 * Body of the two submit-order routes: staff's and the customer's own. The
 * service reads what it needs of each item and looks the prices up itself.
 */
export class SubmitOrderDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsObject({ each: true })
  selectedItems!: Record<string, unknown>[];
}

/** Body of POST /visit-steps/visits/:visitId/record-payment. */
export class RecordCounterPaymentDto {
  /** Sent by the desk but not used: the open payment is found by the visit. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentId?: string;

  /** Cents. Left out, the whole open amount counts as paid. */
  @IsOptional()
  @IsNumber()
  amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  method?: string;

  /** The address of an uploaded slip, or a reference typed by hand. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  proofUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  sendReceipt?: boolean;
}

/** Body of POST /visit-steps/:stepId/skip. */
export class SkipStepDto {
  /** Why, in the words of whoever skipped it. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}
