import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class InboxCustomerDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  isVip?: boolean;

  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;
}

class AgentInfoDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  agentName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  agentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  agentRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  agentType?: string;
}

export class ToggleBotDto {
  /** Left out: the other way round from now. */
  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => AgentInfoDto)
  agentInfo?: AgentInfoDto;
}

export class SendPaymentLinkDto {
  /** The service asks for it in its own words. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  visitId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  visitStepId?: string;
}
