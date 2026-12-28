import { DEFAULT_PLAN_CATALOG, newsProblems, newsTemplates } from '@yq/shared';
import { cleanAudience } from '../audience';
import { cleanBlocks } from '../blocks';
import { cleanEmail, mask } from '../contacts.service';
import { platformAudience } from '../campaigns.service';
import { renderNews } from '../news-email';
import { allTooBad, tooBad } from '../news-events.service';
import { sendProblem } from '../news-mailer';
import { roomFor } from '../news-worker';
import { tenantLook } from '../../email/tenant-look';

const account = {
  pretend: false,
  production: true,
  enabled: true,
  standing: 'HEALTHY',
  perDay: 50_000,
  usedToday: 0,
  perSecond: 14,
};

describe('how much news goes out', () => {
  it('uses half the speed at most, so codes and tickets go first', () => {
    expect(roomFor(account, 0, 70)).toEqual({ count: 315, perSecond: 7 });
    expect(roomFor({ ...account, perSecond: 1 }, 0, 70).perSecond).toBe(1);
  });

  it('stops at its share of the day and before the day is full', () => {
    const small = { ...account, perDay: 1000 };
    expect(roomFor(small, 700, 70).count).toBe(0);
    expect(roomFor(small, 690, 70).count).toBe(10);
    expect(roomFor({ ...small, usedToday: 960 }, 0, 70).count).toBe(0);
  });
});

describe('when a business is paused', () => {
  it('is a little above what Amazon asks for, not after one bad address', () => {
    expect(tooBad({ sent: 20, bounced: 2, complained: 1 })).toBeNull();
    expect(tooBad({ sent: 1000, bounced: 20, complained: 1 })).toBeNull();
    expect(tooBad({ sent: 60, bounced: 5, complained: 0 })).toContain(
      '5 of 60',
    );
    expect(tooBad({ sent: 500, bounced: 0, complained: 2 })).toContain('spam');
  });

  it('is judged for everybody only with enough emails in a day', () => {
    expect(allTooBad({ sent: 100, bounced: 50, complained: 9 })).toBeNull();
    expect(allTooBad({ sent: 1000, bounced: 41, complained: 0 })).toBeTruthy();
    expect(allTooBad({ sent: 1000, bounced: 5, complained: 3 })).toBeTruthy();
  });
});

describe('what went wrong at Amazon', () => {
  const problem = (name: string, status?: number) =>
    sendProblem(
      Object.assign(new Error(name), {
        name,
        $metadata: { httpStatusCode: status },
      }),
    );
  it('tries again only when nothing can have been sent', () => {
    expect(problem('TooManyRequestsException', 429)).toMatchObject({
      retry: 'later',
    });
    expect(problem('SendingPausedException', 400)).toMatchObject({
      retry: 'later',
      stop: true,
    });
    expect(problem('MessageRejected', 400)).toMatchObject({ retry: 'never' });
    // The connection broke: it may have gone out.
    expect(problem('TimeoutError').error).toContain('No answer');
    expect(problem('TimeoutError').retry).toBe('never');
  });
});

describe('the email', () => {
  const look = {
    look: { ...tenantLook(null, { name: 'Zen & Co' }), address: '1 Long St' },
    reason: 'You agreed.',
  };
  const render = (blocks: unknown[], name: string | null = 'Thandi Mokoena') =>
    renderNews(
      {
        subject: 'Hi {{first_name}}\n from {{ business }}',
        preheader: '',
        blocks: cleanBlocks(blocks),
      },
      look,
      { name, stopUrl: 'https://x.test/news/abc' },
    );

  it('fills in names, and says "there" to people without one', () => {
    expect(render([]).subject).toBe('Hi Thandi from Zen & Co');
    expect(render([], null).subject).toBe('Hi there from Zen & Co');
  });

  it('never lets anybody write code into an inbox', () => {
    const mail = render(
      [
        { type: 'heading', text: '<script>alert(1)</script>' },
        { type: 'text', text: 'Hi {{first_name}}\n\n<b>x</b>' },
        { type: 'button', text: '"><img>', url: 'javascript:alert(1)' },
        { type: 'image', url: 'https://x.test/a.png" onerror="x', alt: '"' },
      ],
      '<i>Eve</i>',
    );
    for (const bad of ['<script>', '<b>', '<i>', 'javascript:', '" onerror='])
      expect(mail.html).not.toContain(bad);
  });

  it('always says who wrote it and how to stop it', () => {
    const mail = render([{ type: 'text', text: 'Hello' }]);
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain('1 Long St');
      expect(part).toContain('https://x.test/news/abc');
      expect(part).toContain('You agreed.');
    }
    expect(mail.html).toContain('ses:no-track');
  });

  it('refuses parts it does not know', () => {
    expect(() => cleanBlocks([{ type: 'html', html: '<x>' }])).toThrow();
    expect(() => cleanBlocks('x')).toThrow();
    expect(() => cleanBlocks(Array(31).fill({ type: 'divider' }))).toThrow();
    expect(cleanBlocks([{ type: 'divider', extra: 1 }])).toEqual([
      { type: 'divider' },
    ]);
  });
});

describe('small rules', () => {
  it('cleans addresses and hides them on the open page', () => {
    expect(cleanEmail(' A@B.co ')).toBe('a@b.co');
    for (const bad of ['x', 'a@b', '', null, 'a@b.co\nbcc: x@y.co'])
      expect(cleanEmail(bad)).toBeNull();
    expect(mask('thandi@example.com')).toBe('th***@example.com');
  });

  it('keeps only choices it knows', () => {
    expect(
      cleanAudience({
        seenWithinDays: '30',
        minVisits: -1,
        x: 1,
        vipOnly: 'y',
      }),
    ).toEqual({ seenWithinDays: 30 });
    expect(platformAudience({ to: 'EVERYBODY' })).toBe('OWNERS');
  });

  it('has templates that only miss the business’s own words', () => {
    for (const t of newsTemplates('https://zen.qmova.test'))
      // Ready to go, once the text that says "write here" is gone.
      if (t.id === 'miss-you') expect(newsProblems(t)).toEqual([]);
      else if (t.id !== 'blank')
        expect(newsProblems(t)).toEqual([
          'Write your own words where the example text is.',
        ]);
    expect(
      newsProblems({ subject: 'Hi {{surname}}', blocks: [] }).join(' '),
    ).toContain('{{surname}}');
  });

  it('is in Growth and up, and on trial', () => {
    const has = DEFAULT_PLAN_CATALOG.filter(
      (p) => (p.features as Record<string, unknown>).emailMarketing,
    ).map((p) => p.type);
    expect(has).toEqual(['TRIAL', 'GROWTH', 'PLUS', 'ENTERPRISE']);
  });
});
