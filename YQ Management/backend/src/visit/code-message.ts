import { planLook, showsPoweredBy } from '@yq/shared';

/** The WhatsApp message with a code to book, to check in or to find a ticket. */
export function codeMessage(
  tenant: Parameters<typeof planLook>[0] & {
    name: string;
    customerExperience?: unknown;
  },
  code: string,
): string {
  const footer = showsPoweredBy(planLook(tenant), tenant.customerExperience)
    ? '\n\nPowered by Qmova'
    : '';
  return `*${code}* is your code for ${tenant.name}. It works for 5 minutes. Please do not share it.${footer}`;
}
