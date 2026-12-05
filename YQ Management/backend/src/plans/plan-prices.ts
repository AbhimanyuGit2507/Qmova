import { BadRequestException } from '@nestjs/common';

export interface PriceBookEntry {
  currency: string;
  monthlyPrice: number;
  annualPrice: number;
}

interface PlanPriceFields {
  price: number;
  annualPrice: number;
  currency: string;
}

const CURRENCY = /^[A-Za-z]{3}$/;

/**
 * Checks a price book submitted by an admin and returns it in storage form:
 * upper-case ISO codes, whole minor units, one entry per currency.
 */
export function normalizePriceBook(input: unknown): PriceBookEntry[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException('prices must be a list.');
  }
  if (input.length > 20) {
    throw new BadRequestException('A plan can have at most 20 currencies.');
  }
  const seen = new Set<string>();
  return input.map((raw, i) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    if (typeof row.currency !== 'string' || !CURRENCY.test(row.currency)) {
      throw new BadRequestException(
        `prices[${i}].currency must be a 3-letter currency code.`,
      );
    }
    const currency = row.currency.toUpperCase();
    if (seen.has(currency)) {
      throw new BadRequestException(`${currency} is listed twice.`);
    }
    seen.add(currency);

    const amount = (key: 'monthlyPrice' | 'annualPrice', required: boolean) => {
      const v = row[key];
      if (v === undefined || v === null) {
        if (required) {
          throw new BadRequestException(`prices[${i}].${key} is required.`);
        }
        return 0;
      }
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
        throw new BadRequestException(
          `prices[${i}].${key} must be a whole number of minor units (0 or more).`,
        );
      }
      return v;
    };
    return {
      currency,
      monthlyPrice: amount('monthlyPrice', true),
      annualPrice: amount('annualPrice', false),
    };
  });
}

/**
 * The price a plan shows in a currency: the price-book row when there is one,
 * otherwise the plan's own price in its own currency.
 */
export function resolvePlanPrice(
  plan: PlanPriceFields,
  book: PriceBookEntry[],
  currency?: string,
): { currency: string; price: number; annualPrice: number } {
  const wanted = currency?.toUpperCase();
  const hit = wanted && book.find((p) => p.currency === wanted);
  if (hit) {
    return {
      currency: hit.currency,
      price: hit.monthlyPrice,
      annualPrice: hit.annualPrice,
    };
  }
  return {
    currency: plan.currency,
    price: plan.price,
    annualPrice: plan.annualPrice,
  };
}
