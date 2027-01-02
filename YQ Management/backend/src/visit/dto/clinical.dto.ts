import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type {
  ClinicalNoteInput,
  MedicalProfileInput,
  PrescriptionInput,
  VisitRecordInput,
} from '../clinical-record.util';

/** Body of POST and PATCH /visits/:id/clinical-note. */
export class ClinicalNoteDto implements ClinicalNoteInput {
  /** null says "I saw no note", which is not the same as leaving it out. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  expectedUpdatedAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  symptoms?: string;

  @IsOptional()
  @IsObject()
  vitals?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  diagnosis?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  plan?: string;
}

/** Body of POST and PATCH /visits/:id/prescription. */
export class PrescriptionDto implements PrescriptionInput {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  expectedUpdatedAt?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsObject({ each: true })
  medications?: Record<string, unknown>[];

  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  notes?: string;
}

/** Body of POST /visits/:id/prescription/send. */
export class SendPrescriptionDto {
  @IsOptional()
  @IsBoolean()
  consentConfirmed?: boolean;
}

/** Body of POST /visits/:id/records/:templateKey. */
export class VisitRecordDto implements VisitRecordInput {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  expectedUpdatedAt?: string | null;

  /** Each template has its own fields, so the answers stay whole. */
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  rows?: string[];

  @IsOptional()
  @IsBoolean()
  isDraft?: boolean;
}

/** Body of PUT /clinical/customers/:id/medical-profile. */
export class MedicalProfileDto implements MedicalProfileInput {
  /** null says "I saw no profile", which is not the same as leaving it out. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  expectedUpdatedAt?: string | null;

  @IsOptional()
  @IsArray()
  allergies?: string[];

  @IsOptional()
  @IsArray()
  conditions?: string[];

  @IsOptional()
  @IsArray()
  medicines?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500_000)
  notes?: string;
}
