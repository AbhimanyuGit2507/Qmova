import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button, ConfirmDialog, Input, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';
import type { TabProps } from './SeatingEditor';

/** The couple look after their own guest list, without an account. */
export function HostLink({ list, send, busy }: TabProps) {
  const [copied, setCopied] = useState(false);
  const [stopping, setStopping] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(list.hostUrl!);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Not copied. Select the address and copy it by hand.');
    }
  };
  const turn = (on: boolean) =>
    send('/host-link', 'POST', { on })
      .then(() => setStopping(false))
      .catch(() => {});
  return (
    <SectionCard>
      <SectionCardHeader
        title="Let the hosts keep the list"
        description="Send the couple or the organiser this private link. They add people, move them and see the answers, without an account. They do not see your notes or settings."
      />
      <SectionCardBody className="space-y-3">
        {list.hostUrl ? (
          <>
            <div className="flex gap-2">
              <Input readOnly aria-label="Private link for the hosts" value={list.hostUrl} onFocus={(e) => e.currentTarget.select()} />
              <Button type="button" onClick={() => void copy()}>
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <p className="text-sm text-on-surface-variant">Anyone with this link can change the list, so send it only to them. It stops a few days after the event.</p>
            <Button type="button" variant="ghost" size="sm" className="-ml-3 text-danger" onClick={() => setStopping(true)}>
              Stop this link
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" loading={busy} onClick={() => void turn(true)}>
            Make a private link
          </Button>
        )}
        <ConfirmDialog open={stopping} title="Stop the private link?" confirmLabel="Stop the link" danger loading={busy} onClose={() => setStopping(false)} onConfirm={() => void turn(false)}>
          The hosts cannot open the list any more. You can make a new link at any time.
        </ConfirmDialog>
      </SectionCardBody>
    </SectionCard>
  );
}
