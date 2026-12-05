import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpsertSsoConnectionDto {
  @IsIn(['OIDC', 'SAML'])
  protocol!: 'OIDC' | 'SAML';

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  enforce?: boolean;

  /** OIDC issuer URL, or the SAML IdP entity id. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  issuer?: string;

  /** SAML IdP single sign-on URL. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  entryPoint?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  clientId?: string;

  /** Write-only. Omit (or send an empty string) to keep the stored secret. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  clientSecret?: string;

  /** SAML IdP signing certificate (PEM or bare base64). */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  cert?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  allowedDomains?: string[];

  @IsOptional()
  @IsBoolean()
  jitProvisioning?: boolean;

  @IsOptional()
  @IsIn(['ADMIN', 'MANAGER', 'STAFF'])
  jitDefaultRole?: 'ADMIN' | 'MANAGER' | 'STAFF';
}
