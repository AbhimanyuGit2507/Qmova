import {
  IsArray,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type { FlowSimulationInput } from '../flow-simulator.helper';

/** A made-up visit to walk through a journey with. Nothing is saved. */
export class SimulateFlowDto implements FlowSimulationInput {
  /** Any value: the rules of the journey compare it. */
  @IsOptional()
  outcome?: unknown;

  /** Stage to its outcome. */
  @IsOptional()
  @IsObject()
  outcomesByStep?: Record<string, string>;

  @IsOptional()
  @IsNumber()
  maxSteps?: number;

  @IsOptional()
  @IsObject()
  formData?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown> | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[] | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentStatus?: string | null;

  @IsOptional()
  @IsNumber()
  accompanyingGuests?: number | null;
}
