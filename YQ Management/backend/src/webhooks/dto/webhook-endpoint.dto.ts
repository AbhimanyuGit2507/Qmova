import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { VISIT_LIFECYCLE_TYPES } from '../../tasks/outbox-types';

export const WEBHOOK_EVENTS = [...VISIT_LIFECYCLE_TYPES];
export const WEBHOOK_FORMATS = ['DEFAULT', 'FHIR_ENCOUNTER', 'SALESFORCE'];

export class CreateWebhookEndpointDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  url: string;

  /** Left out or empty: every event. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsIn(WEBHOOK_EVENTS, { each: true })
  events?: string[];

  /** Left out: one is generated and returned once. */
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(200)
  secret?: string;

  @IsOptional()
  @IsIn(WEBHOOK_FORMATS)
  payloadFormat?: string;
}

export class UpdateWebhookEndpointDto {
  @IsBoolean()
  active: boolean;
}
