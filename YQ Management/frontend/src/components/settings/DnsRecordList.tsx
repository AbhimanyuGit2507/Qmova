import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui';

export interface DnsRecordRow {
  type: string;
  host: string;
  value: string;
  purpose?: string;
  optional?: boolean;
  /** Left out when we cannot tell. */
  found?: boolean;
}

function CopyValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value).then(
              () => toast.success('Copied'),
              () => toast.error('Could not copy. Select the text instead.'),
            );
          }}
          aria-label={`Copy ${label.toLowerCase()} ${value}`}
          className="-mx-2 inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left font-mono text-sm text-on-surface hover:bg-surface-container sm:min-h-9"
        >
          <span className="break-all">{value}</span>
          <Copy className="size-3.5 shrink-0 text-on-surface-variant" aria-hidden />
        </button>
      </dd>
    </div>
  );
}

/** The records an owner adds where they bought their domain, ready to copy. */
export function DnsRecordList({ records }: { records: DnsRecordRow[] }) {
  return (
    <ul className="divide-y divide-border rounded-xl border border-border">
      {records.map((r) => (
        <li key={`${r.type} ${r.host} ${r.value}`} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-on-surface">{r.type} record</span>
            {r.optional && <Badge size="sm">Optional</Badge>}
            {r.found === true && (
              <Badge size="sm" tone="success">
                <Check className="size-3" aria-hidden />
                Found
              </Badge>
            )}
            {r.found === false && (
              <Badge size="sm" tone="warning">
                Not found yet
              </Badge>
            )}
          </div>
          {r.purpose && <p className="text-xs text-on-surface-variant">{r.purpose}</p>}
          <dl className="grid gap-x-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <CopyValue label="Name" value={r.host} />
            <CopyValue label="Value" value={r.value} />
          </dl>
        </li>
      ))}
    </ul>
  );
}
