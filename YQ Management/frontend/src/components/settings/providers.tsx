import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import {
  Plus,
  Trash2,
  MapPin,
  Briefcase,
  Pencil,
  ToggleLeft,
  ToggleRight,
  LayoutDashboard,
  Monitor,
  Copy,
  ExternalLink,
  Zap,
  Users,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import { ProviderModal } from '../modals/ProviderModal';
import { ConfirmModal } from '../modals/ConfirmModal';
import {
  Badge,
  Button,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';
import type { Staff } from '@yq/shared';

type Provider = Staff & {
  services?: { id: string; name: string }[];
  location?: { id: string; name: string };
  deskToken?: string | null;
};

function ProviderAvatar({ name, color }: { name: string; color?: string | null }) {
  const initial = name ? name.charAt(0).toUpperCase() : '?';
  return (
    <div
      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-white"
      style={color ? { backgroundColor: color } : undefined}
    >
      {initial}
    </div>
  );
}

export default function ProvidersSettings() {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [isProviderModalOpen, setIsProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<Provider | null>(null);
  const [providerToDelete, setProviderToDelete] = useState<{ id: string; name: string } | null>(null);

  const isAdmin = user?.role === 'OWNER' || user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const canManageProviders = isAdmin || user?.role === 'MANAGER';

  React.useEffect(() => {
    if (user && !isAdmin) {
      router.push('/dashboard');
    }
  }, [user, router, isAdmin]);

  const { data: providers = [], isLoading: isProvidersLoading } = useQuery<Provider[]>({
    queryKey: ['staffList'],
    queryFn: () => fetchApi('/staff') as Promise<Provider[]>,
    enabled: !!(isAdmin || canManageProviders),
    staleTime: 30000,
  });

  const deleteProviderMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/staff/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      toast.success('Provider removed');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to remove provider'),
  });

  const toggleProviderStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      fetchApi(`/staff/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      toast.success('Provider updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update'),
  });

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
  });

  const svl = tenant?.staffViewLayout;
  const templates: AnyFixMe[] = svl?.version === 2 ? svl.templates || [] : [];
  const assignments: Record<string, string> = svl?.version === 2 ? svl.assignments || {} : {};

  const assignTemplateMutation = useMutation({
    mutationFn: async ({ staffId, templateId }: { staffId: string; templateId: string }) => {
      const updatedAssignments = { ...assignments };
      if (!templateId) {
        delete updatedAssignments[staffId];
      } else {
        updatedAssignments[staffId] = templateId;
      }
      const updatedSvl = {
        version: 2,
        templates,
        assignments: updatedAssignments,
      };
      await fetchApi(`/tenant/${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ staffViewLayout: updatedSvl }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Station layout updated');
    },
    onError: (e: AnyFixMe) => toast.error(e?.message || 'Failed to update station layout'),
  });

  const generateDeskTokenMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/staff/${id}/desk-token`, { method: 'POST' }),
    onSuccess: (res: AnyFixMe) => {
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      if (res?.deskToken) {
        const url = `${window.location.origin}/staff-desk/${res.deskToken}`;
        navigator.clipboard.writeText(url);
        toast.success('Desk link generated and copied to clipboard!');
      }
    },
    onError: (e: AnyFixMe) => toast.error(e?.message || 'Failed to generate desk link'),
  });

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Users strokeWidth={1.75} />}
          title="On-Ground Staff"
          description="Bookable service providers (doctors, stylists, advisors, technicians) linked to your offerings."
          actions={
            canManageProviders ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingProvider(null);
                  setIsProviderModalOpen(true);
                }}
              >
                <Plus className="size-3.5" />
                Add Staff Member
              </Button>
            ) : undefined
          }
        />

        <SectionCardBody className="p-0">
          {isProvidersLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : providers.length === 0 ? (
            <EmptyState
              icon={<Briefcase />}
              title="No on-ground staff yet"
              description="Add bookable staff members to assign services and enable appointment scheduling."
              action={
                canManageProviders ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setEditingProvider(null);
                      setIsProviderModalOpen(true);
                    }}
                  >
                    <Plus className="size-3.5" />
                    Add First Staff Member
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {(providers as Provider[]).map((provider) => {
                const isActive = provider.status === 'ACTIVE';
                return (
                  <div
                    key={provider.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <ProviderAvatar name={provider.name} color={provider.color} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-on-surface">{provider.name}</span>
                          {provider.title && (
                            <span className="text-xs text-on-surface-variant">{provider.title}</span>
                          )}
                          <Badge tone={isActive ? 'success' : 'neutral'} size="sm" dot>
                            {isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
                          {provider.services && provider.services.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Briefcase className="size-3" />
                              {provider.services.slice(0, 3).map((s) => s.name).join(', ')}
                              {provider.services.length > 3 && ` +${provider.services.length - 3} more`}
                            </span>
                          )}
                          {provider.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {provider.location.name}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {templates.length > 0 && (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-container-low px-2.5 py-1 text-xs">
                              <LayoutDashboard className="size-3 shrink-0 text-primary" />
                              <span className="text-[11px] text-outline">Station:</span>
                              <select
                                value={assignments[provider.id] || ''}
                                onChange={(e) =>
                                  assignTemplateMutation.mutate({
                                    staffId: provider.id,
                                    templateId: e.target.value,
                                  })
                                }
                                disabled={!canManageProviders || assignTemplateMutation.isPending}
                                className="bg-transparent font-medium text-on-surface outline-none cursor-pointer text-xs"
                              >
                                <option value="">Default Layout</option>
                                {templates.map((tpl: AnyFixMe) => (
                                  <option key={tpl.id} value={tpl.id}>
                                    {tpl.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {provider.deskToken ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-info-soft px-2.5 py-1">
                              <Monitor className="size-3 shrink-0 text-primary" />
                              <span className="text-[11px] font-medium text-primary">Desk Kiosk</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const url = `${window.location.origin}/staff-desk/${provider.deskToken}`;
                                  navigator.clipboard.writeText(url);
                                  toast.success(`Desk link for ${provider.name} copied!`);
                                }}
                                title="Copy Kiosk URL"
                                className="rounded p-0.5 text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                              >
                                <Copy className="size-3" />
                              </button>
                              <a
                                href={`/staff-desk/${provider.deskToken}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open Station Desk"
                                className="rounded p-0.5 text-primary hover:bg-primary/10 transition-colors"
                              >
                                <ExternalLink className="size-3" />
                              </a>
                            </div>
                          ) : (
                            canManageProviders && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => generateDeskTokenMutation.mutate(provider.id)}
                                disabled={generateDeskTokenMutation.isPending}
                              >
                                <Zap className="size-3 text-warning" />
                                Enable Desk Link
                              </Button>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    {canManageProviders && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() =>
                            toggleProviderStatus.mutate({
                              id: provider.id,
                              status: isActive ? 'INACTIVE' : 'ACTIVE',
                            })
                          }
                          title={isActive ? 'Deactivate' : 'Activate'}
                          className={isActive ? 'text-success' : 'text-outline'}
                        >
                          {isActive ? <ToggleRight className="size-4" /> : <ToggleLeft className="size-4" />}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => {
                            setEditingProvider(provider);
                            setIsProviderModalOpen(true);
                          }}
                          aria-label={`Edit ${provider.name}`}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setProviderToDelete({ id: provider.id, name: provider.name })}
                          aria-label={`Remove ${provider.name}`}
                          className="text-outline hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      <ProviderModal
        isOpen={isProviderModalOpen}
        onClose={() => {
          setIsProviderModalOpen(false);
          setEditingProvider(null);
        }}
        provider={editingProvider}
      />

      <ConfirmModal
        isOpen={!!providerToDelete}
        onClose={() => setProviderToDelete(null)}
        onConfirm={() => {
          if (providerToDelete) {
            deleteProviderMutation.mutate(providerToDelete.id);
            setProviderToDelete(null);
          }
        }}
        title="Remove Staff Member"
        description={`Are you sure you want to remove ${providerToDelete?.name}?`}
        confirmText="Remove"
        variant="danger"
        isLoading={deleteProviderMutation.isPending}
      />
    </div>
  );
}
