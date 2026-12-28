import { fillNewsWords, type NewsBlock, type NewsDraft } from '@yq/shared';
import {
  readableOnWhite,
  type TenantLook,
  brandOf,
} from '../email/tenant-look';
import {
  escapeHtml,
  renderBaseEmailLayout,
  renderEmailButton,
} from '../email/templates/email-base.template';

/** Everything that is the same for each person who gets one campaign. */
export interface NewsLook {
  look: TenantLook;
  /** Why someone gets this, before the links to stop. */
  reason: string;
}

export interface NewsMail {
  subject: string;
  html: string;
  text: string;
}

const FONT =
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

/** Empty lines start a new paragraph; other line ends stay line ends. */
const paragraphs = (text: string): string[] =>
  text
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

const web = (url: string) =>
  /^https?:\/\//i.test(url.trim()) ? url.trim() : '#';

function renderBlock(b: NewsBlock, look: TenantLook): string {
  switch (b.type) {
    case 'heading':
      return `<h2 class="heading-text" style="margin:0 0 14px;${FONT}font-size:22px;line-height:1.3;color:#18181b;">${escapeHtml(b.text)}</h2>`;
    case 'text':
      return paragraphs(b.text)
        .map(
          (p) =>
            `<p class="body-text" style="margin:0 0 16px;${FONT}font-size:16px;line-height:1.6;color:#334155;">${escapeHtml(p).replace(/\n/g, '<br />')}</p>`,
        )
        .join('');
    case 'image':
      return `<img src="${escapeHtml(web(b.url))}" alt="${escapeHtml(b.alt)}" width="508" style="display:block;width:100%;max-width:508px;height:auto;border:0;border-radius:8px;margin:0 0 18px;" />`;
    case 'button':
      return renderEmailButton({
        text: b.text,
        url: web(b.url),
        bgColor: look.color,
        textColor: look.onColor,
      });
    case 'divider':
      return `<div class="border-line" style="border-top:1px solid #e2e8f0;margin:8px 0 22px;font-size:0;line-height:0;">&nbsp;</div>`;
  }
}

/** One person's copy of a campaign. */
export function renderNews(
  draft: NewsDraft,
  { look, reason }: NewsLook,
  person: { name?: string | null; stopUrl: string },
): NewsMail {
  const fill = (t: string) =>
    fillNewsWords(t, { name: person.name, business: look.name });
  const blocks = draft.blocks.map((b): NewsBlock => {
    if (b.type === 'heading' || b.type === 'text' || b.type === 'button')
      return { ...b, text: fill(b.text) };
    return b;
  });
  const subject = fill(draft.subject).replace(/\s+/g, ' ').trim();
  const link = readableOnWhite(look.color);
  return {
    subject,
    html: renderBaseEmailLayout({
      brand: brandOf(look),
      title: subject,
      preheader: fill(draft.preheader ?? ''),
      bodyHtml: blocks.map((b) => renderBlock(b, look)).join('\n'),
      reason,
      // Not through the click counter: stopping must work whatever happens.
      footerHtml: `<a ses:no-track href="${escapeHtml(person.stopUrl)}" style="color:${link};text-decoration:underline;">Stop these emails</a>`,
    }),
    text: [
      ...blocks.flatMap((b) => {
        if (b.type === 'heading' || b.type === 'text') return [b.text.trim()];
        if (b.type === 'button') return [`${b.text}: ${b.url}`];
        return [];
      }),
      '--',
      [look.name, look.address].filter(Boolean).join(', '),
      reason,
      `Stop these emails: ${person.stopUrl}`,
    ].join('\n\n'),
  };
}
