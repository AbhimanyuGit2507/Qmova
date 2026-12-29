import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_GUESTS, MAX_TABLES } from '../seating.limits';

const given = (_: object, v: unknown) => v !== undefined && v !== null;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Everything but the name, which a new list must have. */
class SeatingSettingsDto {
  @ValidateIf(given)
  @IsString()
  @MaxLength(160)
  subtitle?: string | null;

  @ValidateIf(given)
  @Matches(DAY, { message: 'Choose a day.' })
  eventDate?: string | null;

  @ValidateIf(given)
  @IsString()
  @MaxLength(300)
  welcome?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  tableWord?: string;

  @IsOptional()
  @IsBoolean()
  showTablemates?: boolean;

  @IsOptional()
  @IsBoolean()
  checkIn?: boolean;

  @IsOptional()
  @IsBoolean()
  open?: boolean;

  @ValidateIf(given)
  @IsString()
  @MaxLength(500)
  mapUrl?: string | null;

  @ValidateIf(given)
  @IsString()
  locationId?: string | null;

  @ValidateIf(given)
  @IsString()
  serviceId?: string | null;
}

export class SeatingPlanDto extends SeatingSettingsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Give the event a name.' })
  @MaxLength(120)
  title?: string;
}

export class CreateSeatingPlanDto extends SeatingSettingsDto {
  @IsString()
  @IsNotEmpty({ message: 'Give the event a name.' })
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_TABLES)
  tables?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seats?: number;
}

export class AddTablesDto {
  /** One table with this name, or `count` numbered ones. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_TABLES)
  count?: number;

  @IsInt()
  @Min(1)
  @Max(500)
  seats: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  place?: string;
}

export class SaveTableDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Give the table a name.' })
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seats?: number;

  @ValidateIf(given)
  @IsString()
  @MaxLength(120)
  place?: string | null;
}

class GuestDetailsDto {
  @ValidateIf(given)
  @IsString()
  @MaxLength(120)
  party?: string | null;

  @ValidateIf(given)
  @IsString()
  tableId?: string | null;

  @ValidateIf(given)
  @IsString()
  @MaxLength(20)
  seat?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  extra?: number;

  @ValidateIf(given)
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

export class SaveGuestDto extends GuestDetailsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name.' })
  @MaxLength(120)
  name?: string;
}

export class AddGuestDto extends GuestDetailsDto {
  @IsString()
  @IsNotEmpty({ message: 'Enter a name.' })
  @MaxLength(120)
  name: string;
}

export class ImportRowDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  party?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  table?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  seat?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  extra?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ImportGuestsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'There are no names in this list.' })
  @ArrayMaxSize(MAX_GUESTS, {
    message: `One list can hold ${MAX_GUESTS} guests.`,
  })
  @ValidateNested({ each: true })
  @Type(() => ImportRowDto)
  rows: ImportRowDto[];

  /** Take everyone off the list first. */
  @IsOptional()
  @IsBoolean()
  replace?: boolean;

  /** Seats for tables that are new in this list. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seats?: number;
}

class SomeGuestsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_GUESTS)
  @IsString({ each: true })
  ids: string[];
}

export class ChangeGuestsDto extends SomeGuestsDto {
  /** null takes them off their table. */
  @ValidateIf(given)
  @IsString()
  tableId?: string | null;

  @ValidateIf(given)
  @IsString()
  @MaxLength(120)
  party?: string | null;

  @IsOptional()
  @IsBoolean()
  arrived?: boolean;
}

export class RemoveGuestsDto extends SomeGuestsDto {}

export class FindMeDto {
  @IsString()
  @MaxLength(120)
  name: string;
}

export class PickDto {
  @IsString()
  @MaxLength(64)
  token: string;
}

export class ArriveDto extends PickDto {
  /** Also the rest of the family. */
  @IsOptional()
  @IsBoolean()
  everyone?: boolean;
}
