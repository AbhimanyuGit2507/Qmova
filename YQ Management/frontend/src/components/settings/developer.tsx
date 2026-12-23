import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, KeyRound } from 'lucide-react';
import { FeatureGuard } from '../guards/FeatureGuard';
import { toast } from 'sonner';
import { AuthStorage, fetchApi, getBackendUrl } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Field,
  Input,
  Notice,
  Skeleton,
} from '@/components/ui';

interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface CreatedKey extends ApiKeyRow {
  key: string;
}

const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

/** What a key may do. Reading is on unless the owner turns it off; changing data never is. */
const SCOPES: { id: string; label: string }[] = [
  { id: 'visits:read', label: 'Read visits' },
  { id: 'appointments:read', label: 'Read appointments' },
  { id: 'catalog:read', label: 'Read services and locations' },
  { id: 'visits:write', label: 'Add and cancel visits' },
];
const READ_SCOPES = SCOPES.filter((s) => s.id.endsWith(':read')).map((s) => s.id);
const scopeLabel = (id: string) => SCOPES.find((s) => s.id === id)?.label ?? id;

const KEYS_QUERY = ['developer', 'api-keys'] as const;

function keyStatus(k: ApiKeyRow): { label: string; tone: 'success' | 'neutral' | 'warning' } {
  if (k.revokedAt) return { label: 'Revoked', tone: 'neutral' };
  if (k.expiresAt && new Date(k.expiresAt) <= new Date()) return { label: 'Expired', tone: 'warning' };
  return { label: 'Active', tone: 'success' };
}

export default function DeveloperSettings() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(READ_SCOPES);
  // The plain key exists only in this response, so it is held here until dismissed.
  const [created, setCreated] = useState<CreatedKey | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const keysQuery = useQuery({
    queryKey: KEYS_QUERY,
    queryFn: () => fetchApi<{ keys: ApiKeyRow[] }>('/developer/api-keys'),
  });
  const keys = keysQuery.data?.keys ?? [];

  const createMutation = useMutation({
    mutationFn: (keyName: string) =>
      fetchApi<CreatedKey>('/developer/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: keyName, scopes }),
      }),
    onSuccess: (res) => {
      if (res) setCreated(res);
      setName('');
      setScopes(READ_SCOPES);
      queryClient.invalidateQueries({ queryKey: KEYS_QUERY });
    },
    onError: (err: Error) => toast.error(err.message || 'Could not create the key'),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/developer/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmRevoke(null);
      toast.success('Key revoked. Anything using it will stop working.');
      queryClient.invalidateQueries({ queryKey: KEYS_QUERY });
    },
    onError: (err: Error) => toast.error(err.message || 'Could not revoke the key'),
  });

  const copyKey = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.key);
      toast.success('Key copied');
    } catch {
      toast.error('Copy failed. Select the key and copy it by hand.');
    }
  };

  const exportAudit = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const token = AuthStorage.get();
      const res = await fetch(`${getBackendUrl()}/audit/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const baseUrl = getBackendUrl();

  return (
    <div className="flex flex-col gap-6">
      <FeatureGuard
        featureKey="apiAccess"
        featureName="Developer API Access"
        description="Generate scoped REST API keys and integrate external systems on Enterprise plans."
      >
      <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>API keys</CardTitle>
          <CardDescription>
            Let your own systems work with this workspace. Give each key only what it needs; you can
            revoke it at any time.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {created && (
            <Notice
              tone="success"
              title="Copy your key now. It won't be shown again."
              action={
                <Button size="sm" variant="secondary" onClick={copyKey}>
                  <Copy className="size-4" /> Copy
                </Button>
              }
            >
              <code className="mt-1 block break-all rounded-md bg-surface-container px-2 py-1 font-mono text-xs">
                {created.key}
              </code>
              <button
                type="button"
                className="mt-2 text-xs font-medium underline"
                onClick={() => setCreated(null)}
              >
                I&apos;ve saved it
              </button>
            </Notice>
          )}

          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) createMutation.mutate(name.trim());
            }}
          >
            <Field label="Key name" hint="For example: Reporting dashboard" className="w-full sm:max-w-sm">
              <Input
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                placeholder="What will use this key?"
              />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium text-on-surface">This key may</legend>
              {SCOPES.map((s) => (
                <label key={s.id} className="flex min-h-6 items-center gap-2 text-sm text-on-surface">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={scopes.includes(s.id)}
                    onChange={(e) =>
                      setScopes((prev) => (e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)))
                    }
                  />
                  {s.label}
                </label>
              ))}
            </fieldset>
            <Button
              type="submit"
              className="self-start"
              loading={createMutation.isPending}
              disabled={!name.trim() || scopes.length === 0}
            >
              <KeyRound className="size-4" /> Create key
            </Button>
          </form>

          {keysQuery.isLoading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : keys.length === 0 ? (
            <EmptyState
              icon={<KeyRound />}
              title="No API keys yet"
              description="Create a key to let another system read your visits."
            />
          ) : (
            <ul className="divide-y divide-outline-variant rounded-xl border border-outline-variant">
              {keys.map((k) => {
                const status = keyStatus(k);
                return (
                  <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-on-surface">{k.name}</p>
                      <p className="text-xs text-on-surface-variant">
                        <span className="font-mono">{k.prefix}…</span> · Created {formatDate(k.createdAt)} · Last
                        used {formatDate(k.lastUsedAt)}
                      </p>
                      <p className="text-xs text-on-surface-variant">{k.scopes.map(scopeLabel).join(', ')}</p>
                    </div>
                    <Badge tone={status.tone} size="sm">
                      {status.label}
                    </Badge>
                    {!k.revokedAt &&
                      (confirmRevoke === k.id ? (
                        <span className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            loading={revokeMutation.isPending}
                            onClick={() => revokeMutation.mutate(k.id)}
                          >
                            Revoke key
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmRevoke(null)}>
                            Keep
                          </Button>
                        </span>
                      ) : (
                        <Button size="sm" variant="destructive-soft" onClick={() => setConfirmRevoke(k.id)}>
                          Revoke
                        </Button>
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Using a key</CardTitle>
          <CardDescription>
            Send it as a bearer token. Results come back 50 at a time; pass the returned{' '}
            <code className="font-mono text-xs">nextCursor</code> as <code className="font-mono text-xs">after</code>{' '}
            for the next page.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-xl bg-surface-container px-4 py-3 font-mono text-xs leading-relaxed text-on-surface">
            {`curl "${baseUrl}/public-api/v1/visits?limit=50&status=COMPLETED" \\
  -H "Authorization: Bearer qk_live_…"`}
          </pre>
          <p className="mt-3 text-xs text-on-surface-variant">
            Also available: <code className="font-mono">/public-api/v1/visits/:id</code>. Filters:{' '}
            <code className="font-mono">status</code>, <code className="font-mono">from</code>,{' '}
            <code className="font-mono">to</code>, <code className="font-mono">locationId</code>.
          </p>
        </CardContent>
      </Card>
      </div>
      </FeatureGuard>

      <Card>
        <CardHeader>
          <CardTitle>Audit log export</CardTitle>
          <CardDescription>
            Download the workspace&apos;s audit trail as a CSV: who did what, when, and from where. Passwords,
            tokens, keys and clinical details are never stored in it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" onClick={exportAudit} loading={exporting}>
            <Download /> Download CSV
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
