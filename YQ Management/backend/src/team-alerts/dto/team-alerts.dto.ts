import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { ALERTS, type AlertDelivery, type AlertKind } from '@yq/shared';

const set = (_: object, v: unknown) => v !== undefined && v !== null;

export class UpdateAlertsDto {
  /** Alert name to OFF, INSTANT or DAILY; the service checks both. */
  @IsOptional()
  @IsObject()
  choices?: Record<string, AlertDelivery>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(200)
  locationIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  reportHour?: number;

  @ValidateIf(set)
  @IsInt()
  @Min(0)
  @Max(23)
  quietFrom?: number | null;

  @ValidateIf(set)
  @IsInt()
  @Min(0)
  @Max(23)
  quietTo?: number | null;
}

export class TestAlertDto {
  @IsIn(ALERTS.map((a) => a.id))
  kind: AlertKind;
}
