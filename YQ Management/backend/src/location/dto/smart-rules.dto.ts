import { IsBoolean, IsOptional } from 'class-validator';

/** Location.smartRules. See location/smart-rules.ts for what each does. */
export class SmartRulesDto {
  @IsOptional()
  @IsBoolean()
  autoQueueBeforeStart?: boolean;

  @IsOptional()
  @IsBoolean()
  stopWalkInsPastClosing?: boolean;

  @IsOptional()
  @IsBoolean()
  completeOnCallNext?: boolean;
}
