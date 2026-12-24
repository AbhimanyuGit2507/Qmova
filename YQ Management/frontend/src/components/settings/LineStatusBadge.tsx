import { Badge } from '@/components/ui';

/** Whether customers can join this line, in words. */
export function LineStatusBadge({ status }: { status: string }) {
  if (status === 'ACTIVE') return <Badge tone="success" dot size="sm">Open</Badge>;
  if (status === 'CLOSED') return <Badge tone="neutral" size="sm">Closed</Badge>;
  return <Badge tone="warning" dot size="sm">Paused</Badge>;
}
