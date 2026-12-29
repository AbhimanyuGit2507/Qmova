import { Type } from 'class-transformer';
import { FIND_BY, FINDER_KINDS } from '@yq/shared';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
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
import {
  MAX_ANSWERS,
  MAX_GUESTS,
  MAX_MEALS,
  MAX_TABLES,
} from '../seating.limits';

const given = (_: object, v: unknown) => v !== undefined && v !== null;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Everything but the name, which a new list must have. */
class SeatingSettingsDto {
  @IsOptional()
  @IsIn(FINDER_KINDS)
  kind?: string;

  @IsOptional()
  @IsIn(FIND_BY)
  findBy?: string;

  @ValidateIf(given)
  @Matches(/^#[0-9a-f]{6}$/i, { message: 'Choose a colour.' })
  color?: string | null;

  @ValidateIf(given)
  @IsString()
  @MaxLength(500)
  coverUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  showBusiness?: boolean;

  @IsOptional()
  @IsBoolean()
  replies?: boolean;

  @ValidateIf(given)
  @Matches(DAY, { message: 'Choose a day.' })
  replyBy?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_MEALS, { message: `Add up to ${MAX_MEALS} meals.` })
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  meals?: string[];

  @IsOptional()
  @IsBoolean()
  tablesLater?: boolean;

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
  @MaxLength(40)
  ref?: string | null;

  @ValidateIf(given)
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ValidateIf(given)
  @IsIn(['yes', 'no'])
  reply?: string | null;

  @ValidateIf(given)
  @IsString()
  @MaxLength(60)
  meal?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  extraMeals?: string[];

  @ValidateIf(given)
  @IsString()
  @MaxLength(300)
  diet?: string | null;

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

  @IsOptional()
  @IsString()
  @MaxLength(40)
  ref?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  meal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  diet?: string;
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

  /** What they collect is ready. */
  @IsOptional()
  @IsBoolean()
  ready?: boolean;

  /** They got their invitation. */
  @IsOptional()
  @IsBoolean()
  invited?: boolean;
}

export class SeatEveryoneDto {
  /** Also give everyone a seat number at their table. */
  @IsOptional()
  @IsBoolean()
  numbers?: boolean;
}

export class CopySeatingPlanDto {
  @IsString()
  @IsNotEmpty({ message: 'Give the event a name.' })
  @MaxLength(120)
  title: string;

  @ValidateIf(given)
  @Matches(DAY, { message: 'Choose a day.' })
  eventDate?: string | null;

  /** Also the people, without their answers. */
  @IsOptional()
  @IsBoolean()
  guests?: boolean;
}

export class HostLinkDto {
  /** false switches the link off; true makes a new one. */
  @IsBoolean()
  on: boolean;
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

class ReplyPersonDto extends PickDto {
  @IsBoolean()
  coming: boolean;

  /** How many come along without a name. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  extra?: number;

  @ValidateIf(given)
  @IsString()
  @MaxLength(60)
  meal?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  extraMeals?: string[];

  /** Left out keeps what they said before. */
  @ValidateIf(given)
  @IsString()
  @MaxLength(300)
  diet?: string | null;
}

export class ReplyDto extends PickDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ANSWERS)
  @ValidateNested({ each: true })
  @Type(() => ReplyPersonDto)
  people: ReplyPersonDto[];
}
