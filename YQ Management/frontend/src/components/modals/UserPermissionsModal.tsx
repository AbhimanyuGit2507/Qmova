import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DEFAULT_JOB_TITLE, ROLE_DEFAULT_ACCESS, TEAM_ACTIONS, TEAM_PAGES, TEAM_ROLE_LABELS } from '@yq/shared';
import { useIndustry } from '@/hooks/useIndustry';
import { patientRecordAccess, withPatientRecordAccess, type PatientRecordAccess } from '@/lib/clinical-grant';
import { cn } from '@/lib/utils';
import { fetchApi } from '../../lib/api';
import PhoneInput from '../PhoneInput';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Notice,
  Tabs,
} from '../ui';

interface UserPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userToEdit: AnyFixMe;
  isCurrentUserOwner?: boolean;
  currentUserId?: string;
}

const PATIENT_RECORD_CHOICES: { id: PatientRecordAccess; label: string }[] = [
  { id: 'none', label: 'No access' },
  { id: 'view', label: 'View' },
  { id: 'edit', label: 'View and edit' },
];

const ROLES = [
  { id: 'STAFF', label: TEAM_ROLE_LABELS.STAFF, description: 'Serves their own customers on My Desk' },
  { id: 'MANAGER', label: TEAM_ROLE_LABELS.MANAGER, description: 'Welcomes, books and looks after the line' },
  { id: 'ADMIN', label: TEAM_ROLE_LABELS.ADMIN, description: 'Can open and change everything' },
];

const SETTINGS_PAGES = [
  { id: 'settings-workspace', label: 'Your business' },
  { id: 'settings-billing', label: 'Your Qmova plan' },
  { id: 'settings-team', label: 'Team and security' },
  { id: 'settings-members', label: 'Who can open which branch' },
  { id: 'settings-sso', label: 'Single sign-on' },
  { id: 'settings-operations', label: 'Branches, rooms and equipment' },
  { id: 'settings-integrations', label: 'WhatsApp, email and messages' },
  { id: 'settings-payments', label: 'Payments and tax' },
  { id: 'settings-staff-view', label: 'My Desk layouts' },
];

// Saved under older names before the pages were renamed.
const RENAMED: Record<string, string> = { customers: 'people', 'service-flow': 'journeys' };

type Choice = { id: string; label: string; description?: string };

/** A titled group of tick boxes (or radios) that edits one list of ids. */
function Choices({
  title,
  hint,
  options,
  chosen,
  onChange,
  radio,
}: {
  title: string;
  hint?: string;
  options: Choice[];
  chosen: string[];
  onChange: (id: string, on: boolean) => void;
  radio?: string;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-on-surface">{title}</legend>
      {hint && <p className="mt-0.5 text-xs text-on-surface-variant">{hint}</p>}
      <div className={cn('mt-2 grid grid-cols-1 gap-2', radio ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {options.map((o) => {
          const checked = chosen.includes(o.id);
          return (
            <label
              key={o.id}
              className={cn(
                'flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors',
                checked ? 'border-primary/50 bg-info-soft/40' : 'border-border hover:bg-surface-container-low',
              )}
            >
              <input
                type={radio ? 'radio' : 'checkbox'}
                name={radio}
                checked={checked}
                onChange={(e) => onChange(o.id, e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 text-sm text-on-surface">
                {o.label}
                {o.description && <span className="block text-xs text-on-surface-variant">{o.description}</span>}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** What one team member can do and see, and their details. */
export function UserPermissionsModal({
  isOpen,
  onClose,
  userToEdit: person,
  isCurrentUserOwner = false,
  currentUserId,
}: UserPermissionsModalProps) {
  const queryClient = useQueryClient();
  const industry = useIndustry();
  const [tab, setTab] = useState<'access' | 'details'>('access');
  const [name, setName] = useState<string>(person.name || '');
  const [title, setTitle] = useState<string>(person.title === DEFAULT_JOB_TITLE ? '' : person.title || '');
  const [phone, setPhone] = useState<string>(person.phone || '');
  const [role, setRole] = useState<string>(person.role || 'STAFF');
  const [locationIds, setLocationIds] = useState<string[]>(person.allowedLocationIds || []);
  const [serviceIds, setServiceIds] = useState<string[]>(person.allowedServiceIds || []);
  const [pages, setPages] = useState<string[]>(() =>
    ((person.allowedPages as string[]) || []).map((p) => RENAMED[p] ?? p),
  );
  const [transferring, setTransferring] = useState(false);
  const [typed, setTyped] = useState('');

  const { data: locations = [] } = useQuery<AnyFixMe[]>({
    queryKey: ['locations'],
    queryFn: async () => (await fetchApi<AnyFixMe[]>('/location')) ?? [],
    enabled: isOpen,
  });
  const { data: services = [] } = useQuery<AnyFixMe[]>({
    queryKey: ['services'],
    queryFn: async () => (await fetchApi<AnyFixMe[]>('/service')) ?? [],
    enabled: isOpen,
  });

  const who = person.name || person.email;
  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: ['staff'] });
    void queryClient.invalidateQueries({ queryKey: ['users'] });
    toast.success(message);
    onClose();
  };
  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/users/${person.id}/permissions`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          phone,
          role,
          allowedLocationIds: locationIds,
          allowedServiceIds: serviceIds,
          allowedPages: pages,
          ...(role === 'STAFF' && { title }),
        }),
      }),
    onSuccess: () => done(`Saved. ${who} can use this from their next click.`),
    onError: (e: Error) => toast.error(e.message || 'Could not save. Please try again.'),
  });
  const transfer = useMutation({
    mutationFn: () => fetchApi(`/users/${person.id}/transfer-ownership`, { method: 'POST' }),
    onSuccess: () => done(`${who} is now the owner.`),
    onError: (e: Error) => toast.error(e.message || 'Could not hand over the business.'),
  });

  const flip = (set: React.Dispatch<React.SetStateAction<string[]>>) => (id: string, on: boolean) =>
    set((list) => (on ? [...list, id] : list.filter((x) => x !== id)));
  const flipPage = flip(setPages);
  const limited = role === 'STAFF' || role === 'MANAGER';
  const records = patientRecordAccess(pages);
  const changesSettings = pages.some((p) => p.startsWith('settings-'));
  const [showSettings, setShowSettings] = useState(changesSettings);
  const canTransfer = isCurrentUserOwner && person.role !== 'OWNER' && person.id !== currentUserId;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !save.isPending && onClose()} size="lg" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{who}</DialogTitle>
        <DialogDescription>{person.email}</DialogDescription>
      </DialogHeader>
      <div className="shrink-0 border-b border-border px-5 py-2.5">
        <Tabs
          variant="pills"
          aria-label="Team member"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'access', label: 'Access' },
            { id: 'details', label: 'Details' },
          ]}
        />
      </div>

      <DialogBody className="space-y-6">
        {tab === 'details' && (
          <>
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            {role === 'STAFF' && (
              <Field
                label="Job title"
                hint={
                  industry.id === 'healthcare'
                    ? 'Sets up their My Desk. A nurse, doctor or other clinical title also opens patient notes.'
                    : 'Sets up their My Desk.'
                }
              >
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Senior nurse, stylist, mechanic"
                />
              </Field>
            )}
            <Field label="Phone">
              <PhoneInput value={phone} onChange={setPhone} className="w-full text-sm text-on-surface" />
            </Field>
          </>
        )}

        {tab === 'access' && (
          <>
            <Choices
              title="Role"
              radio="team-role"
              options={ROLES}
              chosen={[role]}
              onChange={(id) => {
                setRole(id);
                // A new role starts with what it needs; extra ticks already given stay.
                setPages((list) => [...new Set([...list, ...(ROLE_DEFAULT_ACCESS[id] ?? [])])]);
              }}
            />
            {!limited && (
              <Notice tone="info">
                They can open and change everything in every branch, including the team and billing.
              </Notice>
            )}
            {limited && (
              <>
                <Choices
                  title="What they can do"
                  options={[...TEAM_ACTIONS]}
                  chosen={pages}
                  onChange={flipPage}
                />
                <Choices title="Pages they can open" options={[...TEAM_PAGES]} chosen={pages} onChange={flipPage} />
                {locations.length > 1 && (
                  <Choices
                    title="Branches"
                    hint="Leave all unticked for every branch."
                    options={locations.map((l) => ({ id: l.id, label: l.name }))}
                    chosen={locationIds}
                    onChange={flip(setLocationIds)}
                  />
                )}
                {services.length > 1 && (
                  <Choices
                    title="Services"
                    hint="Leave all unticked for every service."
                    options={services.map((s) => ({ id: s.id, label: s.name }))}
                    chosen={serviceIds}
                    onChange={flip(setServiceIds)}
                  />
                )}
                {(industry.id === 'healthcare' || records !== 'none') && (
                  <Choices
                    title="Patient records"
                    hint="Notes, prescriptions and allergies. A clinical job title, such as nurse, always opens them."
                    radio="patient-records"
                    options={PATIENT_RECORD_CHOICES}
                    chosen={[records]}
                    onChange={(id) => setPages((list) => withPatientRecordAccess(list, id as PatientRecordAccess))}
                  />
                )}
                {showSettings ? (
                  <Choices
                    title="Settings they can change"
                    options={SETTINGS_PAGES}
                    chosen={pages}
                    onChange={flipPage}
                  />
                ) : (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowSettings(true)}>
                    Let them change settings
                  </Button>
                )}
              </>
            )}

            {canTransfer && (
              <div className="border-t border-border pt-4">
                {transferring ? (
                  <Notice tone="danger" icon={<AlertTriangle />} title={`Make ${who} the owner?`}>
                    <p>
                      They get full control, billing included, and you become an admin. You can&apos;t undo this yourself.
                    </p>
                    <Field label="Type TRANSFER to confirm" className="mt-3">
                      <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
                    </Field>
                    <div className="mt-3 flex gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => setTransferring(false)}>
                        Keep ownership
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={typed.trim().toUpperCase() !== 'TRANSFER'}
                        loading={transfer.isPending}
                        onClick={() => transfer.mutate()}
                      >
                        Transfer ownership
                      </Button>
                    </div>
                  </Notice>
                ) : (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setTransferring(true)}>
                    Transfer ownership to them
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="button" onClick={() => save.mutate()} loading={save.isPending}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
