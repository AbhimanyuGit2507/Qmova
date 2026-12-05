import { BadRequestException } from '@nestjs/common';

type PriceBookDb = {
  planPrice: {
    findUnique: (args: any) => Promise<{
      monthlyPrice: number;
      annualPrice: number;
    } | null>;
  };
};

export interface PricedPlan {
  id: string;
  name: string;
  price: number;
  currency: string;
  annualPrice: number;
}

/**
 * Plan price in minor units for a currency. The price book (PlanPrice) wins;
 * the plan's own price/currency is the fallback; anything else is an error.
 * Yearly falls back to 12 x monthly when no annual price is set.
 */
export async function resolvePlanAmountMinor(
  db: PriceBookDb,
  plan: PricedPlan,
  billingInterval: string,
  currency: string,
): Promise<number> {
  const cur = currency.toUpperCase();
  const yearly = billingInterval === 'yearly';
  const row = await db.planPrice.findUnique({
    where: { planId_currency: { planId: plan.id, currency: cur } },
  });
  let amount: number | null = null;
  if (row) {
    amount = yearly
      ? row.annualPrice > 0
        ? row.annualPrice
        : row.monthlyPrice * 12
      : row.monthlyPrice;
  } else if ((plan.currency || 'ZAR').toUpperCase() === cur) {
    amount = yearly
      ? plan.annualPrice > 0
        ? plan.annualPrice
        : plan.price * 12
      : plan.price;
  }
  if (amount == null || !Number.isInteger(amount) || amount <= 0) {
    throw new BadRequestException(
      `${plan.name} has no price in ${cur}. Add one in the plan's price book.`,
    );
  }
  return amount;
}

export function addBillingPeriod(start: Date, billingInterval: string): Date {
  const days = billingInterval === 'yearly' ? 365 : 30;
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
}
