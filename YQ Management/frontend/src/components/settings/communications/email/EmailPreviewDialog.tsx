import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CUSTOMER_MESSAGES } from '@yq/shared';
import { fetchApi } from '@/lib/api';
import { Dialog, DialogBody, DialogDescription, DialogHeader, DialogTitle, Spinner, Tabs } from '@/components/ui';

const EMAILS = CUSTOMER_MESSAGES.map(({ event, label }) => ({ id: event, label }));

/** What customers get, with the saved name, logo and colour. */
export function EmailPreviewDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('APPOINTMENT_BOOKED');
  const { data, isLoading, isError } = useQuery({
    queryKey: ['communication', 'email', 'preview', email],
    queryFn: () =>
      fetchApi(`/notifications/email/preview?event=${email}`) as Promise<{ subject: string; html: string }>,
    enabled: open,
    staleTime: 0,
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()} size="xl" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>How your emails look</DialogTitle>
        <DialogDescription>{data ? `Subject: ${data.subject}` : 'With a made-up customer.'}</DialogDescription>
      </DialogHeader>
      <div className="overflow-x-auto border-b border-border bg-surface-container-low px-5 py-2.5">
        <Tabs variant="pills" aria-label="Which email" value={email} onChange={setEmail} items={EMAILS} />
      </div>
      <DialogBody className="bg-surface-container p-4">
        {isLoading ? (
          <div className="flex h-96 items-center justify-center">
            <Spinner />
          </div>
        ) : isError || !data?.html ? (
          <p className="py-16 text-center text-sm text-on-surface-variant">We could not load this email. Try again.</p>
        ) : (
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={data.html}
            className="h-[520px] w-full rounded-xl border border-border bg-white"
          />
        )}
      </DialogBody>
    </Dialog>
  );
}
