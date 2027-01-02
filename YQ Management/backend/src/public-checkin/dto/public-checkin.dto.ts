import { IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';

// Bodies of self check-in on the customer's own phone. The service asks for a
// missing contact, code or session in its own words, so those are optional.

/** Body of POST /public-checkin/send-otp. */
export class SendCheckinOtpDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  email?: string;

  @IsString()
  @MaxLength(100)
  tenantId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  locationId?: string;
}

/** Body of POST /public-checkin/verify-otp. */
export class VerifyCheckinOtpDto extends SendCheckinOtpDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code!: string;
}

/** Body of POST /public-checkin/:visitId/confirm. */
export class ConfirmCheckinDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  sessionToken!: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}
