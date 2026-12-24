import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  Input,
  Notice,
  Select,
  SelectItem,
  Skeleton,
  Textarea,
} from '@/components/ui';

type Protocol = 'OIDC' | 'SAML';
type JitRole = 'ADMIN' | 'MANAGER' | 'STAFF';

interface SsoResponse {
  connection: null | {
    protocol: Protocol;
    enabled: boolean;
    enforce: boolean;
    issuer: string | null;
    entryPoint: string | null;
    clientId: string | null;
    cert: string | null;
    allowedDomains: string[];
    jitProvisioning: boolean;
    jitDefaultRole: JitRole;
    hasClientSecret: boolean;
  };
  sp: { oidcRedirectUri: string; samlAcsUrl: string; samlEntityId: string };
}

const checkboxClass = 'size-4 rounded border-border accent-[var(--color-primary,#0284c7)]';

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-container px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-on-surface-variant">{label}</p>
        <p className="truncate font-mono text-xs text-on-surface">{value}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy ${label}`}
        onClick={() => {
          void navigator.clipboard.writeText(value);
          toast.success('Copied');
        }}
      >
        <Copy />
      </Button>
    </div>
  );
}

function SsoForm({ data }: { data: SsoResponse }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER' || user?.role === 'SUPER_ADMIN';

  const conn = data.connection;
  const [protocol, setProtocol] = useState<Protocol>(conn?.protocol ?? 'OIDC');
  const [enabled, setEnabled] = useState(conn?.enabled ?? false);
  const [enforce, setEnforce] = useState(conn?.enforce ?? false);
  const [issuer, setIssuer] = useState(conn?.issuer ?? '');
  const [entryPoint, setEntryPoint] = useState(conn?.entryPoint ?? '');
  const [clientId, setClientId] = useState(conn?.clientId ?? '');
  const [clientSecret, setClientSecret] = useState('');
  const [cert, setCert] = useState(conn?.cert ?? '');
  const [domains, setDomains] = useState((conn?.allowedDomains ?? []).join(', '));
  const [jit, setJit] = useState(conn?.jitProvisioning ?? false);
  const [jitRole, setJitRole] = useState<JitRole>(conn?.jitDefaultRole ?? 'STAFF');
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      fetchApi('/sso/connection', {
        method: 'PUT',
        body: JSON.stringify({
          protocol,
          enabled,
          ...(isOwner ? { enforce } : {}),
          issuer: protocol === 'OIDC' ? issuer : issuer || undefined,
          ...(protocol === 'SAML' ? { entryPoint, cert } : { clientId }),
          ...(protocol === 'OIDC' && clientSecret ? { clientSecret } : {}),
          allowedDomains: domains
            .split(/[\s,;]+/)
            .map((d) => d.trim())
            .filter(Boolean),
          jitProvisioning: jit,
          jitDefaultRole: jitRole,
        }),
      }),
    onSuccess: () => {
      toast.success('Single sign-on saved');
      void qc.invalidateQueries({ queryKey: ['sso-connection'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save'),
  });

  const remove = useMutation({
    mutationFn: () => fetchApi('/sso/connection', { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Single sign-on removed');
      void qc.invalidateQueries({ queryKey: ['sso-connection'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not remove'),
  });

  const sp = data.sp;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5" /> Single sign-on
            {conn && (
              <Badge tone={conn.enabled ? 'success' : 'neutral'}>
                {conn.enabled ? 'Enabled' : 'Disabled'}
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            Let your team sign in with your identity provider (OIDC or SAML 2.0). Only email domains you list can sign in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <Field label="Protocol">
              <Select value={protocol} onValueChange={(v) => v && setProtocol(v as Protocol)}>
                <SelectItem value="OIDC">OpenID Connect (recommended)</SelectItem>
                <SelectItem value="SAML">SAML 2.0</SelectItem>
              </Select>
            </Field>

            {protocol === 'OIDC' ? (
              <>
                <Field label="Issuer URL" hint="For example https://login.example.com. Discovery is read from /.well-known/openid-configuration.">
                  <Input value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="https://" />
                </Field>
                <Field label="Client ID">
                  <Input value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" />
                </Field>
                <Field
                  label="Client secret"
                  hint={conn?.hasClientSecret ? 'A secret is stored. Leave empty to keep it.' : 'Stored encrypted and never shown again.'}
                >
                  <Input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    autoComplete="new-password"
                    placeholder={conn?.hasClientSecret ? '••••••••' : ''}
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="IdP sign-in URL (SSO URL)">
                  <Input value={entryPoint} onChange={(e) => setEntryPoint(e.target.value)} placeholder="https://" />
                </Field>
                <Field label="IdP issuer / entity ID" hint="Optional. When set, responses from any other issuer are rejected.">
                  <Input value={issuer} onChange={(e) => setIssuer(e.target.value)} />
                </Field>
                <Field label="IdP signing certificate" hint="PEM or base64 of the X.509 certificate used to sign assertions.">
                  <Textarea rows={6} value={cert} onChange={(e) => setCert(e.target.value)} className="font-mono text-xs" />
                </Field>
              </>
            )}

            <Field label="Allowed email domains" hint="Comma separated, for example acme.com, acme.io. Public mailbox domains are not allowed.">
              <Input value={domains} onChange={(e) => setDomains(e.target.value)} placeholder="acme.com" />
            </Field>

            <label className="flex items-center gap-2 text-sm text-on-surface">
              <input type="checkbox" className={checkboxClass} checked={jit} onChange={(e) => setJit(e.target.checked)} />
              Create accounts automatically on first sign-in
            </label>
            {jit && (
              <Field label="Default role for new accounts">
                <Select value={jitRole} onValueChange={(v) => v && setJitRole(v as JitRole)}>
                  <SelectItem value="STAFF">Staff</SelectItem>
                  <SelectItem value="MANAGER">Manager</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </Select>
              </Field>
            )}

            <label className="flex items-center gap-2 text-sm text-on-surface">
              <input type="checkbox" className={checkboxClass} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              Enable single sign-on
            </label>
            <label className="flex items-center gap-2 text-sm text-on-surface">
              <input
                type="checkbox"
                className={checkboxClass}
                checked={enforce}
                disabled={!isOwner || !enabled}
                onChange={(e) => setEnforce(e.target.checked)}
              />
              Require SSO (turn off password and Google sign-in)
            </label>
            {enforce && (
              <Notice tone="warning" title="Before you enforce">
                Test a sign-in first. Owners can still sign in with a password as a break-glass option; everyone else must use SSO.
                {!isOwner && ' Only an owner can change this setting.'}
              </Notice>
            )}

            <div className="flex gap-3">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving...' : 'Save'}
              </Button>
              {conn && (
                <Button
                  type="button"
                  variant="destructive-soft"
                  disabled={remove.isPending}
                  onClick={() => setConfirmRemoveOpen(true)}
                >
                  Remove
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
      <ConfirmModal
        isOpen={confirmRemoveOpen}
        onClose={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          remove.mutate();
        }}
        title="Remove single sign-on?"
        description="Workspace members will go back to signing in with password or Google."
        confirmText="Remove SSO"
        variant="danger"
        isLoading={remove.isPending}
      />

      {sp && (
        <Card>
          <CardHeader>
            <CardTitle>Values for your identity provider</CardTitle>
            <CardDescription>Paste these into your OIDC app or SAML application.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {protocol === 'OIDC' ? (
              <CopyRow label="Redirect URI" value={sp.oidcRedirectUri} />
            ) : (
              <>
                <CopyRow label="ACS URL (Reply URL)" value={sp.samlAcsUrl} />
                <CopyRow label="SP Entity ID (Audience)" value={sp.samlEntityId} />
              </>
            )}
            <p className="text-xs text-on-surface-variant">
              Workspace members can sign in from the login page with &ldquo;Continue with SSO&rdquo; using their work email.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function SsoSettings() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery<SsoResponse | null>({
    queryKey: ['sso-connection'],
    queryFn: () => fetchApi<SsoResponse>('/sso/connection'),
  });
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (error || !data) {
    const errMsg = error instanceof Error ? error.message : 'Only owners and admins can manage single sign-on.';
    return (
      <Notice tone="danger" title="Could not load single sign-on">
        {errMsg}
      </Notice>
    );
  }
  const formKey = data.connection
    ? `${data.connection.protocol}:${data.connection.issuer ?? data.connection.entryPoint ?? 'configured'}`
    : 'new-sso';
  if (user?.role === 'OWNER') return <SsoForm key={formKey} data={data} />;
  return (
    <div className="space-y-4">
      <Notice tone="info" title="Only an owner can change single sign-on">
        You can see the settings here.
      </Notice>
      <fieldset disabled className="min-w-0">
        <SsoForm key={formKey} data={data} />
      </fieldset>
    </div>
  );
}
