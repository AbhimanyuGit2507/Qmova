import { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/** A Prisma client usable inside or outside a transaction. */
export type Db = Prisma.TransactionClient | PrismaService;

/**
 * Explicit bounds for booking write transactions. Prisma's defaults
 * (maxWait 2s, timeout 5s) make a burst of concurrent bookings fail even when
 * every query runs on `tx`.
 */
export const BOOKING_TX = { maxWait: 10_000, timeout: 20_000 } as const;
