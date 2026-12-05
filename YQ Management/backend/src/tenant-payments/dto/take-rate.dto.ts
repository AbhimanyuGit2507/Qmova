import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { MAX_TAKE_RATE_BPS } from '../take-rate';

export class SetTakeRateDto {
  @IsInt()
  @Min(0)
  @Max(MAX_TAKE_RATE_BPS)
  bps: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  fixedMinor?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  capMinor?: number | null;
}
