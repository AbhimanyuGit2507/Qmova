import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { Button, Input } from '../ui';

interface Offer {
  show: boolean;
  text: string;
}

/** Whether this business asks customers about its news, and in which words. */
export function useNewsOffer(tenantId?: string | null) {
  const { data } = useQuery<Offer | null>({
    queryKey: ['news-offer', tenantId],
    queryFn: () => fetchApi(`/email-news/offer/${tenantId}`),
    enabled: Boolean(tenantId),
    staleTime: 5 * 60_000,
    retry: false,
  });
  return data?.show ? data.text : null;
}

/** Signs someone up with the ticket they just got. A booking never fails because of it. */
export async function joinNews(accessToken: string | undefined, source: 'BOOKING' | 'KIOSK', email?: string) {
  if (!accessToken) return;
  try {
    await fetchApi(`/email-news/join/${accessToken}`, {
      method: 'POST',
      body: JSON.stringify({ source, email: email || undefined }),
      // The page may be on its way to the payment or the ticket.
      keepalive: true,
    });
  } catch {
    // They can still sign up on their ticket page.
  }
}

/** Always empty at first: a box that is ticked already is not a yes. */
export function NewsBox({ text, checked, onChange }: { text: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-sm leading-relaxed text-on-surface">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
      <span>{text}</span>
    </label>
  );
}

/** On the ticket page, for people who did not choose yet. */
export function NewsJoinCard({ accessToken }: { accessToken?: string }) {
  const [agreed, setAgreed] = useState(false);
  const [email, setEmail] = useState('');
  const { data } = useQuery<(Offer & { email: string | null }) | null>({
    queryKey: ['news-offer', 'ticket', accessToken],
    queryFn: () => fetchApi(`/email-news/join/${accessToken}`),
    enabled: Boolean(accessToken),
    staleTime: Infinity,
    retry: false,
  });
  const join = useMutation({
    mutationFn: () =>
      fetchApi<{ confirm: boolean }>(`/email-news/join/${accessToken}`, {
        method: 'POST',
        body: JSON.stringify({ source: 'STATUS_PAGE', email: email.trim() || undefined }),
      }),
  });
  if (!data?.show) return null;
  if (join.isSuccess)
    return (
      <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-on-surface">
        {join.data?.confirm ? tr('Almost done: please confirm it in the email we just sent you.') : tr('You are on the list.')}
      </p>
    );
  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (agreed) join.mutate();
      }}
    >
      <NewsBox text={data.text} checked={agreed} onChange={setAgreed} />
      {agreed && (
        <>
          {data.email ? (
            <p className="text-sm text-on-surface-variant">{data.email}</p>
          ) : (
            <Input
              type="email"
              required
              inputMode="email"
              autoComplete="email"
              inputSize="touch"
              aria-label={tr('Email Address')}
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
          <Button type="submit" size="touch" block loading={join.isPending} style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}>
            {tr('Sign me up')}
          </Button>
        </>
      )}
      {join.isError && (
        <p role="alert" className="text-sm text-danger">
          {tr('That did not work. Please try again.')}
        </p>
      )}
    </form>
  );
}
