import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export type InternalChannel = 'TEAM' | 'MANAGERS' | 'DIRECT';

export class CreateInternalMessageDto {
  @IsNotEmpty({ message: 'Message text is required' })
  @IsString()
  @MaxLength(1500)
  body: string;

  @IsOptional()
  @IsIn(['TEAM', 'MANAGERS', 'DIRECT'])
  channel?: InternalChannel;

  @IsOptional()
  @IsString()
  recipientId?: string;

  @IsOptional()
  @IsString()
  visitId?: string;
}

export class MarkInternalReadDto {
  @IsOptional()
  @IsIn(['TEAM', 'MANAGERS', 'DIRECT'])
  channel?: InternalChannel;

  @IsOptional()
  @IsString()
  peerId?: string;
}
