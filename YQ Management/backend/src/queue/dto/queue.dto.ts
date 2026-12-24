import { PartialType } from '@nestjs/mapped-types';
import { QueueStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** How ticket numbers look, for example A001. */
export class TicketNumberDto {
  @IsOptional()
  @Matches(/^[A-Za-z0-9]{0,6}$/, {
    message: 'Use up to 6 letters or numbers in front of the ticket number.',
  })
  prefix?: string;

  @IsOptional()
  @IsIn(['SEQUENTIAL', 'RANDOM'])
  format?: 'SEQUENTIAL' | 'RANDOM';
}

export class CreateQueueDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => TicketNumberDto)
  tokenDisplayConfig?: TicketNumberDto;

  @IsOptional()
  @IsString()
  locationId?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Choose at least one service.' })
  @ArrayMaxSize(500)
  @IsString({ each: true })
  serviceIds: string[];
}

export class UpdateQueueDto extends PartialType(CreateQueueDto) {
  /** 0 means no limit. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  maxCapacity?: number;
}

export class UpdateStatusDto {
  @IsIn(Object.values(QueueStatus))
  status: QueueStatus;
}
