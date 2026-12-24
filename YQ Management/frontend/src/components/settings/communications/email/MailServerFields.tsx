import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Button, Field, Input, Notice, Switch } from '@/components/ui';
import type { MailServerForm } from './types';

const PRESETS = [
  { label: 'Gmail', host: 'smtp.gmail.com', port: '587', secure: false },
  { label: 'Microsoft 365', host: 'smtp.office365.com', port: '587', secure: false },
  { label: 'Zoho', host: 'smtp.zoho.com', port: '465', secure: true },
];

/** A business sending through its own mailbox. */
export function MailServerFields({
  server,
  onChange,
  hasPassword,
}: {
  server: MailServerForm;
  onChange: (patch: Partial<MailServerForm>) => void;
  hasPassword: boolean;
}) {
  const test = useMutation({
    mutationFn: () =>
      fetchApi('/communication/email/smtp/test', {
        method: 'POST',
        body: JSON.stringify(mailServerPayload(server)),
      }) as Promise<{ success: boolean; error?: string }>,
    onSuccess: (res) =>
      res.success ? toast.success('It works. Save to start using it.') : toast.error(res.error || 'It did not work.'),
    onError: (err: AnyFixMe) => toast.error(err?.message || 'It did not work.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-on-surface-variant">Fill in for:</span>
        {PRESETS.map(({ label, ...preset }) => (
          <Button key={label} type="button" variant="outline" size="sm" onClick={() => onChange(preset)}>
            {label}
          </Button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Email address you sign in with">
          <Input
            type="email"
            autoComplete="off"
            value={server.user}
            onChange={(e) => onChange({ user: e.target.value })}
            placeholder="hello@yourbusiness.co.za"
          />
        </Field>
        <Field
          label="App password"
          hint={hasPassword ? 'Saved. Type a new one only to change it.' : 'Not your normal password. Your mail provider makes one for you.'}
        >
          <Input
            type="password"
            autoComplete="new-password"
            value={server.pass}
            onChange={(e) => onChange({ pass: e.target.value })}
            placeholder={hasPassword ? '••••••••' : ''}
          />
        </Field>
        <Field label="Mail server" hint="Your mail provider calls this the SMTP server.">
          <Input value={server.host} onChange={(e) => onChange({ host: e.target.value })} placeholder="smtp.gmail.com" />
        </Field>
        <Field label="Port">
          <Input
            type="number"
            inputMode="numeric"
            value={server.port}
            onChange={(e) => onChange({ port: e.target.value, secure: e.target.value === '465' })}
          />
        </Field>
        <Field label="Send from another address (optional)" hint="Only if your mail provider allows it.">
          <Input
            type="email"
            value={server.from}
            onChange={(e) => onChange({ from: e.target.value })}
            placeholder={server.user || 'bookings@yourbusiness.co.za'}
          />
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm text-on-surface md:mt-6">
          <Switch
            checked={server.secure}
            onCheckedChange={(secure) => onChange({ secure })}
            aria-label="Secure from the start (port 465)"
          />
          Secure from the start (port 465)
        </label>
      </div>
      {/gmail/i.test(server.host) && (
        <Notice tone="info">
          Gmail stops after about 500 emails a day, or 2,000 with Google Workspace. Busy businesses should let Qmova send.
        </Notice>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={!server.host || !server.user || (!server.pass && !hasPassword)}
        loading={test.isPending}
        onClick={() => test.mutate()}
      >
        Check that it works
      </Button>
    </div>
  );
}

export function mailServerPayload(server: MailServerForm) {
  return {
    host: server.host.trim(),
    port: Number(server.port) || 587,
    user: server.user.trim(),
    pass: server.pass || undefined,
    secure: server.secure,
    from: server.from.trim() || undefined,
  };
}
