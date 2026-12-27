import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, Mail, Save, Send } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { FeatureGuard } from '../../guards/FeatureGuard';
import { SwitchRow } from '../SwitchRow';
import {
  Button,
  ChoiceCard,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
} from '../../ui';
import { EmailPreviewDialog } from './email/EmailPreviewDialog';
import { MailServerFields, mailServerPayload } from './email/MailServerFields';
import { OwnSender } from './email/OwnSender';
import type { EmailSettings, MailServerForm, SenderMode } from './email/types';

const SENDERS: { id: SenderMode; title: string; hint: string; needs?: 'ownSenderAvailable' | 'ownDomainAvailable' }[] = [
  { id: 'DEFAULT', title: 'Qmova sends them for you', hint: 'Nothing to set up. Customers see your business name.' },
  { id: 'CUSTOM_SMTP', title: 'Your own mailbox', hint: 'Gmail, Microsoft 365, Zoho or any other.' },
  { id: 'CUSTOM_EMAIL', title: 'Your email address', hint: 'We send, but it comes from your address.', needs: 'ownSenderAvailable' },
  { id: 'CUSTOM_DOMAIN', title: 'Your own domain', hint: 'Every email comes from @yourbusiness.', needs: 'ownDomainAvailable' },
];

export default function EmailChannel() {
  const { data } = useQuery<EmailSettings>({
    queryKey: ['communication', 'email', 'settings'],
    queryFn: () => fetchApi('/communication/email/settings') as Promise<EmailSettings>,
  });
  if (!data) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }
  return <EmailForm settings={data} />;
}

function EmailForm({ settings }: { settings: EmailSettings }) {
  const queryClient = useQueryClient();
  const { fallback } = settings;
  const [mode, setMode] = useState(settings.senderMode);
  const [on, setOn] = useState(!settings.isEmailPaused);
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [replyTo, setReplyTo] = useState(settings.replyToEmail);
  const [fromEmail, setFromEmail] = useState(settings.customFromEmail ?? '');
  const [ownLook, setOwnLook] = useState(Boolean(settings.brandColor || settings.logoUrl));
  const [color, setColor] = useState(settings.brandColor ?? '');
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl ?? '');
  const [address, setAddress] = useState(settings.footerAddress);
  const [server, setServer] = useState<MailServerForm>({
    host: settings.mailServer?.host ?? '',
    port: String(settings.mailServer?.port ?? 587),
    user: settings.mailServer?.user ?? '',
    pass: '',
    secure: settings.mailServer?.secure ?? false,
    from: settings.mailServer?.from === settings.mailServer?.user ? '' : (settings.mailServer?.from ?? ''),
  });
  const [testTo, setTestTo] = useState('');
  const [previewing, setPreviewing] = useState(false);

  const backToOurs = () => {
    setMode('DEFAULT');
    setFromEmail('');
  };

  const save = useMutation({
    mutationFn: () =>
      fetchApi('/communication/email/settings', {
        method: 'POST',
        body: JSON.stringify({
          senderMode: mode,
          displayName,
          replyToEmail: replyTo,
          brandColor: ownLook ? color : null,
          logoUrl: ownLook ? logoUrl : null,
          footerAddress: address,
          isEmailPaused: !on,
          ...(mode === 'CUSTOM_DOMAIN' && settings.customDomain ? { customFromEmail: fromEmail } : {}),
          ...(mode === 'CUSTOM_SMTP' ? { mailServer: mailServerPayload(server) } : {}),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'email'] });
      setServer((prev) => ({ ...prev, pass: '' }));
      toast.success('Saved.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  const test = useMutation({
    mutationFn: () =>
      fetchApi('/communication/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: testTo.trim() }),
      }) as Promise<{ success: boolean; error?: string }>,
    onSuccess: (res) =>
      res.success
        ? toast.success(`Sent to ${testTo.trim()}. It can take a minute, and may land in spam.`)
        : toast.error(res.error || 'The email was not sent.'),
    onError: (err: AnyFixMe) => toast.error(err?.message || 'The email was not sent.'),
  });

  const senders = SENDERS.filter((s) => !s.needs || settings[s.needs] || s.id === settings.senderMode);
  const confirmed = settings.sesVerificationStatus === 'SUCCESS';
  const from =
    mode === 'CUSTOM_SMTP'
      ? server.from || server.user
      : confirmed && mode === 'CUSTOM_DOMAIN' && settings.customDomain
        ? fromEmail || `bookings@${settings.customDomain}`
        : confirmed && mode === 'CUSTOM_EMAIL' && !settings.customDomain && settings.customFromEmail
          ? settings.customFromEmail
          : settings.platformSender;

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Mail strokeWidth={1.75} />}
          title="Emails to customers"
          description="Bookings, reminders and receipts. Choose which ones go out under Messages."
          actions={
            <Button type="button" variant="outline" size="sm" onClick={() => setPreviewing(true)}>
              <Eye className="size-3.5" />
              See how they look
            </Button>
          }
        />
        <SectionCardBody className="space-y-6">
          {settings.bounceRate24h > 3 && (
            <Notice tone="danger" title="Your emails have stopped for today">
              {settings.bounceRate24h}% of them could not be delivered. Check the email addresses your team types in. Sending
              starts again tomorrow.
            </Notice>
          )}
          <SwitchRow
            label="Send emails"
            hint={
              on
                ? 'Switch off to stop all emails to customers.'
                : 'No customer gets an email, also not the codes to confirm a booking.'
            }
            checked={on}
            onChange={setOn}
          />

          <fieldset className="space-y-3">
            <legend className="mb-3 text-sm font-semibold text-on-surface">Who sends them?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {senders.map((s) => (
                <ChoiceCard
                  key={s.id}
                  type="radio"
                  name="email-sender"
                  checked={mode === s.id}
                  onChange={() => setMode(s.id)}
                >
                  <span className="block text-sm font-medium text-on-surface">{s.title}</span>
                  <span className="mt-0.5 block text-xs text-on-surface-variant">{s.hint}</span>
                </ChoiceCard>
              ))}
            </div>
            {mode === 'CUSTOM_SMTP' && (
              <div className="space-y-4 rounded-xl border border-border p-4">
                {settings.senderMode === 'CUSTOM_SMTP' && settings.ownSenderError && (
                  <Notice tone="warning" title="The last email came from our address">
                    {settings.ownSenderError} Check your details below.
                  </Notice>
                )}
                <MailServerFields
                  server={server}
                  onChange={(patch) => setServer((prev) => ({ ...prev, ...patch }))}
                  hasPassword={
                    server.host.trim() === settings.mailServer?.host && server.user.trim() === settings.mailServer?.user
                  }
                />
              </div>
            )}
            {mode === 'CUSTOM_EMAIL' && (
              <div className="rounded-xl border border-border p-4">
                <OwnSender kind={mode} settings={settings} fromEmail={fromEmail} onFromEmail={setFromEmail} onRemoved={backToOurs} />
              </div>
            )}
            {mode === 'CUSTOM_DOMAIN' && (
              <FeatureGuard
                featureKey="customDomain"
                featureName="Your own domain"
                description="Let every email come from your own domain."
              >
                <div className="rounded-xl border border-border p-4">
                  <OwnSender kind={mode} settings={settings} fromEmail={fromEmail} onFromEmail={setFromEmail} onRemoved={backToOurs} />
                </div>
              </FeatureGuard>
            )}
          </fieldset>

          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label="Name customers see"
              hint="A branch can have its own name, under Branch settings, Messages."
            >
              <Input
                value={displayName}
                maxLength={80}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={fallback.name}
              />
            </Field>
            <Field
              label="Replies go to"
              hint={
                replyTo || fallback.replyTo
                  ? 'When a customer answers an email.'
                  : 'Add an address, or answers from customers will not reach you.'
              }
            >
              <Input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder={fallback.replyTo ?? 'hello@yourbusiness.co.za'}
              />
            </Field>
          </div>
          {from && (
            <p className="text-sm text-on-surface-variant">
              Customers see: <span className="font-medium text-on-surface">{displayName.trim() || fallback.name}</span>{' '}
              <span className="break-all">&lt;{from}&gt;</span>
            </p>
          )}

          <Field label="Address at the bottom of emails (optional)">
            <Input
              value={address}
              maxLength={200}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="12 Main Street, Cape Town"
            />
          </Field>
          <SwitchRow
            label="Use a different logo or colour in emails"
            hint="Otherwise emails look like your booking page."
            checked={ownLook}
            onChange={(next) => {
              setOwnLook(next);
              if (next && !color) setColor(fallback.color);
            }}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Link to the logo">
                <Input type="url" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://" />
              </Field>
              <div className="flex items-end gap-3">
                <Field label="Colour" className="flex-1">
                  <Input value={color} onChange={(e) => setColor(e.target.value)} placeholder={fallback.color} />
                </Field>
                <input
                  type="color"
                  aria-label="Pick a colour"
                  value={/^#[0-9a-f]{6}$/i.test(color) ? color : fallback.color}
                  onChange={(e) => setColor(e.target.value)}
                  className="size-10 shrink-0 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-1"
                />
              </div>
            </div>
          </SwitchRow>
        </SectionCardBody>
        <SectionCardFooter>
          <Button type="button" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
            <Save className="size-3.5" />
            Save changes
          </Button>
        </SectionCardFooter>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Send strokeWidth={1.75} />}
          title="Send yourself a test"
          description="Uses what is saved, so save first."
        />
        <SectionCardBody>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              test.mutate();
            }}
          >
            <Field label="Your email address" className="flex-1">
              <Input type="email" required value={testTo} onChange={(e) => setTestTo(e.target.value)} />
            </Field>
            <Button type="submit" variant="outline" loading={test.isPending}>
              Send test
            </Button>
          </form>
        </SectionCardBody>
      </SectionCard>

      <EmailPreviewDialog open={previewing} onClose={() => setPreviewing(false)} />
    </div>
  );
}
