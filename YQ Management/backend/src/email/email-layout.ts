import { publicSiteUrl } from '../config/public-identity';
import {
  escapeHtml,
  renderBaseEmailLayout,
  renderEmailButton,
} from './templates/email-base.template';
import type { TenantBrandConfig } from './templates/template-types';
import { DEFAULT_COLOR } from './tenant-look';

/** How Qmova looks in emails about a Qmova account. */
const qmovaBrand = (): TenantBrandConfig => ({
  displayName: 'Qmova',
  brandColor: DEFAULT_COLOR,
  logoUrl: `${publicSiteUrl()}/qmova-dark-logo.png`,
  whiteLabel: true,
});

/** One design for every email. `content` is HTML: escape what people typed. */
export function createBrandEmailLayout(options: {
  title: string;
  preheader?: string;
  content: string;
  /** The business the email comes from. Left out: Qmova itself. */
  brand?: TenantBrandConfig;
  /** The small line at the bottom that says why this email came. */
  reason?: string;
  /** HTML under the reason, such as a link to stop these emails. */
  footer?: string;
}): string {
  return renderBaseEmailLayout({
    brand: options.brand ?? qmovaBrand(),
    title: options.title,
    preheader: options.preheader || options.title,
    bodyHtml: options.content,
    reason:
      options.reason ??
      (options.brand
        ? undefined
        : 'You get this email because of your Qmova account.'),
    footerHtml: options.footer,
  });
}

/** A heading with paragraphs under it. Paragraphs are HTML. */
export function emailText(heading: string, ...paragraphs: string[]): string {
  return [
    `<h2 class="heading-text" style="margin: 0 0 12px; font-size: 22px; line-height: 1.3; font-weight: 700; color: #0E1733;">${escapeHtml(heading)}</h2>`,
    ...paragraphs.map(
      (p) =>
        `<p class="body-text" style="margin: 0 0 14px; font-size: 15px; line-height: 1.6; color: #334155;">${p}</p>`,
    ),
  ].join('\n');
}

/** A sign-in or confirmation code, large enough to copy from a phone. */
export function generateOtpBoxHtml(otp: string): string {
  return `<div class="card-box" style="margin: 20px 0; padding: 18px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #f8fafc; text-align: center;">
  <span class="heading-text" style="font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0E1733;">${otp}</span>
</div>`;
}

export function generateButtonHtml(text: string, url: string): string {
  return renderEmailButton({ text, url, bgColor: DEFAULT_COLOR });
}
