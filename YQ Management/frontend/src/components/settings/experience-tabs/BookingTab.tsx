import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { resolveCanonicalIndustry } from '@yq/shared';
import { fetchApi } from '@/lib/api';
import { suggestedQuestions } from '@/lib/question-sets';
import { ToggleRow } from '../../journeys/parts';
import { Notice } from '../../ui';
import { QuestionsEditor } from '../QuestionsEditor';
import { SwitchRow } from '../SwitchRow';
import type { TabProps } from './form';

const CODE_CHANNELS = [
  { id: 'whatsapp', label: 'By WhatsApp' },
  { id: 'email', label: 'By email' },
] as const;

type Branch = { id: string; name: string; latitude?: number | null; longitude?: number | null };

/** Without a pin there is nothing to measure from, and the switch does nothing at that branch. */
function usePinWarning() {
  const { data } = useQuery<Branch[] | null>({ queryKey: ['locations'], queryFn: () => fetchApi('/location') });
  const missing = (data ?? []).filter((b) => b.latitude == null || b.longitude == null);
  if (!missing.length) return null;
  return (
    <Notice tone="warning">
      This does nothing yet at {missing.map((b) => b.name).join(', ')}: no map pin.{' '}
      <Link href={`/dashboard/settings/branch?tab=details&locationId=${encodeURIComponent(missing[0].id)}`} className="font-medium underline">
        Add the pin
      </Link>
    </Notice>
  );
}

/** What happens before a visit: codes, branches near the customer, and questions. */
export function BookingTab({ form, setExperience, tenant, showProblems }: TabProps & { showProblems: boolean }) {
  const { otp, geolocation, globalIntakeForm } = form.experience;
  const pinWarning = usePinWarning();
  const onlyWhatsApp = otp.channels.length === 1 && otp.channels[0] === 'whatsapp';

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <SwitchRow
          label="Ask for a code before a booking is made"
          hint="We send a 6-digit code to the customer, so nobody can book with someone else's number. Not asked when they pay online first."
          checked={otp.requiredOnBooking}
          onChange={(requiredOnBooking) => setExperience({ otp: { ...otp, requiredOnBooking } })}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {CODE_CHANNELS.map(({ id, label }) => (
              <ToggleRow
                key={id}
                label={label}
                checked={otp.channels.includes(id)}
                disabled={otp.channels.length === 1 && otp.channels[0] === id}
                onChange={(on) =>
                  setExperience({
                    otp: { ...otp, channels: on ? [...otp.channels, id] : otp.channels.filter((c) => c !== id) },
                  })
                }
              />
            ))}
          </div>
          {onlyWhatsApp && !tenant?.whatsappConnected && (
            <Notice tone="warning">
              WhatsApp is not connected, so no code can be sent and bookings go through without one.{' '}
              <Link href="/dashboard/settings/integrations?tab=whatsapp" className="font-medium underline">
                Connect WhatsApp
              </Link>{' '}
              or also send codes by email.
            </Notice>
          )}
        </SwitchRow>

        <SwitchRow
          label="Show the nearest branch first"
          hint="Customers can share their location to see how far each branch is. Needs a map pin on each branch."
          checked={geolocation.enabled}
          onChange={(enabled) => setExperience({ geolocation: { ...geolocation, enabled } })}
        >
          {pinWarning}
          <ToggleRow
            label="Ask for their location right away"
            description="The nearest branch is picked for them. Off: they tap a button first."
            checked={geolocation.autoSelectNearest}
            onChange={(autoSelectNearest) => setExperience({ geolocation: { ...geolocation, autoSelectNearest } })}
          />
        </SwitchRow>

        <SwitchRow
          label="Customers must be at the branch to check in"
          hint="Stops people from checking in from home. The distance is set per branch, 250 metres if left empty."
          checked={geolocation.enforceCheckinRadius}
          onChange={(enforceCheckinRadius) =>
            setExperience({ geolocation: { ...geolocation, enforceCheckinRadius } })
          }
        >
          {pinWarning}
        </SwitchRow>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-on-surface">Questions for every customer</h3>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Asked on your booking page, whatever they book. Your team sees the answers on the ticket.
          </p>
        </div>
        <QuestionsEditor
          questions={globalIntakeForm}
          onChange={(next) => setExperience({ globalIntakeForm: next })}
          suggestions={suggestedQuestions(resolveCanonicalIndustry(tenant?.businessType).id, globalIntakeForm)}
          showProblems={showProblems}
          empty="No questions yet. Customers only give their name and how to reach them."
        />
      </section>
    </div>
  );
}
