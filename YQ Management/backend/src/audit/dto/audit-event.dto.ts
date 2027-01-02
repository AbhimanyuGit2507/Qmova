import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

/** Something a page reports about itself. The route cuts long names. */
export class AuditEventDto {
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  resource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  resourceId?: string;

  @IsOptional()
  @IsObject()
  details?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerId?: string;
}
