import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MailCheck, SquareCheck } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { SwitchRow } from '../settings/SwitchRow';
import { Button, Field, Input, Notice, SectionCard, SectionCardBody, SectionCardFooter, SectionCardHeader, Select, SelectItem } from '../ui';
import type { NewsOverview } from './types';

/** How customers sign up, and how often they hear from the business. */
export function JoiningTab({ data }: { data: NewsOverview }) {
  const queryClient = useQueryClient();
  const { settings, sender } = data;
  const [text, setText] = useState(settings.optInText ?? '');
  const save = useMutation({
    mutationFn: (patch: Partial<NewsOverview['settings']>) =>
      fetchApi<NewsOverview>('/email-news/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: (res) => {
      queryClient.setQueryData(['news', 'overview'], res);
      toast.success('Saved', { id: 'news-settings' });
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <div className="space-y-5">
      <SectionCard>
        <SectionCardHeader
          icon={<SquareCheck strokeWidth={1.75} />}
          title="Customers sign up by themselves"
          description="A box when they book, at the kiosk and on their ticket page. It is always empty until they tick it, as the law asks."
        />
        <SectionCardBody className="space-y-4">
          <SwitchRow label="Show the box" checked={settings.collect} onChange={(collect) => save.mutate({ collect })}>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate({ optInText: text.trim() || null });
              }}
            >
              <Field label="Words next to the box" hint="Say what they get and that they can stop. Leave empty to use ours.">
                <Input value={text} maxLength={300} placeholder={settings.optInText ? undefined : data.offerText} onChange={(e) => setText(e.target.value)} />
              </Field>
              {text.trim() !== (settings.optInText ?? '') && (
                <Button type="submit" size="sm" loading={save.isPending}>
                  Save the words
                </Button>
              )}
              <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-3.5 text-sm text-on-surface">
                <span className="mt-0.5 size-5 shrink-0 rounded border border-outline" aria-hidden />
                {text.trim() || data.offerText}
              </div>
            </form>
          </SwitchRow>
          <SwitchRow
            label="Ask them to confirm by email"
            hint="We send one email with a button. It keeps wrong addresses off your list, so more of your news arrives."
            checked={settings.confirmFirst}
            onChange={(confirmFirst) => save.mutate({ confirmFirst })}
          />
          <Field label="One person gets at most" hint="In seven days. Whoever got enough is left out by itself.">
            <Select className="w-44" value={String(settings.maxPerWeek)} onValueChange={(v) => v && save.mutate({ maxPerWeek: Number(v) })}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n === 1 ? '1 email' : `${n} emails`}
                </SelectItem>
              ))}
            </Select>
          </Field>
        </SectionCardBody>
      </SectionCard>
      <SectionCard>
        <SectionCardHeader icon={<MailCheck strokeWidth={1.75} />} title="What they see" />
        <SectionCardBody className="space-y-2 text-sm text-on-surface">
          <p>
            From: <strong className="font-medium">{sender.name}</strong> ({sender.fromEmail || sender.shared})
          </p>
          <p>Answers go to: {sender.replyTo || 'nobody yet'}</p>
          <p>At the bottom: {sender.address || 'no address yet'}</p>
          {(!sender.address || !sender.replyTo) && (
            <Notice tone="warning">
              {!sender.address ? 'Every email with news has to show where you are. ' : ''}
              {!sender.replyTo ? 'Without an address for answers, questions from customers are lost.' : ''}
            </Notice>
          )}
        </SectionCardBody>
        <SectionCardFooter hint="Your name, colours and address come from your email settings.">
          <Link href="/dashboard/settings/integrations?tab=email" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Email settings
          </Link>
        </SectionCardFooter>
      </SectionCard>
    </div>
  );
}
