import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class BillItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Give every item a name.' })
  @MaxLength(120)
  name: string;

  /** 1.5 is fine: an hour and a half of labour. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Quantity must be more than zero.' })
  @Max(10_000)
  qty: number;

  /** Minor units (cents). Below zero is a discount. */
  @IsInt()
  @Min(-100_000_000)
  @Max(100_000_000)
  unitPrice: number;
}

export class UpdateBillDto {
  @ArrayMinSize(1, { message: 'A bill needs at least one item.' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => BillItemDto)
  lineItems: BillItemDto[];
}
