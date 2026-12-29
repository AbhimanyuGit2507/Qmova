import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** Ask Copilot for a set-up, for a change to one, or take a ready-made one. */
export class ProposeSetupDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  /** Key of a ready-made set-up from the catalogue. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  template?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  business?: string;

  /** The plan as the owner sees it now. Cleaned by `readSetupPlan`. */
  @IsOptional()
  @IsObject()
  plan?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(2000, { each: true })
  earlier?: string[];
}

export class ApplySetupDto {
  /** Cleaned by `readSetupPlan`. */
  @IsObject()
  plan: Record<string, unknown>;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  placeName: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  timezone?: string;

  @IsOptional()
  @IsObject()
  hours?: Record<string, unknown>;

  @IsOptional()
  @IsIn(['ZAR', 'USD', 'EUR', 'GBP', 'INR'])
  currency?: string;
}
