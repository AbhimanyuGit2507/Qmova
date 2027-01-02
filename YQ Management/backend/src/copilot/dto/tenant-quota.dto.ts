import { IsNumber, IsOptional } from 'class-validator';

/** Left out or null: the quota stays as it is. */
export class TenantQuotaDto {
  @IsOptional()
  @IsNumber()
  monthlyTokenQuota?: number;

  @IsOptional()
  @IsNumber()
  monthlyRequestQuota?: number;
}
