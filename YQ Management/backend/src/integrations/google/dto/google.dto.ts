import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** For each link, null takes it away and leaving it out keeps it. */
class GoogleBranchDto {
  @IsString()
  @MaxLength(100)
  id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  googleIntegrationId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  googlePlaceId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  googleCalendarId?: string | null;
}

export class GoogleSettingsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5_000)
  @ValidateNested({ each: true })
  @Type(() => GoogleBranchDto)
  locations?: GoogleBranchDto[];
}

/** The route itself says when one of these is missing. */
export class BookingButtonDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  integrationId!: string;

  /** For example "accounts/123/locations/456". */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  gbpLocationName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  bookingUrl!: string;
}
