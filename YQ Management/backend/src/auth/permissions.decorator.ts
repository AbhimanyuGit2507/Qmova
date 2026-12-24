import { SetMetadata } from '@nestjs/common';

export const REQUIRE_PAGE_PERMISSION_KEY = 'requirePagePermission';
/** Any one of these pages or actions is enough. */
export const RequirePagePermission = (...pageIds: string[]) =>
  SetMetadata(REQUIRE_PAGE_PERMISSION_KEY, pageIds);
