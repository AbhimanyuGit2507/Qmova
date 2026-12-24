import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { Button, Field, Input } from '@/components/ui';
import { NativeSelect, SectionHeading, SwitchRow } from './controls';
import type { OfferingDraft, OfferingErrors } from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
}

/** Staff routing, wait-time escalation and notifications. */
export function OfferingRulesPanel({ draft, patch, errors }: Props) {
  const { data: users = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['users'],
    queryFn: () => fetchApi('/users'),
    staleTime: 60_000,
  });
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
  const phoneUsers = (Array.isArray(users) ? users : []).filter((u) => u.phone);

  const onSlaModeChange = (slaMode: string) => {
    if (slaMode === 'Standard') patch({ slaMode, warningThresholdMins: '15', breachThresholdMins: '30' });
    else if (slaMode === 'Urgent') patch({ slaMode, warningThresholdMins: '5', breachThresholdMins: '15' });
    else patch({ slaMode });
  };

  const addPhone = (phone: string) => {
    const current = draft.escalationPhones.trim();
    if (current.includes(phone)) return;
    patch({ escalationPhones: current ? `${current}, ${phone}` : phone });
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHeading title="Staff routing" />
        <Field
          label="Required skills"
          hint="Comma separated. Only staff with these skills are assigned to this service."
        >
          <Input
            value={draft.requiredSkills}
            onChange={(e) => patch({ requiredSkills: e.target.value })}
            placeholder="e.g. Spanish, Advanced certification"
          />
        </Field>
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
        <SectionHeading
          title="Wait-time escalation"
          description="Alert your team when customers wait longer than expected."
        />
        <Field label="Escalation level">
          <NativeSelect value={draft.slaMode} onChange={(e) => onSlaModeChange(e.target.value)} className="max-w-sm">
            <option value="Disabled">Off</option>
            <option value="Standard">Standard (warn at 15 min, breach at 30)</option>
            <option value="Urgent">Urgent (warn at 5 min, breach at 15)</option>
            <option value="Custom">Custom limits</option>
          </NativeSelect>
        </Field>
        {draft.slaMode !== 'Disabled' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Warn after (minutes)" error={errors.warningThresholdMins}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.warningThresholdMins}
                onChange={(e) => patch({ warningThresholdMins: e.target.value })}
                disabled={draft.slaMode !== 'Custom'}
              />
            </Field>
            <Field label="Breach after (minutes)" error={errors.breachThresholdMins}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.breachThresholdMins}
                onChange={(e) => patch({ breachThresholdMins: e.target.value })}
                disabled={draft.slaMode !== 'Custom'}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Phone numbers to alert" hint="Comma separated, with country code.">
                <Input
                  value={draft.escalationPhones}
                  onChange={(e) => patch({ escalationPhones: e.target.value })}
                  placeholder="+27 82 123 4567, +27 83 765 4321"
                />
              </Field>
              {phoneUsers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {phoneUsers.map((u) => (
                    <Button key={u.id} type="button" variant="secondary" size="xs" onClick={() => addPhone(u.phone)}>
                      Add {u.name || u.fullName || 'team member'}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Customer notifications"
          description="Choose which channels tell customers about this service."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SwitchRow
            label="Web push"
            description={wsChannels.webPush === false ? 'Blocked in workspace settings' : 'Lock-screen alert'}
            checked={draft.commWebPush}
            onCheckedChange={(commWebPush) => patch({ commWebPush })}
          />
          <SwitchRow
            label="Email"
            description={wsChannels.email === false ? 'Blocked in workspace settings' : 'With calendar file'}
            checked={draft.commEmail}
            onCheckedChange={(commEmail) => patch({ commEmail })}
          />
          <SwitchRow
            label="WhatsApp"
            description={
              wsChannels.whatsapp === false
                ? 'Blocked in workspace settings'
                : !waConnected
                  ? 'WhatsApp not connected yet'
                  : 'Instant message'
            }
            checked={draft.commWhatsApp}
            onCheckedChange={(commWhatsApp) => patch({ commWhatsApp })}
          />
        </div>
        {draft.commWhatsApp && (
          <SwitchRow
            label="Skip WhatsApp when the customer is watching the live tracker"
            description="Saves paid messages when the customer already sees their status."
            checked={draft.commSkipWhatsAppIfTabActive}
            onCheckedChange={(commSkipWhatsAppIfTabActive) => patch({ commSkipWhatsAppIfTabActive })}
          />
        )}
      </section>
    </div>
  );
}
