import { IsString, IsOptional, IsBoolean } from 'class-validator';

export class AdvanceStepDto {
  @IsOptional()
  @IsString()
  outcome?: string;

  @IsOptional()
  @IsString()
  staffNotes?: string;

  @IsOptional()
  @IsBoolean()
  allowUnpaid?: boolean;
}
