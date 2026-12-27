import * as React from 'react';
import { Upload } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { wantsNoBadge } from '@yq/shared';
import type { TvPrivacyMode } from '@/lib/tv-privacy';
import { Button, Field, Input, Textarea } from '../../ui';
import { CustomDomainPanel } from '../CustomDomainPanel';
import { SwitchRow } from '../SwitchRow';
import { StylePicker } from './StylePicker';
import { BRAND_COLOR, type TabProps } from './form';

const TV_NAMES: { id: TvPrivacyMode; label: string; example: string; hint: string }[] = [
  { id: 'FULL_NAME', label: 'Full name', example: 'Thandi Khumalo, A-042', hint: 'Common in salons and shops.' },
  { id: 'MASKED_NAME', label: 'Part of the name', example: 'T****i K*****o, A-042', hint: 'Common in clinics.' },
  { id: 'TICKET_ONLY', label: 'Ticket number only', example: 'A-042', hint: 'No names on the screen or read out loud.' },
];

const heading = 'text-sm font-semibold text-on-surface';

interface LookTabProps extends TabProps {
  allowed: { branding: boolean; whiteLabel: boolean; emails: boolean; domain: boolean };
  onUpgrade: () => void;
}

/** Logo, colours, words and the web address customers see. */
export function LookTab({ form, setForm, setExperience, tenant, allowed, onUpgrade }: LookTabProps) {
  const { branding } = form;
  const { portal, pwa, tvPrivacyMode } = form.experience;
  const file = React.useRef<HTMLInputElement>(null);
  const setBranding = (patch: Partial<typeof branding>) => setForm({ branding: { ...branding, ...patch } });
  const setPortal = (patch: Partial<typeof portal>) => setExperience({ portal: { ...portal, ...patch } });
  const hidesQmova = allowed.whiteLabel && wantsNoBadge({ portal });

  const uploadLogo = useMutation({
    mutationFn: (logo: File) => {
      const body = new FormData();
      body.append('logo', logo);
      return fetchApi<{ logoUrl?: string }>(`/tenant/${tenant.id}/logo`, { method: 'POST', body });
    },
    onSuccess: (res) => {
      if (!res?.logoUrl) return;
      setBranding({ logoUrl: res.logoUrl });
      toast.success('Logo added. Save to show it to customers.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'We could not add that picture. Try a PNG or JPG.'),
  });

  const upgrade = (
    <Button type="button" variant="outline" size="sm" onClick={onUpgrade}>
      See plans
    </Button>
  );

  return (
    <div className="space-y-8">
      <section id="branding-settings" className="space-y-3">
        <h3 className={heading}>Your brand</h3>
        <SwitchRow
          label="Use your own logo and colours"
          hint={
            allowed.branding
              ? 'On your booking page, tickets, emails, lobby screen and your team’s dashboard.'
              : 'Your plan uses the standard Qmova look. Move to a bigger plan to use your own.'
          }
          checked={branding.enabled}
          onChange={(enabled) => setBranding({ enabled })}
          locked={allowed.branding ? undefined : upgrade}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Logo" hint="A square picture works best. Upload one, or paste a link to it.">
              <Input
                type="url"
                value={branding.logoUrl}
                onChange={(e) => {
                  // A Google Drive share link opens a page, not the picture.
                  const drive = e.target.value.match(/\/file\/d\/([\w-]+)/);
                  setBranding({
                    logoUrl: drive ? `https://drive.google.com/uc?export=view&id=${drive[1]}` : e.target.value,
                  });
                }}
                placeholder="https://"
              />
            </Field>
            <div className="flex items-start gap-3 md:pt-6">
              {branding.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={branding.logoUrl}
                  alt="Your logo"
                  className="size-9 rounded-lg border border-border bg-white object-contain p-0.5"
                />
              )}
              <Button
                type="button"
                variant="outline"
                loading={uploadLogo.isPending}
                onClick={() => file.current?.click()}
              >
                <Upload className="size-4" />
                Upload a logo
              </Button>
              <input
                ref={file}
                type="file"
                accept="image/*"
                aria-label="Logo file"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked) uploadLogo.mutate(picked);
                  e.target.value = '';
                }}
              />
            </div>
            <Field label="Brand colour" hint="Used for buttons. We pick black or white text so it stays readable.">
              <Input
                value={branding.primaryColor}
                onChange={(e) => setBranding({ primaryColor: e.target.value })}
                placeholder={BRAND_COLOR}
              />
            </Field>
            <div className="md:pt-6">
              <input
                type="color"
                aria-label="Pick a brand colour"
                value={/^#[0-9a-f]{6}$/i.test(branding.primaryColor) ? branding.primaryColor : BRAND_COLOR}
                onChange={(e) => setBranding({ primaryColor: e.target.value })}
                className="size-10 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-1"
              />
            </div>
          </div>
          <StylePicker form={form} setForm={setForm} tenant={tenant} showsQmova={!hidesQmova} />
          <Field label="Browser tab icon (optional)" hint="Your logo is used if you leave this empty.">
            <Input
              type="url"
              value={portal.faviconUrl ?? ''}
              onChange={(e) => setPortal({ faviconUrl: e.target.value })}
              placeholder="https://"
            />
          </Field>
        </SwitchRow>
        <SwitchRow
          label="Hide “Powered by Qmova”"
          hint={`On customer pages, the lobby screen and in WhatsApp messages. ${
            allowed.emails ? 'In emails too.' : 'Emails keep it on this plan.'
          }`}
          checked={hidesQmova}
          onChange={(whiteLabelEnabled) => setPortal({ whiteLabelEnabled })}
          locked={allowed.whiteLabel ? undefined : upgrade}
        />
      </section>

      <section className="space-y-3">
        <h3 className={heading}>First words on your booking page</h3>
        <Field label="Heading" hint="Left empty, customers see this in their own language.">
          <Input
            value={portal.welcomeTitle ?? ''}
            onChange={(e) => setPortal({ welcomeTitle: e.target.value })}
            placeholder={`Welcome to ${tenant?.name || 'your business'}`}
          />
        </Field>
        <Field label="Text under it">
          <Textarea
            rows={2}
            value={portal.welcomeMessage ?? ''}
            onChange={(e) => setPortal({ welcomeMessage: e.target.value })}
            placeholder="Select a branch below to view live wait times and book your visit."
          />
        </Field>
      </section>

      <section className="space-y-3">
        <h3 className={heading}>On the customer&rsquo;s phone</h3>
        <SwitchRow
          label="Let customers save their ticket to the home screen and get alerts"
          hint="Free for you. Their phone buzzes when it is their turn, even when it is locked."
          checked={pwa.enabled}
          onChange={(enabled) => setExperience({ pwa: { ...pwa, enabled } })}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Name when opened (optional)">
              <Input
                value={pwa.appName ?? ''}
                onChange={(e) => setExperience({ pwa: { ...pwa, appName: e.target.value } })}
                placeholder={tenant?.name}
              />
            </Field>
            <Field label="Name under the icon (optional)" hint="Up to 12 letters fit.">
              <Input
                maxLength={12}
                value={pwa.shortName ?? ''}
                onChange={(e) => setExperience({ pwa: { ...pwa, shortName: e.target.value } })}
                placeholder={tenant?.name?.slice(0, 12)}
              />
            </Field>
          </div>
        </SwitchRow>
      </section>

      <fieldset className="space-y-3">
        <legend className={heading}>Names on the lobby screen</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {TV_NAMES.map((o) => (
            <label
              key={o.id}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40',
                tvPrivacyMode === o.id ? 'border-primary bg-info-soft/40' : 'border-border bg-card',
              )}
            >
              <input
                type="radio"
                name="tv-names"
                checked={tvPrivacyMode === o.id}
                onChange={() => setExperience({ tvPrivacyMode: o.id })}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-on-surface">{o.label}</span>
                <span className="block text-xs text-on-surface-variant">Shows &ldquo;{o.example}&rdquo;</span>
                <span className="block text-xs text-on-surface-variant">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {tenant?.id && (
        <CustomDomainPanel
          tenantId={tenant.id}
          isEntitled={allowed.domain}
          onRequestUpgrade={onUpgrade}
        />
      )}
    </div>
  );
}
