import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class CreateCustomerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;
}

/** The only details of a customer that staff can change. */
export class UpdateCustomerDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  notes?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isVip?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isBlocked?: boolean;
}

/** Body of POST /customers/:id/merge. The service asks for a missing one. */
export class MergeCustomerDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  intoId!: string;
}

/** Body of POST /customers/:id/erase: the name or phone, typed to confirm. */
export class EraseCustomerDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  confirm!: string;
}
