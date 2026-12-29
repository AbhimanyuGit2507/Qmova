import * as React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { SETUP_LIMITS, type SetupService } from '@yq/shared';
import { Button, Field, Input, Notice, Textarea } from '@/components/ui';
import { formatMinorCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { QuestionList } from './QuestionList';
import { StageRow } from './StageRow';
import { blankStage, move, withoutStage, withStage } from './setup-edit';

interface Props {
  service: SetupService;
  currency: string;
  /** Shown in the phone. */
  active: boolean;
  problems: string[];
  canRemove: boolean;
  onActive: () => void;
  onChange: (service: SetupService) => void;
  onRemove: () => void;
  /** The step to show in the phone, or null for the service itself. */
  onShowStage: (index: number | null) => void;
}

const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[14.5px] text-[#0E1733]">
    <input type="checkbox" className="size-5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    {children}
  </label>
);

/** One service with its steps. */
export function ServiceCard({ service, currency, active, problems, canRemove, onActive, onChange, onRemove, onShowStage }: Props) {
  const [editing, setEditing] = React.useState(!service.name);
  const [openStage, setOpenStage] = React.useState<number | null>(null);
  const set = (patch: Partial<SetupService>) => onChange({ ...service, ...patch });

  const facts = [
    `${service.minutes} minutes`,
    service.price !== null && formatMinorCurrency(Math.round(service.price * 100), currency).replace(/\.00$/, ''),
    service.book && service.walkIn ? 'book or walk in' : service.book ? 'bookings only' : 'walk in only',
    service.spots > 1 && `${service.spots} at the same time`,
    service.party && 'asks how many are coming',
  ].filter(Boolean);

  return (
    <article
      aria-label={service.name || 'New service'}
      onFocusCapture={() => !active && onActive()}
      onClick={() => !active && onActive()}
      className={cn('rounded-[22px] border bg-white p-4 transition-colors sm:p-5', active ? 'border-[#0E1733]' : 'border-[#D5DCEC]')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="title-face text-[20px] leading-tight text-[#0E1733]">{service.name || 'New service'}</h3>
          {service.about && !editing && <p className="mt-1 text-[14.5px] text-[#45506E]">{service.about}</p>}
          <p className="mt-1.5 text-[14.5px] text-[#0E1733]">{facts.join(', ')}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-expanded={editing}
          onClick={() => {
            setEditing(!editing);
            onShowStage(null);
          }}
        >
          {editing ? 'Close' : (
            <>
              <Pencil className="size-4" aria-hidden /> Edit
            </>
          )}
        </Button>
      </div>

      {problems.length > 0 && (
        <Notice tone="danger" className="mt-3">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Notice>
      )}

      {editing && (
        <div className="mt-4 flex flex-col gap-4 rounded-2xl bg-[#F6F8FC] p-4">
          <Field label="Name customers see">
            <Input value={service.name} maxLength={SETUP_LIMITS.name} onChange={(e) => set({ name: e.target.value })} placeholder="Consultation" />
          </Field>
          <Field label="Short description">
            <Textarea rows={2} maxLength={SETUP_LIMITS.text} value={service.about} onChange={(e) => set({ about: e.target.value })} placeholder="See the doctor about anything that worries you." />
          </Field>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Minutes">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                value={service.minutes || ''}
                onChange={(e) => set({ minutes: Number(e.target.value) || 0 })}
                onBlur={() => service.minutes < 1 && set({ minutes: 30 })}
              />
            </Field>
            <Field label={`Price (${currency})`}>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={service.price ?? ''}
                onChange={(e) => set({ price: Number(e.target.value) > 0 ? Number(e.target.value) : null })}
                placeholder="No set price"
              />
            </Field>
            <Field label="Customers at once" className="col-span-2 sm:col-span-1">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                value={service.spots || ''}
                onChange={(e) => set({ spots: Math.min(500, Number(e.target.value) || 0) })}
                onBlur={() => service.spots < 1 && set({ spots: 1 })}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-6">
            <Check checked={service.book} onChange={(book) => set({ book })}>
              They can book a time
            </Check>
            <Check checked={service.walkIn} onChange={(walkIn) => set({ walkIn })}>
              They can walk in
            </Check>
            <Check checked={service.party} onChange={(party) => set({ party })}>
              Ask how many people are coming
            </Check>
          </div>
          <div>
            <h4 className="text-[15px] font-semibold text-[#0E1733]">Questions before the visit</h4>
            <p className="mb-3 text-[14px] text-[#45506E]">Name and phone number are always asked.</p>
            <QuestionList label={service.name || 'New service'} value={service.questions} onChange={(questions) => set({ questions })} />
          </div>
          {canRemove && (
            <Button type="button" variant="destructive-soft" size="lg" className="w-fit" onClick={onRemove}>
              <Trash2 className="size-4" aria-hidden /> Take out this service
            </Button>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-[#E9EEF9] pt-3">
        {service.stages.length === 0 ? (
          <p className="text-[14.5px] text-[#45506E]">One stop: customers arrive, you help them, and they are done.</p>
        ) : (
          <ol className="flex flex-col" aria-label={`Steps of ${service.name}`}>
            {service.stages.map((stage, i) => (
              <StageRow
                key={i}
                stage={stage}
                number={i + 1}
                last={i === service.stages.length - 1}
                others={service.stages.filter((s) => s !== stage).map((s) => s.name)}
                open={openStage === i}
                onToggle={() => {
                  setOpenStage(openStage === i ? null : i);
                  onShowStage(i);
                }}
                onChange={(next) => set({ stages: withStage(service.stages, i, next) })}
                onMove={(by) => {
                  set({ stages: move(service.stages, i, by) });
                  setOpenStage(i + by);
                  onShowStage(i + by);
                }}
                onRemove={() => {
                  set({ stages: withoutStage(service.stages, i) });
                  setOpenStage(null);
                  onShowStage(null);
                }}
              />
            ))}
          </ol>
        )}
        {service.stages.length < SETUP_LIMITS.stages && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="mt-2"
            onClick={() => {
              set({ stages: [...service.stages, blankStage()] });
              setOpenStage(service.stages.length);
              onShowStage(service.stages.length);
            }}
          >
            <Plus className="size-4" aria-hidden /> Add a step
          </Button>
        )}
      </div>
    </article>
  );
}
