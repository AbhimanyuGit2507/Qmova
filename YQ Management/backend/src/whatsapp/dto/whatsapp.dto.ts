import {
  IsString,
  IsOptional,
  IsObject,
  IsBoolean,
  MaxLength,
} from 'class-validator';

export class UpdateWhatsappSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  instanceName?: string;

  @IsOptional()
  @IsObject()
  chatbotSettings?: any;

  @IsOptional()
  @IsObject()
  templates?: any;
}

// Below, a field the service asks for in its own words is optional, so that
// message still reaches the person.

/** Body of POST /whatsapp/test. */
export class TestMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  message?: string;
}

/** Body of POST /whatsapp/settings. */
export class ChatbotSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

/** Body of POST /whatsapp/pairing-code. */
export class PairingCodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  phoneNumber!: string;
}

/** Body of POST /whatsapp/connect-with-code. */
export class ConnectWithCodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  validationCode!: string;
}

/** Body of POST /whatsapp/meta/embedded-signup. */
export class EmbeddedSignupDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  wabaId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phoneNumberId?: string;
}

/** Body of POST /whatsapp/meta/credentials. */
export class MetaCredentialsDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  wabaId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phoneNumberId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  accessToken?: string;
}

/** Body of POST /whatsapp/provider/switch. */
export class SwitchProviderDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  provider!: 'EVOLUTION' | 'META_CLOUD';
}
