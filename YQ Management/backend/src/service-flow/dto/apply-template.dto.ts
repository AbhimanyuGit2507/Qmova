import { IsArray, IsOptional, IsString } from 'class-validator';

export class ApplyTemplateDto {
  /** Left out: every stage of the template. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  includedStepNames?: string[];
}
