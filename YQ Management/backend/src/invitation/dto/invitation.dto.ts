import { IsBoolean, IsEmail, IsIn, IsOptional } from 'class-validator';

export class JoinCodeDto {
  @IsOptional()
  @IsIn(['STAFF', 'MANAGER'])
  role?: 'STAFF' | 'MANAGER';
}

export class EmailInviteDto extends JoinCodeDto {
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email: string;

  /** Ticked by the owner on the invite form. */
  @IsOptional()
  @IsBoolean()
  takesPayments?: boolean;
}
