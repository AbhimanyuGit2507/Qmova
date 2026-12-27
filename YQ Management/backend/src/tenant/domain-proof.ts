import { createHmac } from 'crypto';
import { promises as dns } from 'dns';
import { extractRegistrableDomain } from '@yq/shared';

/**
 * The code a business puts in its DNS to show that a domain is its own. It is
 * the same for the web address and for sending email, and it does not change
 * when the domain is removed and added again.
 */
export const domainProof = (tenantId: string, domain: string): string =>
  createHmac('sha256', process.env.JWT_SECRET || 'yq-queue-super-secret-key')
    .update(`own-domain:${tenantId}:${extractRegistrableDomain(domain)}`)
    .digest('hex')
    .slice(0, 32);

export const proofRecord = (domain: string, proof: string) => ({
  type: 'TXT' as const,
  name: `_verify.${domain}`,
  value: `portal-verify=${proof}`,
});

/** How long an own domain keeps working after the plan stops including it. */
export const PLAN_GRACE_MS = 14 * 24 * 60 * 60 * 1000;

const NOT_THERE = new Set(['ENOTFOUND', 'ENODATA']);

/**
 * What DNS says: the records, an empty list when there are none, and null when
 * we got no answer. No answer says nothing about the business's settings.
 */
export async function askDns<T>(
  ask: () => Promise<T[]>,
  ms = 4000,
): Promise<T[] | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      ask(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch (err) {
    return NOT_THERE.has((err as { code?: string }).code ?? '') ? [] : null;
  } finally {
    clearTimeout(timer);
  }
}

/** Looks for the code on the domain itself and on the domain above it. */
export async function hasProof(
  domain: string,
  proofs: string[],
): Promise<{ found: boolean; unsure: boolean; texts: string[] }> {
  const names = new Set([
    `_verify.${domain}`,
    `_verify.${extractRegistrableDomain(domain)}`,
    domain,
  ]);
  const answers = await Promise.all(
    [...names].map((name) => askDns(() => dns.resolveTxt(name))),
  );
  const texts = answers.flatMap((a) => (a ?? []).map((part) => part.join('')));
  const wanted = proofs.filter(Boolean).map((p) => `portal-verify=${p}`);
  const found = texts.some((t) => wanted.includes(t.trim()));
  // Not found, but not every name server answered.
  return { found, unsure: !found && answers.includes(null), texts };
}
