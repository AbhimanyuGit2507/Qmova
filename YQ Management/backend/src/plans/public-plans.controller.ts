import { Controller, Get, Headers, Query } from '@nestjs/common';
import { PlansService } from './plans.service';

@Controller('public/plans')
export class PublicPlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get()
  async getActivePlans(
    @Query('currency') currency?: string,
    @Query('country') country?: string,
    @Headers('cf-ipcountry') cfCountry?: string,
    @Headers('x-vercel-ip-country') vercelCountry?: string,
  ) {
    const detectedCountry = country || cfCountry || vercelCountry;
    return this.plansService.listForCurrency(currency, detectedCountry);
  }
}
