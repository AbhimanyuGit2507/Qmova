import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class StartTrialDto {
  @IsString()
  @IsNotEmpty()
  planId: string;
}

export class DowngradeSubscriptionDto {
  @IsString()
  @IsNotEmpty()
  planId: string;
}

export class CancelSubscriptionDto {
  @IsBoolean()
  @IsOptional()
  immediate?: boolean;

  @IsString()
  @IsOptional()
  reason?: string;
}
