import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LinkPage } from '@/components/news/LinkPage';
import { Button, Spinner } from '@/components/ui';
import { fetchApi } from '@/lib/api';

interface AlertLink {
  label: string;
  business: string;
  off: boolean;
}

/** The link at the bottom of an alert email. Works without signing in. */
export default function StopAlertPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = typeof router.query.token === 'string' ? router.query.token : null;
  const path = `/team-alerts/stop/${encodeURIComponent(token ?? '')}`;
  const { data, isError } = useQuery<AlertLink | null>({
    queryKey: ['alert-link', token],
    queryFn: () => fetchApi(path, { expectedStatuses: [404] }),
    enabled: Boolean(token),
    retry: false,
  });
  const act = useMutation({
    mutationFn: (undo: boolean) => fetchApi<AlertLink>(undo ? `${path}/undo` : path, { method: 'POST' }),
    onSuccess: (res) => queryClient.setQueryData(['alert-link', token], res),
  });
  const all = (
    <Link href="/dashboard/settings/alerts" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
      See all your alerts
    </Link>
  );
  if (isError)
    return (
      <LinkPage title="Alerts">
        <h1 className="text-xl font-semibold">This link does not work any more.</h1>
        <p className="text-sm text-on-surface-variant">You can change your emails after you sign in.</p>
        {all}
      </LinkPage>
    );
  if (!data)
    return (
      <LinkPage title="Alerts">
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      </LinkPage>
    );
  const heading = data.off ? `“${data.label}” is off` : `Stop “${data.label}”?`;
  return (
    <LinkPage title={heading} business={data.business}>
      <h1 className="text-xl font-semibold leading-snug">{heading}</h1>
      <p className="text-sm text-on-surface-variant">
        {data.off ? 'You do not get this email any more. Your other alerts stay as they are.' : 'Your other alerts stay as they are.'}
      </p>
      <Button size="touch" block variant={data.off ? 'outline' : 'default'} loading={act.isPending} onClick={() => act.mutate(data.off)}>
        {data.off ? 'Turn it on again' : 'Yes, stop it'}
      </Button>
      {act.isError && (
        <p role="alert" className="text-sm text-danger">
          That did not work. Please try again.
        </p>
      )}
      {all}
    </LinkPage>
  );
}
