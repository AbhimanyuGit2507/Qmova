export type SenderMode = 'DEFAULT' | 'CUSTOM_EMAIL' | 'CUSTOM_DOMAIN' | 'CUSTOM_SMTP';

export interface MailServerForm {
  host: string;
  port: string;
  user: string;
  pass: string;
  secure: boolean;
  from: string;
}

/** What `GET /communication/email/settings` returns. */
export interface EmailSettings {
  senderMode: SenderMode;
  displayName: string;
  replyToEmail: string;
  customDomain: string | null;
  customFromEmail: string | null;
  sesVerificationStatus: string;
  dnsRecords: { type: string; name: string; value: string; found?: boolean; optional?: boolean }[];
  brandColor: string | null;
  logoUrl: string | null;
  footerAddress: string;
  isEmailPaused: boolean;
  bounceRate24h: number;
  hasSmtpConfig: boolean;
  mailServer: { host: string; port: number; user: string; secure: boolean; from: string } | null;
  /** Used while the business leaves its own fields empty. */
  fallback: { name: string; color: string; logoUrl: string | null; replyTo: string | null };
  platformSender: string;
  ownSenderAvailable: boolean;
  ownDomainAvailable: boolean;
  /** Why the last email could not come from their own address. */
  ownSenderError: string | null;
}
