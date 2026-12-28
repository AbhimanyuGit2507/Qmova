import {
  CreateEmailIdentityCommand,
  GetEmailIdentityCommand,
  type SESv2Client,
} from '@aws-sdk/client-sesv2';
import { brevoApi, hasBrevo } from './brevo';

/** A DNS record the business adds. `name` is the full name. */
export type DnsRecord = {
  type: string;
  name: string;
  value: string;
  found: boolean;
  /** Good to have. The domain works without it. */
  optional?: boolean;
};

export interface SendingDomain {
  ready: boolean;
  /** The service refused it for good: the records have to be set again. */
  failed?: boolean;
  records: DnsRecord[];
}

const isSet = (value?: string) => Boolean(value && value !== 'mock');
export const hasSes = (env: NodeJS.ProcessEnv = process.env) =>
  isSet(env.AWS_ACCESS_KEY_ID) && isSet(env.AWS_SECRET_ACCESS_KEY);

/** Where our Amazon mail lives; every part of the app has to agree on it. */
export const sesRegion = () => process.env.AWS_REGION || 'af-south-1';

/** Whether some mail service of ours can send for a customer's domain. */
export const canSendForDomains = () => hasSes() || hasBrevo();

const gone = (err: unknown) =>
  (err as { name?: string }).name === 'NotFoundException';

async function sesDomain(
  ses: SESv2Client,
  domain: string,
): Promise<SendingDomain> {
  const get = () =>
    ses.send(new GetEmailIdentityCommand({ EmailIdentity: domain }));
  const identity = await get().catch(async (err: unknown) => {
    if (!gone(err)) throw err;
    await ses.send(
      new CreateEmailIdentityCommand({
        EmailIdentity: domain,
        DkimSigningAttributes: { NextSigningKeyLength: 'RSA_2048_BIT' },
      }),
    );
    return get();
  });
  const dkim = identity.DkimAttributes;
  const ready = dkim?.Status === 'SUCCESS';
  return {
    ready,
    failed: dkim?.Status === 'FAILED',
    records: (dkim?.Tokens ?? []).map((token) => ({
      type: 'CNAME',
      name: `${token}._domainkey.${domain}`,
      value: `${token}.dkim.amazonses.com`,
      found: ready,
    })),
  };
}

interface BrevoRecord {
  type: string;
  value: string;
  host_name: string;
  status: boolean;
}
interface BrevoDomain {
  authenticated?: boolean;
  dns_records?: Record<string, BrevoRecord | null | undefined>;
}

async function brevoDomain(domain: string): Promise<SendingDomain> {
  const path = `/senders/domains/${encodeURIComponent(domain)}`;
  let res = await brevoApi<BrevoDomain>('GET', path);
  if (res.status === 404 || res.status === 400) {
    const made = await brevoApi<BrevoDomain>('POST', '/senders/domains', {
      name: domain,
    });
    if (!made.ok) throw new Error(`Brevo ${made.status}: ${made.error}`);
    res = await brevoApi<BrevoDomain>('GET', path);
  } else if (res.ok && !res.data?.authenticated) {
    // Brevo looks at the records only when asked to.
    await brevoApi('PUT', `${path}/authenticate`);
    res = await brevoApi<BrevoDomain>('GET', path);
  }
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${res.error}`);
  return {
    ready: res.data?.authenticated === true,
    records: Object.entries(res.data?.dns_records ?? {}).flatMap(([key, r]) =>
      r?.value
        ? [
            {
              type: r.type,
              name:
                !r.host_name || r.host_name === '@'
                  ? domain
                  : `${r.host_name}.${domain}`,
              value: r.value,
              found: Boolean(r.status),
              optional: key.startsWith('dmarc'),
            },
          ]
        : [],
    ),
  };
}

/** Registers the domain with our mail service, or looks how far it is. */
export const sendingDomain = (ses: SESv2Client, domain: string) =>
  hasSes() ? sesDomain(ses, domain) : brevoDomain(domain);

/** Mailboxes anyone can have. Their owners do not let us send for them. */
const FREE_MAIL =
  /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|pm|gmx|zoho|zohomail|mail|yandex|rediffmail|webmail|mweb|telkomsa|vodamail|absamail)\.[a-z.]+$/;

export const isFreeMail = (domain: string) => FREE_MAIL.test(domain);
