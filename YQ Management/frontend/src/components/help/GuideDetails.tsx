import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui';
import type { HelpGuide } from '@/content/help/guides';
import { GuideText } from './GuideText';

const STRONG = 'font-semibold text-on-surface';

/** The steps of one guide, inside the dashboard. */
export function GuideDetails({ guide, children }: { guide: HelpGuide; children?: React.ReactNode }) {
  const text = (t: string) => <GuideText strong={STRONG}>{t}</GuideText>;
  return (
    <div className="max-w-[72ch] space-y-4 text-sm leading-relaxed text-on-surface-variant">
      {guide.before && (
        <p>
          <span className="font-semibold text-on-surface">Have ready: </span>
          {guide.before.join(' ')}
        </p>
      )}
      <ol className="list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-on-surface">
        {guide.steps.map((s) => (
          <li key={s} className="pl-1">
            {text(s)}
          </li>
        ))}
      </ol>
      <div className="rounded-lg bg-muted px-4 py-3">
        <p className="font-semibold text-on-surface">Check that it works</p>
        {guide.test.map((t) => (
          <p key={t} className="mt-1">
            {text(t)}
          </p>
        ))}
      </div>
      {guide.problems && (
        <dl className="space-y-3">
          {guide.problems.map(({ q, a }) => (
            <div key={q}>
              <dt className="font-semibold text-on-surface">{q}</dt>
              <dd>{text(a)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="button" render={<Link href={guide.href} />} nativeButton={false}>
          {guide.action}
          <ArrowRight className="size-4" />
        </Button>
        {children}
      </div>
    </div>
  );
}
