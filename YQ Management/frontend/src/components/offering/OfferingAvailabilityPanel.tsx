import * as React from 'react';
import { toast } from 'sonner';
import { OFFICE_WEEK, readWeek } from '@yq/shared';
import { Button, Field, Input, Notice } from '@/components/ui';
import { ScheduleEditor } from '@/components/common/ScheduleEditor';
import { NativeSelect, SectionHeading, SwitchRow } from './controls';
import type { OfferingDraft, OfferingErrors } from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
  locations: AnyFixMe[];
}

/** Capacity, buffers, booking window and operating hours. */
export function OfferingAvailabilityPanel({ draft, patch, errors, locations }: Props) {
  const location = locations.find((l) => l.id === draft.locationId);
  const people = draft.staffIds.length;
  const atOnce = Math.max(1, Number(draft.capacity) || 1);
  const idle = people - atOnce;

  const copyLocationHours = () => {
    const hours = readWeek(location?.businessHours);
    if (!hours) {
      patch({ useLocationHours: false, businessHoursOverride: OFFICE_WEEK });
      toast.info('We started with Monday to Friday, 9 to 5. Change the days below.');
      return;
    }
    patch({
      useLocationHours: false,
      businessHoursOverride: hours,
      exceptionDatesOverride: location.exceptionDates || [],
    });
    toast.success(`Copied the hours from ${location.name}. You can now change them.`);
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Capacity and spacing"
          description="How many customers you serve at once, and the time between them."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Customers at the same time"
            error={errors.capacity}
            hint="How many people can book the same time. Count your chairs, desks or tables."
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={draft.capacity}
              onChange={(e) => patch({ capacity: e.target.value })}
            />
          </Field>
          <Field
            label="Buffer after each visit (minutes)"
            error={errors.bufferMins}
            hint="Time kept free for cleaning up or resetting."
          >
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={480}
              value={draft.bufferMins}
              onChange={(e) => patch({ bufferMins: e.target.value })}
            />
          </Field>
        </div>
        {idle > 0 && (
          <Notice tone="warning" title={`${people} people provide this service`}>
            <p>
              Only {atOnce === 1 ? 'one customer' : `${atOnce} customers`} can book the same time, so{' '}
              {idle === 1 ? 'one person sits' : `${idle} people sit`} idle.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => patch({ capacity: String(people) })}
            >
              Allow {people} at the same time
            </Button>
          </Notice>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading title="Booking rules" />
        {!draft.bookableOnline && (
          <Notice tone="info" title="Online booking is off">
            Time slot settings apply once &quot;Bookable online&quot; is switched on.
          </Notice>
        )}
        <SwitchRow
          label="Customers choose their staff member"
          description="Show a staff picker while booking."
          checked={draft.allowProviderSelection}
          onCheckedChange={(allowProviderSelection) => patch({ allowProviderSelection })}
        />
        <SwitchRow
          label="Ask how many people are coming"
          description="For tables, groups and events. The price then counts for each person."
          checked={draft.asksPartySize}
          onCheckedChange={(asksPartySize) => patch({ asksPartySize })}
        />
        <SwitchRow
          label="Require manual check-in"
          description="Customers must check in at the location before they are called."
          checked={draft.requireManualCheckIn}
          onCheckedChange={(requireManualCheckIn) => patch({ requireManualCheckIn })}
          disabled={!draft.bookableOnline}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Time slot size">
            <NativeSelect
              value={draft.granularityMins}
              onChange={(e) => patch({ granularityMins: e.target.value })}
              disabled={!draft.bookableOnline}
            >
              {[5, 10, 15, 20, 30, 60].map((m) => (
                <option key={m} value={String(m)}>
                  {m} minutes
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Which days customers see first">
            <NativeSelect
              value={draft.dateSelectionType}
              onChange={(e) => patch({ dateSelectionType: e.target.value })}
              disabled={!draft.bookableOnline}
            >
              <option value="calendar">The whole month</option>
              <option value="slider">The next 14 days (best on phones)</option>
            </NativeSelect>
          </Field>
          <Field label="Book up to (days ahead)" error={errors.maxDaysInAdvance}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              value={draft.maxDaysInAdvance}
              onChange={(e) => patch({ maxDaysInAdvance: e.target.value })}
              disabled={!draft.bookableOnline}
            />
          </Field>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Operating hours"
          description="Follow the location schedule, or give this service its own hours and breaks."
        />
        <SwitchRow
          label="Use the location hours"
          description={
            <>
              Follows the schedule set for <strong>{location?.name || 'the location'}</strong>.
            </>
          }
          checked={draft.useLocationHours}
          onCheckedChange={(useLocationHours) =>
            patch(useLocationHours ? { useLocationHours, businessHoursOverride: null } : { useLocationHours })
          }
        />
        {draft.useLocationHours ? (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={copyLocationHours}>
              Give this service its own hours
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-container-low p-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copyLocationHours}
              >
                Copy the hours of the branch again
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => patch({ useLocationHours: true, businessHoursOverride: null })}
              >
                Use the hours of the branch
              </Button>
            </div>
            {errors.hours && (
              <p role="alert" className="text-xs font-medium text-danger">
                {errors.hours}
              </p>
            )}
            <ScheduleEditor
              schedule={draft.businessHoursOverride ?? OFFICE_WEEK}
              onChange={(businessHoursOverride) => patch({ businessHoursOverride })}
              exceptionDates={draft.exceptionDatesOverride}
              onChangeExceptions={(exceptionDatesOverride) => patch({ exceptionDatesOverride })}
            />
          </div>
        )}
      </section>
    </div>
  );
}
