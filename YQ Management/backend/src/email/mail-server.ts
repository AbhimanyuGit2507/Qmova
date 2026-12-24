import * as dns from 'dns/promises';
import * as nodemailer from 'nodemailer';
import { WebhookUrlValidator } from '../webhooks/webhook-url-validator.service';

export interface MailServer {
  host: string;
  port: number;
  user: string;
  pass: string;
  secure?: boolean;
  from?: string;
}

const MAIL_PORTS = [25, 465, 587, 2525];
const addresses = new WebhookUrlValidator();

/**
 * Connects to a business's own mail server. The host is typed in by a customer
 * of ours, so it may only be a public mail server, never something inside our
 * own network. We connect to the address we checked.
 */
export async function connectMailServer(config: MailServer) {
  const port = Number(config.port) || 587;
  let host = config.host.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!MAIL_PORTS.includes(port)) {
      throw new Error(`Use one of these ports: ${MAIL_PORTS.join(', ')}.`);
    }
    const found = await dns.lookup(host, { all: true }).catch(() => null);
    if (
      !found?.length ||
      found.some((f) => addresses.isPrivateOrReservedIp(f.address))
    ) {
      throw new Error(`We could not find a mail server at ${config.host}.`);
    }
    host = found[0].address;
  }
  return nodemailer.createTransport({
    host,
    port,
    secure: config.secure ?? port === 465,
    auth: { user: config.user, pass: config.pass },
    tls: { servername: config.host.trim() },
    connectionTimeout: 8000,
  });
}

/** What the mail server said, in words the owner can act on. */
export function mailServerProblem(err: unknown): string {
  const e = err as { code?: string; message?: string };
  if (e?.code === 'EAUTH') {
    return 'The username or password was not accepted. Gmail and Outlook need an app password, not your normal one.';
  }
  if (
    e?.code === 'ETIMEDOUT' ||
    e?.code === 'ECONNECTION' ||
    e?.code === 'ESOCKET'
  ) {
    return 'We could not reach that mail server. Check the server name, the port and the secure connection switch.';
  }
  return e?.message || 'We could not connect to that mail server.';
}
