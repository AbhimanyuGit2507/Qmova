import { useState } from 'react';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LinkPage } from '@/components/news/LinkPage';
import { Button, Spinner } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { tr, useLanguage } from '@/lib/i18n';

interface LinkInfo {
  kind: 'stop' | 'confirm';
  business: string;
  color?: string;
  logoUrl: string | null;
  email: string;
  status: string;
}

/**
 * Confirms or stops news from a business. Opening the page changes nothing,
 * because mail programs open links by themselves; the button does.
 */
export default function NewsLinkPage() {
  useLanguage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = typeof router.query.token === 'string' ? router.query.token : null;
  const path = `/email-news/link/${encodeURIComponent(token ?? '')}`;
  const [thanked, setThanked] = useState(false);
  const { data, isError, error, refetch } = useQuery<LinkInfo | null>({
    queryKey: ['news-link', token],
    queryFn: () => fetchApi(path, { expectedStatuses: [404] }),
    enabled: Boolean(token),
    retry: false,
  });
  const act = useMutation({
    mutationFn: (undo: boolean) => fetchApi<LinkInfo>(undo ? `${path}/undo` : path, { method: 'POST' }),
    onSuccess: (res) => queryClient.setQueryData(['news-link', token], res),
  });
  const why = useMutation({
    mutationFn: (reason: string) => fetchApi(`${path}/reason`, { method: 'POST', body: JSON.stringify({ reason }) }),
    onSettled: () => setThanked(true),
  });

  if (isError) {
    const gone = (error as { status?: number }).status === 404;
    return (
      <LinkPage title={tr('Email news')}>
        <h1 className="text-xl font-semibold">{gone ? tr('This link does not work any more.') : tr('That did not work. Please try again.')}</h1>
        {!gone && (
          <Button size="touch" onClick={() => void refetch()}>
            {tr('Try again')}
          </Button>
        )}
      </LinkPage>
    );
  }
  if (!data)
    return (
      <LinkPage title={tr('Email news')}>
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      </LinkPage>
    );

  const name = { name: data.business };
  const gets = data.status === 'SUBSCRIBED';
  const asks = data.kind === 'confirm' ? data.status === 'PENDING' : gets || data.status === 'PENDING';
  const heading = asks
    ? data.kind === 'confirm'
      ? tr('Do you want news from {name}?', name)
      : tr('Stop news from {name}?', name)
    : gets
      ? tr('You get news from {name}.', name)
      : tr('You do not get news from {name} any more.', name);
  return (
    <LinkPage title={heading} {...data}>
      <h1 className="text-xl font-semibold leading-snug">{heading}</h1>
      <p className="text-sm text-on-surface-variant">
        {data.email}
        {data.kind === 'stop' && <span className="block">{tr('Your tickets and reminders still arrive.')}</span>}
      </p>
      {asks && (
        <Button size="touch" block loading={act.isPending} onClick={() => act.mutate(false)}>
          {data.kind === 'confirm' ? tr('Yes, send me news') : tr('Yes, stop them')}
        </Button>
      )}
      {!asks && data.kind === 'stop' && data.status === 'UNSUBSCRIBED' && (
        <>
          {thanked ? (
            <p role="status" className="text-sm">
              {tr('Thank you for telling us.')}
            </p>
          ) : (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">{tr('Why did you stop? You do not have to say.')}</legend>
              {[tr('Too many emails'), tr('Not interesting for me'), tr('I never asked for this')].map((reason) => (
                <Button key={reason} variant="outline" size="touch" block disabled={why.isPending} onClick={() => why.mutate(reason)}>
                  {reason}
                </Button>
              ))}
            </fieldset>
          )}
          <Button variant="ghost" size="touch" block loading={act.isPending} onClick={() => act.mutate(true)}>
            {tr('That was a mistake, start again')}
          </Button>
        </>
      )}
      {act.isError && (
        <p role="alert" className="text-sm text-danger">
          {tr('That did not work. Please try again.')}
        </p>
      )}
    </LinkPage>
  );
}
