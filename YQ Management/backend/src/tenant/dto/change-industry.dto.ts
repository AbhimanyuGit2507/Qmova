import { IsIn, IsString } from 'class-validator';

export class ChangeIndustryDto {
  /** A business type from the sign-up catalogue. */
  @IsString()
  businessType: string;

  /**
   * KEEP: leave the services alone. ADD: also add the type's first service with
   * its usual stages. REPLACE: archive today's services, then add that one.
   */
  @IsIn(['KEEP', 'ADD', 'REPLACE'])
  services: 'KEEP' | 'ADD' | 'REPLACE';
}
