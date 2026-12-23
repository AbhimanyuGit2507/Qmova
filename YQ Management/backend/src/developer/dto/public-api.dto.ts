import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { API_KEY_SCOPES } from '../api-key-scopes';

export class CreateApiKeyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  /** Left out: everything that only reads. */
  @IsOptional()
  @IsArray()
  @IsIn(API_KEY_SCOPES, { each: true })
  scopes?: string[];

  @IsOptional()
  @IsISO8601()
  expiresAt?: string;
}

export class CreateVisitRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  customerName: string;

  @IsString()
  @IsNotEmpty()
  serviceId: string;

  @IsString()
  @IsNotEmpty()
  locationId: string;

  /** Left out: the first open queue for the service at that location. */
  @IsOptional()
  @IsString()
  queueId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  accompanyingGuests?: number;
}

export class CancelVisitRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
