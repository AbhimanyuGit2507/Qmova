import React, { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { Plus, Pencil, Trash2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmModal } from '../modals/ConfirmModal';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';
import { cn } from '@/lib/utils';

export default function SlaPoliciesPage() {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [policyToDelete, setPolicyToDelete] = useState<{ id: string; name: string } | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    warningThresholdMins: 15,
    breachThresholdMins: 30,
    escalationPhones: '',
    serviceIds: [] as string[],
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  const { data: policies = [], isLoading } = useQuery({
    queryKey: ['sla-policies'],
    queryFn: () => fetchApi('/sla-policies'),
  });

  const createMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/sla-policies', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sla-policies'] });
      setIsEditing(null);
      toast.success('SLA Policy created');
    },
    onError: () => toast.error('Failed to create policy'),
  });

  const updateMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/sla-policies/${data.id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sla-policies'] });
      setIsEditing(null);
      toast.success('SLA Policy updated');
    },
    onError: () => toast.error('Failed to update policy'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/sla-policies/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sla-policies'] });
      toast.success('SLA Policy deleted');
    },
    onError: () => toast.error('Failed to delete policy'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...formData,
      escalationPhones: formData.escalationPhones
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p),
    };
    if (isEditing && isEditing !== 'new') {
      updateMutation.mutate({ id: isEditing, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (policy: AnyFixMe) => {
    setFormData({
      name: policy.name,
      warningThresholdMins: policy.warningThresholdMins,
      breachThresholdMins: policy.breachThresholdMins,
      escalationPhones: policy.escalationPhones?.join(', ') || '',
      serviceIds: policy.services?.map((s: AnyFixMe) => s.id) || [],
    });
    setIsEditing(policy.id);
  };

  const handleDelete = (policy: { id: string; name: string }) => {
    setPolicyToDelete(policy);
  };

  return (
    <div className="space-y-6">
      {isEditing && (
        <SectionCard>
          <SectionCardHeader
            icon={<Clock strokeWidth={1.75} />}
            title={isEditing === 'new' ? 'Create SLA Policy' : 'Edit SLA Policy'}
            description="Define wait-time warning and breach thresholds with WhatsApp escalation targets."
          />
          <form onSubmit={handleSubmit}>
            <SectionCardBody className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Policy Name" required>
                  <Input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Priority Care"
                  />
                </Field>

                <Field
                  label="Escalation WhatsApp Numbers"
                  hint="Comma-separated numbers with country code"
                >
                  <Input
                    type="text"
                    value={formData.escalationPhones}
                    onChange={(e) => setFormData({ ...formData, escalationPhones: e.target.value })}
                    placeholder="e.g. 14155552671, 14155552672"
                  />
                </Field>

                <Field label="Warning Threshold (Minutes)" required>
                  <Input
                    required
                    type="number"
                    min="1"
                    value={formData.warningThresholdMins}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        warningThresholdMins: parseInt(e.target.value, 10) || 1,
                      })
                    }
                  />
                </Field>

                <Field label="Breach Threshold (Minutes)" required>
                  <Input
                    required
                    type="number"
                    min="1"
                    value={formData.breachThresholdMins}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        breachThresholdMins: parseInt(e.target.value, 10) || 1,
                      })
                    }
                  />
                </Field>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-on-surface">Connected Services</p>
                {services.length === 0 ? (
                  <p className="text-xs text-on-surface-variant">No services available.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {services.map((svc: AnyFixMe) => {
                      const selected = formData.serviceIds.includes(svc.id);
                      return (
                        <label
                          key={svc.id}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                            selected
                              ? 'border-primary bg-info-soft text-primary'
                              : 'border-border bg-surface-container-low/50 text-on-surface hover:bg-surface-container',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setFormData((prev) => ({
                                ...prev,
                                serviceIds: checked
                                  ? [...prev.serviceIds, svc.id]
                                  : prev.serviceIds.filter((id) => id !== svc.id),
                              }));
                            }}
                            className="size-3.5 rounded border-input accent-primary"
                          />
                          <span>{svc.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </SectionCardBody>
            <SectionCardFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsEditing(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={createMutation.isPending || updateMutation.isPending}
              >
                Save Policy
              </Button>
            </SectionCardFooter>
          </form>
        </SectionCard>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<Clock strokeWidth={1.75} />}
          title="SLA Policies"
          description="Monitor waiting customers and trigger alerts when wait times pass your thresholds."
          actions={
            !isEditing ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setFormData({
                    name: '',
                    warningThresholdMins: 15,
                    breachThresholdMins: 30,
                    escalationPhones: '',
                    serviceIds: [],
                  });
                  setIsEditing('new');
                }}
              >
                <Plus className="size-3.5" strokeWidth={1.75} />
                New Policy
              </Button>
            ) : undefined
          }
        />
        <SectionCardBody className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : policies.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title="No SLA policies defined"
              description="Create an SLA policy and assign it to a service to monitor wait times and send automated WhatsApp escalations."
            />
          ) : (
            <div className="divide-y divide-border">
              {policies.map((policy: AnyFixMe) => (
                <div
                  key={policy.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-sm font-semibold text-on-surface">{policy.name}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge tone="warning" size="sm">
                        Warning: {policy.warningThresholdMins}m
                      </Badge>
                      <Badge tone="danger" size="sm">
                        Breach: {policy.breachThresholdMins}m
                      </Badge>
                      <Badge tone="neutral" size="sm">
                        {policy._count?.services || 0} Services
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleEdit(policy)}
                      aria-label={`Edit ${policy.name}`}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleDelete({ id: policy.id, name: policy.name })}
                      aria-label={`Delete ${policy.name}`}
                      className="text-outline hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      <ConfirmModal
        isOpen={!!policyToDelete}
        onClose={() => setPolicyToDelete(null)}
        onConfirm={() => {
          if (policyToDelete) {
            deleteMutation.mutate(policyToDelete.id);
            setPolicyToDelete(null);
          }
        }}
        title="Delete SLA Policy"
        description={`Are you sure you want to delete "${policyToDelete?.name}"? Any services using it will no longer have SLA monitoring.`}
        confirmText="Delete Policy"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
