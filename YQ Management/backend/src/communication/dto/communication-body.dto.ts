import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class TestWhatsappDto {
  @IsString()
  @MaxLength(40)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  message?: string;
}

// An empty or wrong name gets its own answer from the service.
export class OwnDomainDto {
  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  domain!: string;
}

export class OwnEmailDto {
  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  email!: string;
}

/** Each section that is sent replaces the saved one. */
export class CommunicationMatrixDto {
  @IsOptional()
  @IsObject()
  channelsEnabled?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  waterfallRules?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  quietHours?: Record<string, unknown>;

  /** Message name to its channels. */
  @IsOptional()
  @IsObject()
  eventOverrides?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  autoSendInvoice?: boolean;
}
