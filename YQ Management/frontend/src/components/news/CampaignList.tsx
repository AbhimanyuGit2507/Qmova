import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { newsTemplates } from '@yq/shared';
import { ChevronRight, Mail, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { LoadProblem } from '../offline/LoadProblem';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogHeader,
  DialogTitle,
  EmptyState,
  SectionCard,
  SectionCardBody,
  Spinner,
} from '../ui';
import { CAMPAIGN_STATUS, share, when, type CampaignRow } from './types';

const TEMPLATES = newsTemplates('');

/** What a row says under its name. */
function about(c: CampaignRow): string {
  if (c.status === 'SCHEDULED' && c.scheduledAt) return `Goes out ${when(c.scheduledAt)}`;
  if (!c.stats || !c.startedAt) return c.subject || 'No subject yet';
  const { sent, clicked } = c.stats;
  return `${when(c.startedAt)}. ${sent.toLocaleString()} sent${sent ? `, ${share(clicked, sent) || '0%'} pressed a link` : ''}`;
}

export function CampaignList({ base, canCreate, onOpen }: { base: string; canCreate: boolean; onOpen: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [choosing, setChoosing] = useState(false);
  const { data, isError, refetch, isFetching } = useQuery<CampaignRow[] | null>({
    queryKey: ['news', base],
    queryFn: () => fetchApi(base),
    refetchInterval: (q) => (q.state.data?.some((c) => c.status === 'SENDING') ? 10_000 : false),
  });
  const create = useMutation({
    mutationFn: (template: string) => fetchApi<{ id: string }>(base, { method: 'POST', body: JSON.stringify({ template }) }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['news', base], exact: true });
      setChoosing(false);
      if (res) onOpen(res.id);
    },
    onError: (err: Error) => toast.error(err.message),
  });
  if (isError) return <LoadProblem what="your emails" onRetry={() => void refetch()} retrying={isFetching} />;
  const write = canCreate && (
    <Button type="button" onClick={() => setChoosing(true)}>
      <Plus className="size-4" />
      Write an email
    </Button>
  );
  return (
    <div className="space-y-4">
      {Boolean(data?.length) && <div className="flex justify-end">{write}</div>}
      <SectionCard>
        <SectionCardBody className="p-0">
          {!data ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : data.length === 0 ? (
            <EmptyState
              icon={<Mail />}
              title="No emails yet"
              description="Start from an example: an offer, holiday hours, or a friendly word to people who have not come for a while."
              action={write || undefined}
            />
          ) : (
            <ul className="divide-y divide-border">
              {data.map((c) => {
                const s = CAMPAIGN_STATUS[c.status];
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(c.id)}
                      className="flex min-h-16 w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-container-low"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-on-surface">{c.name}</span>
                        <span className="block truncate text-xs text-on-surface-variant">{about(c)}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge tone={s?.tone} size="sm">
                          {s?.label ?? c.status}
                        </Badge>
                        <ChevronRight className="size-4 text-outline" aria-hidden />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>
      <Dialog open={choosing} onOpenChange={setChoosing} size="lg" flush>
        <DialogHeader onClose={() => setChoosing(false)}>
          <DialogTitle>What do you want to tell?</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid gap-3 sm:grid-cols-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={create.isPending}
              onClick={() => create.mutate(t.id)}
              className="min-h-20 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-info-soft disabled:opacity-60"
            >
              <span className="block text-sm font-semibold text-on-surface">{t.label}</span>
              <span className="mt-0.5 block text-[0.8125rem] text-on-surface-variant">{t.hint}</span>
            </button>
          ))}
        </DialogBody>
      </Dialog>
    </div>
  );
}
