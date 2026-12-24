import type { Week } from '@yq/shared';
import { IsArray, IsObject, IsOptional, ValidateIf } from 'class-validator';

/** When one person works. Null follows the opening hours of the branch. */
export class StaffHoursDto {
  @ValidateIf((_, value) => value !== null)
  @IsObject()
  weeklySchedule!: Partial<Week> | null;

  /** Days off: { date: 'yyyy-MM-dd', reason? }. */
  @IsOptional()
  @IsArray()
  exceptionDates?: { date: string; reason?: string }[];
}
