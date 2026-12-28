import { BadRequestException } from '@nestjs/common';
import { NEWS_LIMITS, type NewsBlock } from '@yq/shared';

const text = (v: unknown, max: number, what: string): string => {
  const s = typeof v === 'string' ? v : '';
  if (s.length > max)
    throw new BadRequestException(
      `${what} is too long (at most ${max} letters).`,
    );
  return s;
};

/** Only blocks we know, with only the fields we know. */
export function cleanBlocks(raw: unknown): NewsBlock[] {
  if (!Array.isArray(raw)) throw new BadRequestException('The email is empty.');
  if (raw.length > NEWS_LIMITS.blocks)
    throw new BadRequestException(
      `An email can have at most ${NEWS_LIMITS.blocks} parts.`,
    );
  return raw.map((b: Record<string, unknown>): NewsBlock => {
    switch (b?.type) {
      case 'heading':
        return {
          type: 'heading',
          text: text(b.text, NEWS_LIMITS.heading, 'A heading'),
        };
      case 'text':
        return { type: 'text', text: text(b.text, NEWS_LIMITS.text, 'A text') };
      case 'image':
        return {
          type: 'image',
          url: text(b.url, NEWS_LIMITS.url, 'A web address').trim(),
          alt: text(b.alt, NEWS_LIMITS.alt, 'The words for a picture'),
        };
      case 'button':
        return {
          type: 'button',
          text: text(b.text, NEWS_LIMITS.button, 'A button'),
          url: text(b.url, NEWS_LIMITS.url, 'A web address').trim(),
        };
      case 'divider':
        return { type: 'divider' };
      default:
        throw new BadRequestException('We do not know this part of the email.');
    }
  });
}
