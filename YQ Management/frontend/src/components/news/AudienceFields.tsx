import { useQuery } from '@tanstack/react-query';
import type { NewsAudience } from '@yq/shared';
import { fetchApi } from '@/lib/api';
import { ServicePicker } from '../settings/ServicePicker';
import { SwitchRow } from '../settings/SwitchRow';
import { Field, Select, SelectItem } from '../ui';

type Named = { id: string; name: string };

const LAST_SEEN = [
  { id: 'any', label: 'It does not matter' },
  { id: 'in30', label: 'In the last month' },
  { id: 'in90', label: 'In the last 3 months' },
  { id: 'in365', label: 'In the last year' },
  { id: 'not30', label: 'Longer than a month ago' },
  { id: 'not90', label: 'Longer than 3 months ago' },
  { id: 'not180', label: 'Longer than 6 months ago' },
  { id: 'not365', label: 'Longer than a year ago' },
];

const seenId = (a: NewsAudience) =>
  a.seenWithinDays ? `in${a.seenWithinDays}` : a.notSeenForDays ? `not${a.notSeenForDays}` : 'any';

/** Who of the people that agreed gets this email. */
export function AudienceFields({ value, onChange }: { value: NewsAudience; onChange: (next: NewsAudience) => void }) {
  const { data: branches } = useQuery<Named[] | null>({ queryKey: ['locations'], queryFn: () => fetchApi('/location') });
  const { data: services } = useQuery<Named[] | null>({ queryKey: ['services'], queryFn: () => fetchApi('/service') });
  const { seenWithinDays, notSeenForDays, ...rest } = value;
  const seen = seenId({ seenWithinDays, notSeenForDays });
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Their last visit was">
          <Select
            value={LAST_SEEN.some((s) => s.id === seen) ? seen : 'any'}
            onValueChange={(v) => {
              const [, side, days] = /^(in|not)(\d+)$/.exec(v ?? '') ?? [];
              onChange({ ...rest, ...(side === 'in' ? { seenWithinDays: Number(days) } : side ? { notSeenForDays: Number(days) } : {}) });
            }}
          >
            {LAST_SEEN.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.label}
              </SelectItem>
            ))}
          </Select>
        </Field>
        <Field label="They came at least">
          <Select value={String(value.minVisits ?? 0)} onValueChange={(v) => onChange({ ...value, minVisits: Number(v) || undefined })}>
            <SelectItem value="0">It does not matter</SelectItem>
            {[2, 3, 5, 10].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n} times
              </SelectItem>
            ))}
          </Select>
        </Field>
      </div>
      {(branches?.length ?? 0) > 1 && (
        <ServicePicker
          label="They came to"
          hint="Leave empty for all branches."
          services={branches!}
          value={value.locationIds ?? []}
          onChange={(ids) => onChange({ ...value, locationIds: ids.length ? ids : undefined })}
        />
      )}
      {(services?.length ?? 0) > 1 && (
        <ServicePicker
          label="They came for"
          hint="Leave empty for all services."
          services={services!}
          value={value.serviceIds ?? []}
          onChange={(ids) => onChange({ ...value, serviceIds: ids.length ? ids : undefined })}
        />
      )}
      <SwitchRow
        label="Only VIP customers"
        checked={value.vipOnly === true}
        onChange={(on) => onChange({ ...value, vipOnly: on || undefined })}
      />
    </div>
  );
}
