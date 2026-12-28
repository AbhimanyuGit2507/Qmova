import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import AdminLayout from '@/components/AdminLayout';
import { useAuth } from '@/components/AuthContext';
import { CampaignEditor } from '@/components/news/CampaignEditor';
import { CampaignList } from '@/components/news/CampaignList';
import { JoiningTab } from '@/components/news/JoiningTab';
import { PeopleTab } from '@/components/news/PeopleTab';
import type { NewsOverview } from '@/components/news/types';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { MetricTile, Notice, PageHeader, Spinner, Tabs, buttonVariants } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { canAccessPath } from '@/lib/navigation';

const BASE = '/email-news/campaigns';
const TABS = ['emails', 'people', 'joining'] as const;
type Tab = (typeof TABS)[number];

export default function EmailNewsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const one = (v: unknown) => (typeof v === 'string' ? v : null);
  const email = one(router.query.email);
  const tab = TABS.find((t) => t === router.query.tab) ?? 'emails';
  const go = (query: Record<string, string>) => void router.push({ pathname: router.pathname, query }, undefined, { shallow: true });
  const { data, error, refetch, isFetching } = useQuery<NewsOverview | null>({
    queryKey: ['news', 'overview'],
    queryFn: () => fetchApi('/email-news', { expectedStatuses: [403] }),
    enabled: Boolean(user),
    retry: false,
  });

  const body = () => {
    if (error) {
      return (error as { status?: number }).status === 403 ? (
        <Notice tone="info" title="You cannot open this page">
          {(error as Error).message}
        </Notice>
      ) : (
        <LoadProblem what="email news" onRetry={() => void refetch()} retrying={isFetching} />
      );
    }
    if (!data)
      return (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      );
    const { allowance, settings, people, record } = data;
    if (email)
      return (
        <CampaignEditor
          key={email}
          base={BASE}
          id={email}
          bookingLink={data.bookingLink}
          onClose={(next) => go(next ? { email: next } : {})}
        />
      );
    const stopped = settings.status !== 'ACTIVE';
    return (
      <div className="space-y-5">
        {!allowance.inPlan && (
          <Notice
            tone="info"
            title="Email news is part of the Growth plan and up"
            action={
              canAccessPath(user, '/dashboard/settings/billing') ? (
                <Link href="/dashboard/settings/billing" className={buttonVariants({ size: 'sm' })}>
                  See plans
                </Link>
              ) : undefined
            }
          >
            Customers sign up when they book, and you write to them when you have something to tell.
          </Notice>
        )}
        {stopped && (
          <Notice tone="danger" title="Your email news is paused">
            {settings.statusReason} Tickets, reminders and codes still go out. Contact support to start again.
          </Notice>
        )}
        {allowance.inPlan && !stopped && !data.open && (
          <Notice tone="info" title="Sending is not open yet">
            You can build your list and write your emails already. We tell you when you can send them.
          </Notice>
        )}
        {allowance.inPlan && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Get your news" value={(people.SUBSCRIBED ?? 0).toLocaleString()} sublabel={people.PENDING ? `${people.PENDING} still to confirm` : 'people'} />
            <MetricTile label="Left this month" value={allowance.left.toLocaleString()} sublabel={`of ${allowance.perMonth.toLocaleString()} emails`} />
            <MetricTile label="Sent in 30 days" value={record.sent.toLocaleString()} sublabel="emails" />
            <MetricTile
              label="Came back"
              value={record.bounced.toLocaleString()}
              sublabel={record.complained ? `${record.complained} marked as spam` : 'addresses that do not work'}
            />
          </div>
        )}
        <Tabs<Tab>
          value={tab}
          onChange={(t) => go(t === 'emails' ? {} : { tab: t })}
          items={[
            { id: 'emails', label: 'Emails' },
            { id: 'people', label: 'People' },
            { id: 'joining', label: 'Joining' },
          ]}
        />
        {tab === 'emails' && <CampaignList base={BASE} canCreate={allowance.inPlan} onOpen={(id) => go({ email: id })} />}
        {tab === 'people' && <PeopleTab canChange={allowance.inPlan} />}
        {tab === 'joining' && <JoiningTab data={data} />}
      </div>
    );
  };

  return (
    <AdminLayout pageTitle="Email news">
      <Head>
        <title>Email news | Qmova</title>
      </Head>
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {!email && <PageHeader title="Email news" description="Write to customers who asked for it. Tickets and reminders are separate and always arrive." />}
        {body()}
      </div>
    </AdminLayout>
  );
}
