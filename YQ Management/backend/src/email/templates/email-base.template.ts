import { getContrastForeground } from '@yq/shared';
import { publicSiteUrl } from '../../config/public-identity';
import { TenantBrandConfig } from './template-types';

export interface BaseEmailLayoutOptions {
  brand: TenantBrandConfig;
  preheader: string;
  title: string;
  bodyHtml: string;
  /** The small line at the bottom that says why this email came. */
  reason?: string;
}

/**
 * Escapes HTML characters to prevent XSS in email templates
 */
export function escapeHtml(str: string | undefined | null): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders a primary CTA button compatible with Outlook VML and modern clients
 */
export function renderEmailButton(options: {
  text: string;
  url: string;
  bgColor: string;
  textColor?: string;
  secondary?: boolean;
}): string {
  const bg = options.secondary ? '#f4f4f5' : options.bgColor;
  const text = options.secondary
    ? '#18181b'
    : options.textColor || getContrastForeground(options.bgColor);
  const border = options.secondary ? 'border: 1px solid #d4d4d8;' : '';

  return `
    <table border="0" cellspacing="0" cellpadding="0" style="margin: 20px 0;">
      <tr>
        <td align="center" style="border-radius: 8px; ${border} background-color: ${bg};">
          <!--[if mso]>
          <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${escapeHtml(options.url)}" style="height:44px;v-text-anchor:middle;width:240px;" arcsize="18%" stroke="f" fillcolor="${bg}">
            <w:anchorlock/>
            <center style="color:${text};font-family:sans-serif;font-size:15px;font-weight:bold;">${escapeHtml(options.text)}</center>
          </v:roundrect>
          <![endif]-->
          <!--[if !mso]><!-->
          <a href="${escapeHtml(options.url)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 28px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; font-weight: 600; color: ${text}; text-decoration: none; border-radius: 8px; text-align: center; mso-padding-alt: 0;">
            ${escapeHtml(options.text)}
          </a>
          <!--<![endif]-->
        </td>
      </tr>
    </table>
  `;
}

/**
 * Renders key-value row for metadata (e.g. Date, Time, Location)
 */
export function renderDetailRow(
  label: string,
  value: string,
  iconHtml?: string,
): string {
  return `
    <tr>
      <td style="padding: 10px 0; border-bottom: 1px solid #f0f0f2; vertical-align: top; width: 130px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: #71717a;">
        ${iconHtml ? `<span style="margin-right: 6px;">${iconHtml}</span>` : ''}${escapeHtml(label)}
      </td>
      <td style="padding: 10px 0 10px 16px; border-bottom: 1px solid #f0f0f2; vertical-align: top; font-size: 15px; font-weight: 500; color: #18181b;">
        ${value}
      </td>
    </tr>
  `;
}

/**
 * Renders an alert box (info, warning, or highlight)
 */
export function renderAlertBox(
  content: string,
  type: 'info' | 'warning' | 'success' = 'info',
): string {
  const styles = {
    info: { bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' },
    warning: { bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
    success: { bg: '#f0fdf4', border: '#bbf7d0', text: '#166534' },
  }[type];

  return `
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 20px 0; border-radius: 8px; background-color: ${styles.bg}; border-left: 4px solid ${styles.border};">
      <tr>
        <td style="padding: 14px 18px; font-size: 14px; line-height: 1.5; color: ${styles.text};">
          ${content}
        </td>
      </tr>
    </table>
  `;
}

/**
 * Master Bulletproof Email Layout
 */
export function renderBaseEmailLayout(options: BaseEmailLayoutOptions): string {
  const { brand, preheader, title, bodyHtml } = options;
  const brandColor = brand.brandColor;
  const logoUrl = brand.logoUrl;
  const displayName = brand.displayName || 'Qmova';
  const currentYear = new Date().getFullYear();

  const logoMarkup = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(displayName)}" width="140" style="max-height: 48px; width: auto; max-width: 180px; display: block; border: 0;" />`
    : `<div style="font-size: 24px; font-weight: 800; color: ${getContrastForeground(brandColor)}; letter-spacing: -0.5px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">${escapeHtml(displayName)}</div>`;

  const signature = [displayName, brand.footerAddress]
    .filter(Boolean)
    .map((part) => escapeHtml(part))
    .join(' &bull; ');

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="format-detection" content="telephone=no" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(title)}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, p, a { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
      .content-padding { padding: 24px 20px !important; }
      .header-padding { padding: 28px 20px !important; }
      .hero-title { font-size: 22px !important; line-height: 1.3 !important; }
      .mobile-full-width { width: 100% !important; display: block !important; }
    }
    @media (prefers-color-scheme: dark) {
      .email-bg { background-color: #0f172a !important; }
      .email-container { background-color: #1e293b !important; border-color: #334155 !important; }
      .card-box { background-color: #0f172a !important; border-color: #334155 !important; }
      .heading-text { color: #f8fafc !important; }
      .body-text { color: #cbd5e1 !important; }
      .subdued-text { color: #94a3b8 !important; }
      .border-line { border-color: #334155 !important; }
      .ticket-box { background-color: #0f172a !important; border-color: #334155 !important; }
    }
  </style>
</head>
<body class="email-bg" style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
  <!-- Hidden Preheader -->
  <div style="display: none; max-height: 0px; max-width: 0px; overflow: hidden; opacity: 0; font-size: 1px; line-height: 1px; color: #f8fafc;">
    ${escapeHtml(preheader)} &zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;
  </div>

  <table width="100%" border="0" cellspacing="0" cellpadding="0" class="email-bg" style="background-color: #f8fafc; padding: 36px 12px;">
    <tr>
      <td align="center">
        <!-- Main Email Card -->
        <table class="email-container" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; width: 100%; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 16px -2px rgba(0, 0, 0, 0.05);">
          
          <!-- Brand Header Banner -->
          <tr>
            <td class="header-padding" style="background-color: ${brandColor}; padding: 32px 36px; text-align: center;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center">
                    ${logoMarkup}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td class="content-padding" style="padding: 36px 36px 28px 36px;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Footer Signature & Legal -->
          <tr>
            <td style="padding: 0 36px 32px 36px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-top: 1px solid #e2e8f0; padding-top: 24px;">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.6; color: #94a3b8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                    <p style="margin: 0 0 6px 0; font-weight: 500; color: #64748b;">
                      ${signature}
                    </p>
                    <p style="margin: 0 0 8px 0;">
                      ${escapeHtml(options.reason ?? 'You get this email because of your visit or booking.')}
                    </p>
                    <p style="margin: 0; font-size: 11px;">
                      &copy; ${currentYear} ${escapeHtml(displayName)}.${brand.whiteLabel ? '' : ` Powered by <a href="${publicSiteUrl()}" target="_blank" style="color: #64748b; text-decoration: underline;">Qmova</a>.`} All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
