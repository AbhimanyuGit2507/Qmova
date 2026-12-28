import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { REPEATS, waitAlertErrors, type WaitAlert } from '@/lib/wait-alert';
import PhoneInput from '../PhoneInput';
import { Button, Field, Input, Select, SelectItem } from '../ui';

/** When someone has waited too long, and who gets a message about it. */
export function WaitAlertFields({ value, onChange }: { value: WaitAlert; onChange: (next: WaitAlert) => void }) {
  const [phone, setPhone] = useState('');
  const { data: users } = useQuery<AnyFixMe[] | null>({
    queryKey: ['users'],
    queryFn: () => fetchApi('/users'),
    staleTime: 60_000,
  });
  const team = (users ?? []).filter((u) => u.phone && !value.phones.includes(u.phone));
  const nameOf = (p: string) => (users ?? []).find((u) => u.phone === p)?.name;
  const errors = waitAlertErrors(value);
  const add = (p: string) => {
    if (p && !value.phones.includes(p)) onChange({ ...value, phones: [...value.phones, p] });
    setPhone('');
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Mark as a long wait after (minutes)"
          hint="The ticket gets an amber label on the Service Desk."
          error={errors.warnAfter}
        >
          <Input
            inputMode="numeric"
            value={value.warnAfter}
            onChange={(e) => onChange({ ...value, warnAfter: e.target.value })}
          />
        </Field>
        <Field
          label="Alert the team after (minutes)"
          hint="The label turns red and everyone signed in at the branch gets a notice."
          error={errors.alertAfter}
        >
          <Input
            inputMode="numeric"
            value={value.alertAfter}
            onChange={(e) => onChange({ ...value, alertAfter: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Tell the team again while they still wait" hint="At most five times for one customer.">
        <Select value={value.repeatMins} onValueChange={(v) => onChange({ ...value, repeatMins: v ?? '' })} className="w-52">
          {REPEATS.map((m) => (
            <SelectItem key={m} value={m}>
              {m ? `Every ${m} minutes` : 'No, once is enough'}
            </SelectItem>
          ))}
        </Select>
      </Field>
      <div className="space-y-2">
        <p className="text-sm font-medium text-on-surface">Also send a WhatsApp to (optional)</p>
        {value.phones.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {value.phones.map((p) => (
              <li
                key={p}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-card pl-3 text-sm text-on-surface"
              >
                {nameOf(p) ? `${nameOf(p)}, ${p}` : p}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${p}`}
                  onClick={() => onChange({ ...value, phones: value.phones.filter((x) => x !== p) })}
                >
                  <X className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex max-w-md items-center gap-2">
          <PhoneInput value={phone} onChange={setPhone} placeholder="Phone number" />
          <Button type="button" variant="outline" disabled={phone.length < 8} onClick={() => add(phone)}>
            Add
          </Button>
        </div>
        {team.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {team.map((u) => (
              <Button key={u.id} type="button" variant="secondary" size="sm" onClick={() => add(u.phone)}>
                Add {u.name || u.email}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
