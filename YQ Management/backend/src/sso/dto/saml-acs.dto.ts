import { IsOptional, IsString, MaxLength } from 'class-validator';

/** What the identity provider's page posts. The service checks the signature. */
export class SamlAcsDto {
  @IsOptional()
  @IsString()
  @MaxLength(5_000_000)
  SAMLResponse?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  RelayState?: string;
}
