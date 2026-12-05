import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Audit } from '../audit/audit.decorator';
import { TakeRateService } from './take-rate.service';
import { SetTakeRateDto } from './dto/take-rate.dto';

@Controller('tenant-payments/take-rate')
export class TakeRateController {
  constructor(private readonly takeRates: TakeRateService) {}

  /** Read-only view for the tenant's payments settings. */
  @UseGuards(AuthGuard('jwt'))
  @Get()
  getOwn(@Req() req: any) {
    return this.takeRates.get(req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get(':tenantId')
  getForTenant(@Param('tenantId') tenantId: string) {
    return this.takeRates.get(tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Audit('UPDATE_TAKE_RATE', 'TenantTakeRate')
  @Put(':tenantId')
  setForTenant(
    @Param('tenantId') tenantId: string,
    @Body() body: SetTakeRateDto,
    @Req() req: any,
  ) {
    return this.takeRates.set(
      tenantId,
      {
        bps: body.bps,
        fixedMinor: body.fixedMinor ?? 0,
        capMinor: body.capMinor ?? null,
      },
      req.user?.id ?? req.user?.sub ?? null,
    );
  }
}
