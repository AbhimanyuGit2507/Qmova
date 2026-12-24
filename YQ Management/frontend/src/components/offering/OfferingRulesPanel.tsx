import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { Field, Input } from '@/components/ui';
import { NEW_WAIT_ALERT } from '@/lib/wait-alert';
import { WaitAlertFields } from '../settings/WaitAlertFields';
import { SwitchRow as SettingRow } from '../settings/SwitchRow';
import { SectionHeading, SwitchRow } from './controls';
import type { OfferingDraft, OfferingErrors } from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
}

/** No-shows, long waits and which messages customers get. */
export function OfferingRulesPanel({ draft, patch, errors }: Props) {
  const { data: matrix } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
    staleTime: 60_000,
  });
  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    staleTime: 60_000,
  });
  const wsChannels = matrix?.channelsEnabled ?? {};
  const waConnected = tenant ? Boolean(tenant.whatsappConnected) : true;
  const channelHint = (on: boolean | undefined, hint: string) => (on === false ? 'Switched off in Messages' : hint);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHeading title="People who do not show up" />
        <Field
          label="No-show limit (minutes)"
          error={errors.maxOverdueMinutes}
          hint="Marks people No-show if they never arrive, or do not come forward when called. People already waiting are never marked. Use 0 to turn it off."
        >
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={1440}
            value={draft.maxOverdueMinutes}
            onChange={(e) => patch({ maxOverdueMinutes: e.target.value })}
            className="max-w-48"
          />
        </Field>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading title="Long waits" />
        <SettingRow
          label="Tell the team when someone waits too long"
          hint="Shown on the Service Desk and My Desk."
          checked={Boolean(draft.waitAlert)}
          onChange={(on) => patch({ waitAlert: on ? NEW_WAIT_ALERT : null })}
        >
          {draft.waitAlert && <WaitAlertFields value={draft.waitAlert} onChange={(waitAlert) => patch({ waitAlert })} />}
        </SettingRow>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Messages to customers"
          description="How customers hear about their visit for this service."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SwitchRow
            label="Phone alerts"
            description={channelHint(wsChannels.webPush, 'A notice on their phone from the ticket page')}
            checked={draft.commWebPush}
            onCheckedChange={(commWebPush) => patch({ commWebPush })}
          />
          <SwitchRow
            label="Email"
            description={channelHint(wsChannels.email, 'With a calendar file for bookings')}
            checked={draft.commEmail}
            onCheckedChange={(commEmail) => patch({ commEmail })}
          />
          <SwitchRow
            label="WhatsApp"
            description={channelHint(wsChannels.whatsapp, waConnected ? 'A message on WhatsApp' : 'WhatsApp is not connected yet')}
            checked={draft.commWhatsApp}
            onCheckedChange={(commWhatsApp) => patch({ commWhatsApp })}
          />
        </div>
        {draft.commWhatsApp && (
          <SwitchRow
            label="No WhatsApp while they have the ticket page open"
            description="They already see the news there, so you save a message."
            checked={draft.commSkipWhatsAppIfTabActive}
            onCheckedChange={(commSkipWhatsAppIfTabActive) => patch({ commSkipWhatsAppIfTabActive })}
          />
        )}
      </section>
    </div>
  );
}
