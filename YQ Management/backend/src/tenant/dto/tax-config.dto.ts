import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** What a business fills in under Settings > Tax and receipts. */
export class TaxConfigDto {
  @IsIn(['IN', 'ZA', 'US', 'GB', 'OTHER'])
  country: string;

  /** What the tax is called on a bill: VAT, GST. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxRegime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessLegalName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  taxNumber?: string;

  @IsNumber({}, { message: 'Enter the tax rate as a number.' })
  @Min(0, { message: 'The tax rate must be between 0 and 100.' })
  @Max(100, { message: 'The tax rate must be between 0 and 100.' })
  defaultTaxRatePercent: number;

  @IsOptional()
  @IsBoolean()
  taxInclusive?: boolean;
}
