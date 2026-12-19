import * as React from 'react';
import { toast } from 'sonner';
import { Button, Field, Input, Notice } from '@/components/ui';
import { ScheduleEditor } from '@/components/common/ScheduleEditor';
import { NativeSelect, SectionHeading, SwitchRow } from './controls';
import { DEFAULT_WEEK, type OfferingDraft, type OfferingErrors } from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
  locations: AnyFixMe[];
}

/** Capacity, buffers, booking window and operating hours. */
export function OfferingAvailabilityPanel({ draft, patch, errors, locations }: Props) {
  const location = locations.find((l) => l.id === draft.locationId);

  const copyLocationHours = () => {
    if (!location?.businessHours) {
      patch({ useLocationHours: false, businessHoursOverride: DEFAULT_WEEK });
      toast.info('Started from a standard 9 to 5 week. Adjust the days below.');
      return;
    }
    patch({
      useLocationHours: false,
      businessHoursOverride: location.businessHours,
      exceptionDatesOverride: location.exceptionDates || [],
    });
    toast.success(`Copied the hours from ${location.name}. You can now change them.`);
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Capacity and spacing"
          description="Controls how many customers can be served at once and how much room sits between them."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Concurrent capacity (customers per slot)"
            error={errors.capacity}
            hint={`How many customers can book the same slot at once. Daily capacity on Schedule = (open hours ÷ ${Number(draft.durationMins) || 15}m) × ${Math.max(1, Number(draft.capacity) || 1)}.`}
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
          <Field label="Date picker style">
            <NativeSelect
              value={draft.dateSelectionType}
              onChange={(e) => patch({ dateSelectionType: e.target.value })}
              disabled={!draft.bookableOnline}
            >
              <option value="calendar">Full calendar</option>
              <option value="slider">Date slider (short term)</option>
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
              Start from the location hours and customise
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-container-low p-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (location?.businessHours) {
                    patch({
                      businessHoursOverride: location.businessHours,
                      exceptionDatesOverride: location.exceptionDates || [],
                    });
                    toast.success(`Re-copied the hours from ${location.name}.`);
                  } else {
                    toast.error('This location has no schedule to copy.');
                  }
                }}
              >
                Copy location hours again
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => patch({ useLocationHours: true, businessHoursOverride: null })}
              >
                Back to location hours
              </Button>
            </div>
            {errors.hours && (
              <p role="alert" className="text-xs font-medium text-danger">
                {errors.hours}
              </p>
            )}
            <ScheduleEditor
              schedule={draft.businessHoursOverride ?? DEFAULT_WEEK}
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
