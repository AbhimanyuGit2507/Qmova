import { Type } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

// What is missing from a subscription, the service says itself.
class PushKeysDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  p256dh!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  auth!: string;
}

/** What a browser's `PushSubscription.toJSON()` gives. */
class PushSubscriptionDto {
  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  endpoint!: string;

  @IsOptional()
  @IsNumber()
  expirationTime?: number | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;
}

export class TicketPresenceDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  accessToken?: string;
}

export class SubscribePushDto extends TicketPresenceDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => PushSubscriptionDto)
  subscription!: PushSubscriptionDto;
}

export class UnsubscribePushDto {
  @IsString()
  @MaxLength(5_000)
  endpoint!: string;
}
