import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class TestEmailDto {
  @IsEmail({}, { message: 'Enter a full email address.' })
  to: string;
}

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
/** Empty means "not set": the field is cleared, not refused. */
const filled = (_: unknown, value: unknown) =>
  value !== undefined && value !== null && value !== '';
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

export class MailServerDto {
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty({ message: 'Fill in the mail server.' })
  @MaxLength(255)
  host: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  port: number;

  @Transform(trimmed)
  @IsString()
  @IsNotEmpty({ message: 'Fill in the username.' })
  @MaxLength(255)
  user: string;

  /** Left out: keep the saved one. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  pass?: string;

  @IsOptional()
  @IsBoolean()
  secure?: boolean;

  @ValidateIf((o: MailServerDto) => Boolean(o.from))
  @IsEmail({}, { message: 'Enter a full email address to send from.' })
  from?: string;
}

export class UpdateEmailSettingsDto {
  @IsOptional()
  @IsIn(['DEFAULT', 'CUSTOM_EMAIL', 'CUSTOM_DOMAIN', 'CUSTOM_SMTP'])
  senderMode?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(80)
  displayName?: string;

  @Transform(trimmed)
  @ValidateIf((o: UpdateEmailSettingsDto) => filled(o, o.replyToEmail))
  @IsEmail({}, { message: 'Enter a full email address for replies.' })
  replyToEmail?: string;

  /** Only for your own domain; an own address is set by confirming it. */
  @Transform(emptyToNull)
  @ValidateIf((o: UpdateEmailSettingsDto) => filled(o, o.customFromEmail))
  @IsEmail({}, { message: 'Enter a full email address to send from.' })
  customFromEmail?: string | null;

  @Transform(emptyToNull)
  @ValidateIf((o: UpdateEmailSettingsDto) => filled(o, o.brandColor))
  @Matches(/^#[0-9a-f]{6}$/i, { message: 'Choose a colour like #1571FF.' })
  brandColor?: string | null;

  @Transform(emptyToNull)
  @ValidateIf((o: UpdateEmailSettingsDto) => filled(o, o.logoUrl))
  @Matches(/^https:\/\/\S+$/i, {
    message: 'The logo link must start with https://',
  })
  @MaxLength(2000)
  logoUrl?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200)
  footerAddress?: string | null;

  @IsOptional()
  @IsBoolean()
  isEmailPaused?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => MailServerDto)
  mailServer?: MailServerDto;
}

/** Empty means: use the standard words. */
export class OwnMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Keep the message under 2,000 characters.' })
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Keep the subject under 200 characters.' })
  emailSubject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Keep the message under 2,000 characters.' })
  emailBody?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Keep the title under 200 characters.' })
  alertTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Keep the message under 2,000 characters.' })
  alertBody?: string;
}
