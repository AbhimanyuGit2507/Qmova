import { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ChevronDown, Search } from 'lucide-react';
import AdminLayout from '@/components/AdminLayout';
import { GuideDetails } from '@/components/help/GuideDetails';
import { Badge, Button, Input, Notice, SectionCard, SectionCardBody, SectionCardHeader, Skeleton } from '@/components/ui';
import { HELP_GROUPS, HELP_GUIDES, searchGuides, type HelpGuide } from '@/content/help/guides';
import { ESSENTIALS, useSetupStatus, type SetupState } from '@/hooks/useSetupStatus';
import { fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';

/** The team can be skipped by somebody who works alone; the rest is needed. */
const CAN_SKIP = ['team', 'qr-poster'];

function StateBadge({ guide, state }: { guide: HelpGuide; state?: SetupState }) {
  if (state === 'on') return <Badge tone="success" size="sm">On</Badge>;
  if (state === 'locked') {
    return <Badge tone="neutral" size="sm">{guide.plan === 'Enterprise' ? 'Enterprise plan' : `From ${guide.plan ?? 'Growth'}`}</Badge>;
  }
  if (state === 'off') return <Badge tone="neutral" size="sm">Not set up</Badge>;
  return null;
}

function GuideRow({
  guide,
  open,
  onToggle,
  lead,
  aside,
  children,
}: {
  guide: HelpGuide;
  open: boolean;
  onToggle: () => void;
  lead?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li id={guide.id} className="scroll-mt-24 border-b border-border last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left hover:bg-muted/60 sm:px-5"
      >
        {lead}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-on-surface">{guide.title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-on-surface-variant">{guide.summary}</span>
        </span>
        {aside}
        <ChevronDown className={cn('size-4 shrink-0 text-on-surface-variant transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className={cn('px-4 pb-5 pt-1 sm:px-5', lead && 'sm:pl-14')}>
          <GuideDetails guide={guide}>{children}</GuideDetails>
        </div>
      )}
    </li>
  );
}

export default function SetupGuide() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  // Undefined: nothing pressed yet, so the page opens at the first open step.
  const [picked, setPicked] = useState<string | null | undefined>();

  const { data: tenant } = useQuery<AnyFixMe>({ queryKey: ['tenant', 'me'], queryFn: () => fetchApi('/tenant/me') });
  const setup = useSetupStatus(tenant);

  const skip = useMutation({
    mutationFn: async (id: string) => {
      const fresh: AnyFixMe = await fetchApi('/tenant/me');
      const saved = fresh?.customerExperience ?? {};
      return fetchApi(`/tenant/${fresh.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          customerExperience: {
            ...saved,
            completedSetupSteps: [...new Set([...(saved.completedSetupSteps ?? []), id])],
          },
        }),
      });
    },
    onSuccess: () => {
      setPicked(undefined);
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  const linked = typeof router.query.guide === 'string' ? router.query.guide : undefined;
  const nextStep = setup.isReady ? ESSENTIALS.find((g) => !setup.isDone(g.id))?.id : undefined;
  const open = picked === undefined ? (linked ?? nextStep) : picked;
  const toggle = (id: string) => setPicked(open === id ? null : id);

  const ready = setup.isReady && !nextStep;
  const typed = query.trim();
  const found = typed ? searchGuides(query) : [];
  const row = (guide: HelpGuide) => (
    <GuideRow
      key={guide.id}
      guide={guide}
      open={open === guide.id}
      onToggle={() => toggle(guide.id)}
      aside={<StateBadge guide={guide} state={setup.states[guide.id]} />}
    />
  );

  return (
    <AdminLayout pageTitle="Setup guide" pageSubtitle="Get ready to open, then switch on what you need">
      <Head>
        <title>Setup guide | Qmova</title>
      </Head>
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <h1 className="sr-only">Setup guide</h1>

        {setup.isError && (
          <Notice
            tone="danger"
            title="We could not check what is set up"
            action={
              <Button type="button" size="sm" variant="outline" onClick={() => setup.refetch()}>
                Try again
              </Button>
            }
          >
            You can still read the guides.
          </Notice>
        )}

        <SectionCard>
          <SectionCardHeader
            title={ready ? 'You are ready to open' : 'Get ready to open'}
            description={
              ready
                ? 'Everything your first customer needs is in place.'
                : 'Five things to do before your first customer. We tick them off when they work.'
            }
            actions={
              setup.isReady ? (
                <span className="text-sm font-semibold tabular-nums text-on-surface">
                  {setup.doneCount} of {ESSENTIALS.length} done
                </span>
              ) : undefined
            }
          />
          {setup.isLoading ? (
            <SectionCardBody className="space-y-3">
              {ESSENTIALS.map((g) => (
                <Skeleton key={g.id} className="h-12 rounded-lg" />
              ))}
            </SectionCardBody>
          ) : (
            <ul>
              {ESSENTIALS.map((guide, i) => {
                const done = setup.isDone(guide.id);
                return (
                  <GuideRow
                    key={guide.id}
                    guide={guide}
                    open={open === guide.id}
                    onToggle={() => toggle(guide.id)}
                    lead={
                      <span
                        className={cn(
                          'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold',
                          done ? 'border-success bg-success text-white' : 'border-border text-on-surface-variant',
                        )}
                      >
                        {done ? <Check className="size-4" aria-label="Done" /> : i + 1}
                      </span>
                    }
                  >
                    {!done && setup.isReady && CAN_SKIP.includes(guide.id) && (
                      <Button type="button" variant="ghost" loading={skip.isPending} onClick={() => skip.mutate(guide.id)}>
                        I do not need this
                      </Button>
                    )}
                  </GuideRow>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <section className="space-y-4" aria-labelledby="more-features">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="more-features" className="text-base font-semibold text-on-surface">
                Switch on more
              </h2>
              <p className="text-sm text-on-surface-variant">You do not need all of this. Pick what helps your business.</p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant" aria-hidden />
              <Input
                type="search"
                aria-label="Search the guides"
                placeholder="Search, for example deposit"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          {typed ? (
            found.length ? (
              <SectionCard>
                <ul aria-live="polite">{found.map(row)}</ul>
              </SectionCard>
            ) : (
              <p className="py-6 text-sm text-on-surface-variant" aria-live="polite">
                No guide about “{typed}”. Try another word, or ask Copilot at the top of the page.
              </p>
            )
          ) : (
            HELP_GROUPS.filter((g) => g.id !== 'start').map((group) => (
              <SectionCard key={group.id}>
                <SectionCardHeader title={group.title} description={group.lede} />
                <ul>{HELP_GUIDES.filter((g) => g.group === group.id).map(row)}</ul>
              </SectionCard>
            ))
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
