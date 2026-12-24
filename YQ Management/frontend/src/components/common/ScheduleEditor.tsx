import React, { useState } from 'react';
import { Calendar as CalendarIcon, Copy, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { southAfricanHolidays, WEEK_DAYS, type Week, type WeekDay } from '@yq/shared';
import { Badge, Button, Input, Switch, Tabs } from '@/components/ui';
import { closesNextDay, openBlocks, readDay, suggestBreak, USUAL_DAY, type DayHours } from '@/lib/day-hours';
import { TimeField } from './TimeField';

const DAYS: WeekDay[] = [...WEEK_DAYS.slice(1), 'sunday'];
const nameOf = (day: string) => day.charAt(0).toUpperCase() + day.slice(1);

const holidayDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

function localIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface ScheduleEditorProps {
  schedule: Week;
  onChange: (schedule: Week) => void;
  exceptionDates: string[];
  onChangeExceptions: (dates: string[]) => void;
  /** Offers the public holidays of this country in one tap. */
  country?: 'ZA';
  /** These are the hours of one person, not of a place. */
  person?: boolean;
}

export function ScheduleEditor({
  schedule,
  onChange,
  exceptionDates,
  onChangeExceptions,
  country,
  person = false,
}: ScheduleEditorProps) {
  const [tab, setTab] = useState<'weekly' | 'exceptions'>('weekly');
  const closed = Array.from(new Set(exceptionDates)).sort();

  const setDay = (day: WeekDay, hours: DayHours | null) =>
    onChange({ ...schedule, [day]: hours ? openBlocks(hours) : [] });

  const copyToOpenDays = (from: WeekDay) => {
    const others = DAYS.filter((d) => d !== from && schedule[d].length > 0);
    onChange({ ...schedule, ...Object.fromEntries(others.map((d) => [d, schedule[from]])) });
    toast.success(
      others.length
        ? `The other open days now have the hours of ${nameOf(from)}.`
        : 'No other day is open yet.',
    );
  };

  return (
    <div className="flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-on-surface">
      <div className="border-b border-border bg-surface-container-low/60 px-3 pt-2.5">
        <Tabs
          value={tab}
          onChange={setTab}
          variant="underline"
          items={[
            { id: 'weekly', label: 'Every week' },
            {
              id: 'exceptions',
              label: person ? 'Days off' : 'Holidays and closed days',
              badge: closed.length > 0 && (
                <Badge tone="neutral" size="sm" className="tabular-nums">
                  {closed.length}
                </Badge>
              ),
            },
          ]}
        />
      </div>

      {tab === 'weekly' ? (
        <ul className="divide-y divide-border">
          {DAYS.map((day) => (
            <DayRow
              key={day}
              name={nameOf(day)}
              hours={readDay(schedule[day])}
              onChange={(hours) => setDay(day, hours)}
              onCopy={() => copyToOpenDays(day)}
              closedLabel={person ? 'Not working' : 'Closed'}
            />
          ))}
        </ul>
      ) : (
        <DaysOff
          dates={closed}
          onChange={onChangeExceptions}
          country={country}
          effect={person ? 'They cannot be booked on these days.' : 'Nobody can book or join the line on these days.'}
        />
      )}
    </div>
  );
}

function DayRow({
  name,
  hours,
  onChange,
  onCopy,
  closedLabel,
}: {
  name: string;
  hours: DayHours | null;
  onChange: (hours: DayHours | null) => void;
  onCopy: () => void;
  closedLabel: string;
}) {
  const addBreak = () => {
    const pause = hours && suggestBreak(hours);
    if (hours && pause) onChange({ ...hours, breaks: [...hours.breaks, pause] });
    else toast.error('There is no room for another break on this day.');
  };
  const setBreak = (index: number, patch: Partial<{ start: string; end: string }>) =>
    hours &&
    onChange({ ...hours, breaks: hours.breaks.map((b, i) => (i === index ? { ...b, ...patch } : b)) });

  return (
    <li className="px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex w-36 items-center gap-2.5">
          <Switch
            checked={Boolean(hours)}
            onCheckedChange={(open) => onChange(open ? USUAL_DAY : null)}
            aria-label={name}
          />
          <span className={`text-sm font-medium ${hours ? '' : 'text-on-surface-variant'}`}>{name}</span>
        </div>
        {!hours ? (
          <span className="text-sm text-on-surface-variant">{closedLabel}</span>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <TimeField
                aria-label={`${name}, open from`}
                value={hours.open}
                onCommit={(open) => onChange({ ...hours, open })}
                className="w-36 tabular-nums"
              />
              <span className="text-sm text-on-surface-variant">to</span>
              <TimeField
                aria-label={`${name}, open until`}
                value={hours.close}
                onCommit={(close) => onChange({ ...hours, close })}
                className="w-36 tabular-nums"
              />
              {closesNextDay(hours) && (
                <span className="text-xs text-on-surface-variant">
                  {hours.open === hours.close ? 'all day and night' : 'the next day'}
                </span>
              )}
            </div>
            <div className="ml-auto flex items-center gap-1">
              <Button type="button" variant="ghost" size="sm" onClick={addBreak}>
                <Plus className="size-3.5" />
                Break
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={onCopy} title="Use these hours on all open days">
                <Copy className="size-3.5" />
                Copy to all
              </Button>
            </div>
          </>
        )}
      </div>

      {hours?.breaks.map((pause, i) => (
        <div key={`${pause.start}-${pause.end}`} className="mt-2 flex flex-wrap items-center gap-1.5 sm:ml-[9.75rem]">
          <span className="w-12 text-sm text-on-surface-variant">Break</span>
          <TimeField
            aria-label={`${name}, break ${i + 1} from`}
            value={pause.start}
            onCommit={(start) => setBreak(i, { start })}
            className="w-36 tabular-nums"
          />
          <span className="text-sm text-on-surface-variant">to</span>
          <TimeField
            aria-label={`${name}, break ${i + 1} until`}
            value={pause.end}
            onCommit={(end) => setBreak(i, { end })}
            className="w-36 tabular-nums"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove break ${i + 1} on ${name}`}
            onClick={() => onChange({ ...hours, breaks: hours.breaks.filter((_, x) => x !== i) })}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      ))}
    </li>
  );
}

function DaysOff({
  dates,
  onChange,
  country,
  effect,
}: {
  dates: string[];
  onChange: (dates: string[]) => void;
  country?: 'ZA';
  effect: string;
}) {
  const [picked, setPicked] = useState('');
  const today = localIso();
  const year = Number(today.slice(0, 4));
  const holidays = country ? [year, year + 1].flatMap(southAfricanHolidays) : [];
  const nameFor = new Map(holidays.map((h) => [h.date, h.name]));
  const soon = holidays.map((h) => h.date).filter((d) => d >= today && d <= localIso(365) && !dates.includes(d));

  const add = (more: string[]) => {
    onChange(Array.from(new Set([...dates, ...more])).sort());
    setPicked('');
  };

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-on-surface-variant">{effect}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Day"
          value={picked}
          min={today}
          onChange={(e) => setPicked(e.target.value)}
          className="w-44"
        />
        <Button type="button" variant="outline" disabled={!picked} onClick={() => add([picked])}>
          <CalendarIcon className="size-4" />
          Add day
        </Button>
        {soon.length > 0 && (
          <Button type="button" variant="outline" onClick={() => add(soon)}>
            Add South African public holidays
          </Button>
        )}
      </div>

      {dates.length > 0 && (
        <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {dates.map((date) => (
            <li key={date} className="flex items-center justify-between gap-3 px-3.5 py-1.5 text-sm">
              <span>
                {holidayDate(date)}
                {nameFor.has(date) && <span className="text-on-surface-variant"> {nameFor.get(date)}</span>}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${holidayDate(date)}`}
                onClick={() => onChange(dates.filter((d) => d !== date))}
              >
                <X className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
