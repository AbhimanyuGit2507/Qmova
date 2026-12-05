import { Controller, Get, Logger, Query } from '@nestjs/common';
import { PlansService } from './plans.service';

@Controller('public/plans')
export class PublicPlansController {
  private readonly logger = new Logger(PublicPlansController.name);

  constructor(private readonly plansService: PlansService) {}

  @Get()
  async getActivePlans(@Query('currency') currency?: string) {
    return this.plansService.listForCurrency(currency);
  }
}
