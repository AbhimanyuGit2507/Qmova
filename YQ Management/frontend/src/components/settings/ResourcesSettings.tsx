import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { Box, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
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
  SectionCardHeader,
  Spinner,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

export function ResourcesSettings() {
  const queryClient = useQueryClient();

  const [newResourceName, setNewResourceName] = useState('');
  const [newResourceType, setNewResourceType] = useState('Counter');
  const [newResourceServiceIds, setNewResourceServiceIds] = useState<string[]>([]);

  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);
  const [editResourceName, setEditResourceName] = useState('');
  const [editResourceType, setEditResourceType] = useState('Counter');
  const [editResourceServiceIds, setEditResourceServiceIds] = useState<string[]>([]);
  const [resourceToDelete, setResourceToDelete] = useState<{ id: string; name: string } | null>(null);

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  const { data: resources = [], isLoading: resourcesLoading } = useQuery({
    queryKey: ['resources'],
    queryFn: () => fetchApi('/resource'),
  });

  const createResourceMutation = useMutation({
    mutationFn: (data: { name: string; type: string; serviceIds?: string[] }) =>
      fetchApi('/resource', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      setNewResourceName('');
      setNewResourceServiceIds([]);
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      toast.success('Resource added');
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to add resource'),
  });

  const updateResourceMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: AnyFixMe }) =>
      fetchApi(`/resource/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      setEditingResourceId(null);
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      toast.success('Resource updated');
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to update resource'),
  });

  const deleteResourceMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/resource/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      toast.success('Resource deleted');
    },
  });

  const handleCreateResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResourceName.trim()) return;
    createResourceMutation.mutate({
      name: newResourceName,
      type: newResourceType,
      serviceIds: newResourceServiceIds,
    });
  };

  const startEditResource = (res: AnyFixMe) => {
    setEditingResourceId(res.id);
    setEditResourceName(res.name || '');
    setEditResourceType(res.type || 'Counter');
    setEditResourceServiceIds(res.services?.map((s: AnyFixMe) => s.id) || []);
  };

  const handleUpdateResource = (id: string) => {
    if (!editResourceName.trim()) return;
    updateResourceMutation.mutate({
      id,
      data: {
        name: editResourceName,
        type: editResourceType,
        serviceIds: editResourceServiceIds,
      },
    });
  };

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<Box strokeWidth={1.75} />}
        title="Facility Resources"
        description="Configure counters, rooms, and equipment assigned to visitors during service."
      />

      <SectionCardBody className="space-y-5">
        <form
          onSubmit={handleCreateResource}
          className="space-y-3 rounded-xl border border-border bg-surface-container-low/50 p-4"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <Field label="Resource Name">
                <Input
                  type="text"
                  value={newResourceName}
                  onChange={(e) => setNewResourceName(e.target.value)}
                  placeholder="e.g. Counter 3, Exam Room A"
                />
              </Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Type">
                <select
                  value={newResourceType}
                  onChange={(e) => setNewResourceType(e.target.value)}
                  className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                >
                  <option value="Counter">Counter / Desk</option>
                  <option value="Room">Room</option>
                  <option value="Equipment">Equipment</option>
                  <option value="Staff">Staff Member</option>
                </select>
              </Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Link Services">
                <select
                  className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                  onChange={(e) => {
                    if (e.target.value && !newResourceServiceIds.includes(e.target.value)) {
                      setNewResourceServiceIds([...newResourceServiceIds, e.target.value]);
                    }
                    e.target.value = '';
                  }}
                >
                  <option value="">+ Add Service</option>
                  {services.map((s: AnyFixMe) => (
                    <option key={s.id} value={s.id} disabled={newResourceServiceIds.includes(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="md:col-span-2">
              <Button
                type="submit"
                block
                disabled={!newResourceName.trim()}
                loading={createResourceMutation.isPending}
              >
                <Plus className="size-4" />
                Add
              </Button>
            </div>
          </div>

          {newResourceServiceIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {newResourceServiceIds.map((sid) => {
                const srv = services.find((s: AnyFixMe) => s.id === sid);
                return srv ? (
                  <Badge key={sid} tone="info" size="sm">
                    <span>{srv.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewResourceServiceIds(newResourceServiceIds.filter((id) => id !== sid))
                      }
                      aria-label={`Remove ${srv.name}`}
                      className="ml-0.5 hover:opacity-75 cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ) : null;
              })}
            </div>
          )}
        </form>

        {resourcesLoading ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : resources.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
            <EmptyState
              icon={<Box />}
              title="No resources found"
              description="Add counters, rooms, or equipment above to assign them to customer visits."
            />
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {resources.map((res: AnyFixMe) => (
              <div
                key={res.id}
                className="flex flex-col gap-3 bg-card p-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingResourceId === res.id ? (
                  <div className="flex-1 grid grid-cols-1 gap-2.5 md:grid-cols-3">
                    <Input
                      type="text"
                      value={editResourceName}
                      onChange={(e) => setEditResourceName(e.target.value)}
                      placeholder="Name"
                      autoFocus
                    />
                    <select
                      value={editResourceType}
                      onChange={(e) => setEditResourceType(e.target.value)}
                      className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                    >
                      <option value="Counter">Counter / Desk</option>
                      <option value="Room">Room</option>
                      <option value="Equipment">Equipment</option>
                      <option value="Staff">Staff Member</option>
                    </select>
                    <div>
                      <select
                        className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                        onChange={(e) => {
                          if (e.target.value && !editResourceServiceIds.includes(e.target.value)) {
                            setEditResourceServiceIds([...editResourceServiceIds, e.target.value]);
                          }
                          e.target.value = '';
                        }}
                      >
                        <option value="">+ Link Service</option>
                        {services.map((s: AnyFixMe) => (
                          <option
                            key={s.id}
                            value={s.id}
                            disabled={editResourceServiceIds.includes(s.id)}
                          >
                            {s.name}
                          </option>
                        ))}
                      </select>
                      {editResourceServiceIds.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {editResourceServiceIds.map((sid) => {
                            const srv = services.find((s: AnyFixMe) => s.id === sid);
                            return srv ? (
                              <Badge key={sid} tone="info" size="sm">
                                <span>{srv.name}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditResourceServiceIds(
                                      editResourceServiceIds.filter((id) => id !== sid),
                                    )
                                  }
                                  className="ml-0.5 hover:opacity-75 cursor-pointer"
                                >
                                  <X className="size-3" />
                                </button>
                              </Badge>
                            ) : null;
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container text-primary">
                      <Box className="size-4" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-on-surface">{res.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                        <span>{res.type || 'Resource'}</span>
                        {res.services && res.services.length > 0 && (
                          <Badge tone="info" size="sm">
                            {res.services.length} Linked Service{res.services.length !== 1 ? 's' : ''}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {editingResourceId === res.id ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        onClick={() => handleUpdateResource(res.id)}
                        loading={updateResourceMutation.isPending}
                        aria-label="Save resource"
                        className="text-primary"
                      >
                        <Check className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setEditingResourceId(null)}
                        aria-label="Cancel editing"
                      >
                        <X className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <Badge
                        tone={res.status === 'AVAILABLE' || !res.status ? 'success' : 'warning'}
                        size="sm"
                      >
                        {res.status || 'AVAILABLE'}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => startEditResource(res)}
                        aria-label={`Edit ${res.name}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setResourceToDelete({ id: res.id, name: res.name })}
                        aria-label={`Delete ${res.name}`}
                        className="text-outline hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCardBody>

      <ConfirmModal
        isOpen={!!resourceToDelete}
        onClose={() => setResourceToDelete(null)}
        onConfirm={() => {
          if (resourceToDelete) {
            deleteResourceMutation.mutate(resourceToDelete.id);
            setResourceToDelete(null);
          }
        }}
        title="Delete Resource"
        description={`Are you sure you want to delete ${resourceToDelete?.name}?`}
        confirmText="Delete"
        variant="danger"
        isLoading={deleteResourceMutation.isPending}
      />
    </SectionCard>
  );
}
