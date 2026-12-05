import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';

export const MEMBERSHIP_ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export class UpdateMembershipDto {
  @IsOptional()
  @IsIn(MEMBERSHIP_ROLES)
  role?: MembershipRole;

  @IsOptional()
  @IsIn(['ALL_BRANCHES', 'SELECTED'])
  scope?: 'ALL_BRANCHES' | 'SELECTED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  locationIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serviceIds?: string[];
}
