import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Tenant row-level-security helpers.
 *
 * `withTenant` runs `fn` inside an interactive transaction whose first
 * statement is  set_config('app.tenant_id', <tenantId>, true)  (transaction
 * local, so it can never leak to another request on the pooled connection).
 * Every query made through the `tx` client inside `fn` is then also checked
 * by the Postgres policies from migration 20261206900000_tenant_rls_backstop.
 *
 * It is a backstop on top of the `where: { tenantId }` filters, not a
 * replacement: the policies only restrict a database role that is subject to
 * RLS (not a superuser, not BYPASSRLS, not the table owner unless FORCE is
 * set). See docs/security-field-encryption-and-rls.md.
 *
 * Use the `tx` argument for ALL queries inside `fn`; the outer client is on
 * a different connection and would not carry the setting.
 */

export type TransactionCapable = Pick<PrismaClient, '$transaction'>;

export interface WithTenantOptions {
  /** Max time to wait for a connection from the pool (ms). Default 5000. */
  maxWait?: number;
  /** Max time the transaction may run (ms). Default 10000. */
  timeout?: number;
}

const DEFAULTS: Required<WithTenantOptions> = { maxWait: 5000, timeout: 10000 };

export async function withTenant<T>(
  prisma: TransactionCapable,
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options: WithTenantOptions = {},
): Promise<T> {
  // An empty value would silently mean "not opted in" (all rows visible), so
  // refuse it instead of quietly running unprotected.
  if (typeof tenantId !== 'string' || tenantId.trim() === '') {
    throw new Error('withTenant requires a non-empty tenantId');
  }
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return fn(tx);
    },
    { ...DEFAULTS, ...options },
  );
}

/**
 * Runs `fn` with the transaction-local bypass flag on, for deliberate
 * cross-tenant work (cron sweeps, analytics roll-ups) that must still work
 * once callers elsewhere are opted in. Not a security boundary: any code that
 * can run SQL can set it. It exists so intent is explicit and greppable.
 */
export async function withRlsBypass<T>(
  prisma: TransactionCapable,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options: WithTenantOptions = {},
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
      return fn(tx);
    },
    { ...DEFAULTS, ...options },
  );
}
