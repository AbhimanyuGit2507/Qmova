import type { GetStaticPaths, GetStaticProps } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import SiteShell from '@/components/landing/SiteShell';
import { GuideText } from '@/components/help/GuideText';
import { contactLink } from '@/config/site';
import { HELP_GUIDES, helpGuide, type HelpGuide } from '@/content/help/guides';

const STRONG = 'font-semibold text-[var(--ink)]';
const HEADING = 'title-face text-[23px] leading-[1.2] text-[var(--ink)]';

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 list-disc space-y-2 pl-5 text-[16.5px] leading-[1.65] text-[var(--ink-soft)]">
      {items.map((t) => (
        <li key={t}>
          <GuideText strong={STRONG}>{t}</GuideText>
        </li>
      ))}
    </ul>
  );
}

export default function HelpGuidePage({ guide }: { guide: HelpGuide }) {
  const related = (guide.related ?? []).map((id) => helpGuide(id)!);
  return (
    <SiteShell
      title={`${guide.title} | Qmova help`}
      description={guide.summary}
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'Help', url: '/help' },
        { name: guide.title, url: `/help/${guide.id}` },
      ]}
    >
      <div className="qi-ground-moon">
        <article className="qm-container pb-20 pt-28 lg:pt-32">
          <div className="mx-auto max-w-[68ch]">
            <Link href="/help" className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-[var(--ink-soft)] hover:underline">
              <ArrowLeft className="size-4" aria-hidden /> All guides
            </Link>
            <h1 className="title-face mt-4 text-[32px] leading-[1.1] text-[var(--ink)] sm:text-[42px]">{guide.title}</h1>
            <p className="mt-4 text-[18px] leading-[1.6] text-[var(--ink-soft)]">{guide.summary}</p>
            <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-[var(--ink-soft)]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4" aria-hidden /> About {guide.minutes} minutes
              </span>
              <span>
                {guide.plan
                  ? guide.plan === 'Enterprise'
                    ? 'On the Enterprise plan'
                    : `From the ${guide.plan} plan`
                  : 'On every plan'}
              </span>
            </p>

            {guide.before && (
              <section className="mt-10">
                <h2 className={HEADING}>Have this ready</h2>
                <Bullets items={guide.before} />
              </section>
            )}

            <section className="mt-10">
              <h2 className={HEADING}>What to do</h2>
              <ol className="mt-5 space-y-4">
                {guide.steps.map((step, i) => (
                  <li key={step} className="flex gap-4 text-[16.5px] leading-[1.65] text-[var(--ink-soft)]">
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-[14px] font-semibold text-white"
                      aria-hidden
                    >
                      {i + 1}
                    </span>
                    <span className="pt-0.5">
                      <GuideText strong={STRONG}>{step}</GuideText>
                    </span>
                  </li>
                ))}
              </ol>
              <Link href={guide.href} className="qm-btn qm-btn-primary mt-8 min-h-12">
                {guide.action}
              </Link>
            </section>

            <section className="mt-12 rounded-2xl border border-[var(--moon-200)] bg-white p-6">
              <h2 className={HEADING}>Check that it works</h2>
              {guide.test.map((t) => (
                <p key={t} className="mt-3 text-[16.5px] leading-[1.65] text-[var(--ink-soft)]">
                  <GuideText strong={STRONG}>{t}</GuideText>
                </p>
              ))}
            </section>

            {guide.problems && (
              <section className="mt-12">
                <h2 className={HEADING}>Good to know</h2>
                <dl className="mt-4 border-t border-[var(--moon-200)]">
                  {guide.problems.map(({ q, a }) => (
                    <div key={q} className="border-b border-[var(--moon-200)] py-5">
                      <dt className="text-[16.5px] font-semibold text-[var(--ink)]">{q}</dt>
                      <dd className="mt-1 text-[16px] leading-[1.65] text-[var(--ink-soft)]">
                        <GuideText strong={STRONG}>{a}</GuideText>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {related.length > 0 && (
              <section className="mt-12">
                <h2 className={HEADING}>Next</h2>
                <ul className="mt-3">
                  {related.map((g) => (
                    <li key={g.id}>
                      <Link
                        href={`/help/${g.id}`}
                        className="inline-flex min-h-11 items-center gap-2 text-[16.5px] font-medium text-[var(--ink)] hover:underline"
                      >
                        {g.title} <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="mt-12 text-[15.5px] text-[var(--ink-soft)]">
              Still stuck?{' '}
              <a href={contactLink('support').href} className="qh-link">
                Write to us
              </a>{' '}
              and say what you see on your screen.
            </p>
          </div>
        </article>
      </div>
    </SiteShell>
  );
}

export const getStaticPaths: GetStaticPaths = () => ({
  paths: HELP_GUIDES.map(({ id }) => ({ params: { id } })),
  fallback: false,
});

export const getStaticProps: GetStaticProps = ({ params }) => {
  const guide = helpGuide(String(params?.id));
  return guide ? { props: { guide } } : { notFound: true };
};
