import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateStepDto } from './create-step.dto';

/**
 * One stage in PUT /service-flows/by-service/:serviceId/steps.
 * `ref` names the stage inside this request: the real id for a saved stage,
 * any temporary id for a new one. Transitions point at refs.
 */
export class SaveStepDto extends OmitType(CreateStepDto, [
  'stepOrder',
  'transitions',
  'serviceId',
] as const) {
  /** Saved stage to update. Omit to create a new stage. */
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @MaxLength(64)
  ref: string;
}

export class SaveTransitionDto {
  @IsString()
  @MaxLength(64)
  from: string;

  /** Target stage ref. Null/omitted ends the visit. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  to?: string | null;

  @IsOptional()
  @IsObject()
  condition?: Record<string, unknown> | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  label?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsInt()
  priority?: number;
}

/** Full desired list of stages and connections for one service. */
export class SaveStepsDto {
  /** In visit order. Check-in is always first and Completed always last. */
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SaveStepDto)
  steps: SaveStepDto[];

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SaveTransitionDto)
  transitions: SaveTransitionDto[];

  /**
   * The flow's updatedAt the editor loaded. When it no longer matches, the
   * save is refused with 409, so a retried or concurrent save never
   * duplicates stages or overwrites someone else's changes.
   */
  @IsOptional()
  @IsDateString()
  expectedUpdatedAt?: string;
}
