import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ToggleOnlinePaymentsDto {
  @IsBoolean()
  enabled: boolean;
}

export class ChooseProviderDto {
  @IsIn(['stripe', 'paystack'])
  provider: 'stripe' | 'paystack';
}

export class ConnectBankDto {
  @Matches(/^\d{3,10}$/, { message: 'Choose your bank.' })
  bankCode: string;

  @IsString()
  @IsNotEmpty({ message: 'Choose your bank.' })
  @MaxLength(80)
  bankName: string;

  @Matches(/^\d{6,16}$/, {
    message: 'Enter the account number, digits only.',
  })
  accountNumber: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter the name on the account.' })
  @MaxLength(80)
  accountName: string;
}
