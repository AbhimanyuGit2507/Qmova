import * as React from 'react';
import type { OpenBlock, Week, WeekDay } from '@yq/shared';
import { Switch } from '@/components/ui';
import { TimeField } from '@/components/common/TimeField';
import { closesNextDay, openBlocks, readDay, USUAL_DAY, type DayHours } from '@/lib/day-hours';

const ROWS: { label: string; days: WeekDay[] }[] = [
  { label: 'Monday to Friday', days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'] },
  { label: 'Saturday', days: ['saturday'] },
  { label: 'Sunday', days: ['sunday'] },
];

interface Props {
  value: Week;
  onChange: (week: Week) => void;
  disabled?: boolean;
}

/** Opening hours in three rows. Single days, breaks and holidays are set later. */
export function HoursQuestion({ value, onChange, disabled }: Props) {
  const setRow = (days: WeekDay[], hours: DayHours | null) => {
    const blocks: OpenBlock[] = hours ? openBlocks(hours) : [];
    onChange({ ...value, ...Object.fromEntries(days.map((d) => [d, blocks])) });
  };

  return (
    <section className="flex flex-col gap-3" aria-labelledby="onb-hours">
      <div>
        <h2 id="onb-hours" className="text-[15px] font-semibold text-[#0E1733]">
          When are you open?
        </h2>
        <p className="text-[13px] text-[#45506E]">
          Customers can only book and join the line in these hours. You can add lunch breaks and holidays later.
        </p>
      </div>
      <ul className="divide-y divide-[#E4EBEF] rounded-xl border border-[#D5DCEC] bg-white">
        {ROWS.map(({ label, days }) => {
          const hours = readDay(value[days[0]]);
          return (
            <li key={label} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
              <div className="flex w-44 items-center gap-3">
                <Switch
                  checked={Boolean(hours)}
                  onCheckedChange={(open) => setRow(days, open ? USUAL_DAY : null)}
                  disabled={disabled}
                  aria-label={label}
                />
                <span className="text-[13.5px] font-medium text-[#0E1733]">{label}</span>
              </div>
              {hours ? (
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#45506E]">
                  <TimeField
                    aria-label={`${label}, open from`}
                    value={hours.open}
                    onCommit={(open) => setRow(days, { ...hours, open })}
                    disabled={disabled}
                    className="w-36 tabular-nums"
                  />
                  to
                  <TimeField
                    aria-label={`${label}, open until`}
                    value={hours.close}
                    onCommit={(close) => setRow(days, { ...hours, close })}
                    disabled={disabled}
                    className="w-36 tabular-nums"
                  />
                  {closesNextDay(hours) && (hours.open === hours.close ? 'all day and night' : 'the next day')}
                </div>
              ) : (
                <span className="text-[13px] text-[#45506E]">Closed</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
