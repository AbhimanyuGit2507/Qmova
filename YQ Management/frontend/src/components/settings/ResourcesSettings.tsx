import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DoorOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { useLocation } from '../LocationContext';
import { useAuth } from '../AuthContext';
import { worksEverywhere } from '@/lib/access-scope';
import { ConfirmModal } from '../modals/ConfirmModal';
import {
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';
import { ServicePicker } from './ServicePicker';

const TYPES = ['Counter', 'Room', 'Equipment'];

interface Room {
  id: string;
  name: string;
  type: string | null;
  locationId: string | null;
  services: { id: string; name: string }[];
}

interface Draft {
  id?: string;
  name: string;
  type: string;
  locationId: string;
  serviceIds: string[];
}

export function ResourcesSettings() {
  const queryClient = useQueryClient();
  const { allowedLocations: branches } = useLocation();
  const everywhere = worksEverywhere(useAuth().user);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Room | null>(null);

  const { data: services = [] } = useQuery<{ id: string; name: string }[]>({
    queryKey: ['services'],
    queryFn: async () => (await fetchApi('/service')) ?? [],
  });
  const { data: rooms = [], isLoading } = useQuery<Room[]>({
    queryKey: ['resources'],
    queryFn: async () => (await fetchApi('/resource')) ?? [],
  });
  // The services remember which rooms they use.
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['resources'] });
    void queryClient.invalidateQueries({ queryKey: ['services'] });
  };

  const save = useMutation({
    mutationFn: ({ id, ...d }: Draft) =>
      fetchApi(id ? `/resource/${id}` : '/resource', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...d, name: d.name.trim(), locationId: d.locationId || null }),
      }),
    onSuccess: (_, d) => {
      refresh();
      setDraft(null);
      toast.success(`${d.name.trim()} saved`);
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Not saved. Please try again.'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => fetchApi(`/resource/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh();
      setDeleting(null);
      toast.success('Deleted');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Not deleted. Please try again.'),
  });

  const branchName = (id: string | null) => branches.find((b) => b.id === id)?.name ?? 'Every branch';

  return (
    <div className="space-y-6">
      {draft && (
        <SectionCard>
          <SectionCardHeader
            icon={<DoorOpen strokeWidth={1.75} />}
            title={draft.id ? 'Change room or equipment' : 'New room or equipment'}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(draft);
            }}
          >
            <SectionCardBody className="space-y-5">
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Name" required>
                  <Input
                    required
                    autoFocus
                    maxLength={80}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Room 1"
                  />
                </Field>
                <Field label="Type">
                  <select
                    value={draft.type}
                    onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                    className={cn(fieldBase, 'h-10 cursor-pointer')}
                  >
                    {[...new Set([...TYPES, draft.type])].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                {branches.length > 1 && (
                  <Field label="Branch">
                    <select
                      value={draft.locationId}
                      onChange={(e) => setDraft({ ...draft, locationId: e.target.value })}
                      className={cn(fieldBase, 'h-10 cursor-pointer')}
                    >
                      {everywhere ? (
                        <option value="">Every branch</option>
                      ) : (
                        <option value="" disabled>
                          Choose a branch
                        </option>
                      )}
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
              <ServicePicker
                label="Used for"
                services={services}
                value={draft.serviceIds}
                onChange={(serviceIds) => setDraft({ ...draft, serviceIds })}
              />
            </SectionCardBody>
            <SectionCardFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={save.isPending} disabled={!draft.name.trim()}>
                Save
              </Button>
            </SectionCardFooter>
          </form>
        </SectionCard>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<DoorOpen strokeWidth={1.75} />}
          title="Rooms and equipment"
          description="Pick one on a visit, and the lobby screen tells the customer where to go."
          actions={
            draft ? undefined : (
              <Button
                type="button"
                size="sm"
                onClick={() => setDraft({ name: '', type: 'Room', locationId: '', serviceIds: [] })}
              >
                <Plus className="size-3.5" />
                Add
              </Button>
            )
          }
        />
        <SectionCardBody className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : rooms.length === 0 ? (
            <EmptyState
              icon={<DoorOpen />}
              title="Nothing here yet"
              description="Add the rooms, counters or machines your team works with."
            />
          ) : (
            <ul className="divide-y divide-border">
              {rooms.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-on-surface">{r.name}</p>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      {[
                        r.type,
                        branches.length > 1 && branchName(r.locationId),
                        r.services.map((s) => s.name).join(', '),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Change ${r.name}`}
                      onClick={() =>
                        setDraft({
                          id: r.id,
                          name: r.name,
                          type: r.type || 'Room',
                          locationId: r.locationId ?? '',
                          serviceIds: r.services.map((s) => s.id),
                        })
                      }
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${r.name}`}
                      className="text-outline hover:bg-danger-soft hover:text-danger"
                      onClick={() => setDeleting(r)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>

      <ConfirmModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title={`Delete ${deleting?.name}?`}
        description="It is taken off the services and visits that use it."
        confirmText="Delete"
        variant="danger"
        isLoading={remove.isPending}
      />
    </div>
  );
}
