import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Trims text; an empty box clears the saved value. */
const Clean = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  );
const Upper = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || null : value,
  );

export class BillingProfileDto {
  @Clean()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalName?: string | null;

  @Upper()
  @IsOptional()
  @Matches(/^[A-Z0-9][A-Z0-9 ./-]{3,29}$/, {
    message: 'Enter a valid VAT or GST number',
  })
  taxNumber?: string | null;

  @Clean()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine1?: string | null;

  @Clean()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine2?: string | null;

  @Clean()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @Clean()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string | null;

  @Clean()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string | null;

  @Upper()
  @IsOptional()
  @Matches(/^[A-Z]{2}$/, { message: 'Choose a country' })
  countryCode?: string | null;
}
