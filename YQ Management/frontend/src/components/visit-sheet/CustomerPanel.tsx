import { useState } from 'react';
import { useIndustry } from '@/hooks/useIndustry';
import { AccessLog } from '../clinical/AccessLog';
import { LoadProblem } from '../offline/LoadProblem';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, MessageSquare, Pencil, ShieldAlert, Star } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { CustomerTimeline } from '@/components/customers/CustomerTimeline';
import { CustomerDataSection } from '@/components/customers/CustomerDataSection';
import { Badge, Button, Input, Skeleton, StatusBadge, Textarea } from '@/components/ui';
import { formatDateTime, getTicketLabel } from './helpers';
import { Section } from './parts';
import { useLocation } from '@/components/LocationContext';
import { locationZone } from '@/lib/branch-time';

function money(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

/**
 * The customer half of the drawer: profile, edit, block, notes, past visits,
 * reviews, activity timeline and data requests. Shared by every page.
 */
export function CustomerPanel({
  customerId,
  currentVisitId,
  onOpenVisit,
  onErased,
}: {
  customerId: string;
  /** Hidden from the past-visit list. */
  currentVisitId?: string;
  onOpenVisit?: (visit: AnyFixMe) => void;
  onErased?: () => void;
}) {
  const { allowedLocations, activeLocationId } = useLocation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const industry = useIndustry();
  const canManageData = ['OWNER', 'ADMIN', 'SUPER_ADMIN'].includes(user?.role ?? '');

  const { data: customer, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => fetchApi(`/customer/${customerId}`),
    enabled: !!customerId,
  });

  const [draftNotes, setNotes] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [showTimeline, setShowTimeline] = useState(false);

  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      fetchApi(`/customer/${customerId}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customer', customerId] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['inbox-dossier'] });
      toast.success('Customer updated');
      setEditing(false);
      setNotes(null);
    },
    onError: () => toast.error('Failed to update customer'),
  });

  if (isPending) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-20" />
        <Skeleton className="h-16" />
      </div>
    );
  }
  if (!customer && isError) {
    return <LoadProblem what="this customer" onRetry={() => void refetch()} retrying={isFetching} />;
  }
  if (!customer) return null;

  const notes = draftNotes ?? (customer.notes || '');
  const visits: AnyFixMe[] = customer.visits || [];
  const paid = visits.flatMap((v) => v.bookingPayments || []).filter((p: AnyFixMe) => p.status === 'SUCCEEDED');
  const totalPaid = paid.reduce((sum: number, p: AnyFixMe) => sum + (p.amount || 0), 0);
  const currency = paid[0]?.currency || 'ZAR';
  const rated = visits.filter((v) => v.rating !== null && v.rating !== undefined);
  const avgRating = rated.length ? rated.reduce((s, v) => s + Number(v.rating), 0) / rated.length : null;
  const past = visits.filter((v) => v.id !== currentVisitId).slice(0, 15);
  const waPhone = customer.phone ? customer.phone.replace(/[^0-9]/g, '') : '';

  return (
    <div className="flex flex-col gap-5">
      <Section
        title="Customer"
        action={
          !editing && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                setName(customer.name || '');
                setEmail(customer.email || '');
                setEditing(true);
              }}
            >
              <Pencil className="size-3.5" />
              Edit
            </Button>
          )
        }
      >
        {customer.isBlocked && (
          <p className="flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
            <ShieldAlert className="size-4" /> Blocked from booking
          </p>
        )}
        {editing ? (
          <div className="flex flex-col gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" />
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              aria-label="Email"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={update.isPending}
                onClick={() => update.mutate({ name: name.trim() || undefined, email: email.trim() || undefined })}
              >
                Save
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border p-3">
            <p className="truncate text-sm font-semibold text-on-surface">{customer.name || 'Unknown customer'}</p>
            <p className="truncate font-mono text-xs text-on-surface-variant">
              {[customer.phone, customer.email].filter(Boolean).join(' · ') || 'No contact details'}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {waPhone && (
                <a
                  href={`https://wa.me/${waPhone}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold text-success hover:bg-surface-container"
                >
                  <MessageSquare className="size-3.5" /> WhatsApp
                </a>
              )}
              {customer.email && (
                <a
                  href={`mailto:${customer.email}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold text-primary hover:bg-surface-container"
                >
                  <Mail className="size-3.5" /> Email
                </a>
              )}
              <Button
                size="sm"
                variant={customer.isBlocked ? 'destructive-soft' : 'outline'}
                disabled={update.isPending}
                onClick={() => update.mutate({ isBlocked: !customer.isBlocked })}
              >
                <ShieldAlert className="size-3.5" />
                {customer.isBlocked ? 'Unblock' : 'Block'}
              </Button>
            </div>
          </div>
        )}
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Visits" value={String(visits.length)} />
          <Stat label="Paid" value={totalPaid > 0 ? money(totalPaid, currency) : '—'} />
          <Stat label="Rating" value={avgRating ? `${avgRating.toFixed(1)} ★` : '—'} />
        </dl>
      </Section>

      <Section title="Private notes">
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (customer.notes || '') && update.mutate({ notes })}
          placeholder="Allergies, preferences, anything staff should know..."
          rows={3}
          aria-label="Private notes"
        />
        <p className="text-xs text-on-surface-variant">Only staff see these. Saved when you click away.</p>
      </Section>

      <Section title={`Past visits (${past.length})`}>
        {past.length === 0 ? (
          <p className="text-xs italic text-on-surface-variant">No other visits yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {past.map((v) => {
              const vPaid = v.bookingPayments?.find((p: AnyFixMe) => p.status === 'SUCCEEDED');
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => onOpenVisit?.(v)}
                    disabled={!onOpenVisit}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left transition-colors hover:border-primary/40 disabled:cursor-default"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-on-surface">
                        {v.service?.name || 'Visit'}
                      </span>
                      <span className="block font-mono text-xs text-on-surface-variant">
                        {formatDateTime(
                          v.scheduledTime || v.createdAt,
                          locationZone(allowedLocations, v.locationId, activeLocationId),
                        )} · {getTicketLabel(v)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {vPaid && (
                        <Badge tone="success" size="sm">
                          {money(vPaid.amount || 0, vPaid.currency || currency)}
                        </Badge>
                      )}
                      <StatusBadge status={v.currentState || v.status} size="sm" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {rated.length > 0 && (
        <Section title="Reviews">
          <ul className="flex flex-col gap-2">
            {rated.slice(0, 5).map((v) => (
              <li key={v.id} className="rounded-lg border border-border px-3 py-2 text-xs">
                <span className="flex items-center gap-1 font-semibold text-on-surface">
                  <Star className="size-3.5 fill-warning text-warning" />
                  {v.rating} / 5 · {v.service?.name || 'Visit'}
                </span>
                {v.feedbackText && <p className="mt-1 italic text-on-surface-variant">&ldquo;{v.feedbackText}&rdquo;</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="Activity"
        action={
          <Button size="xs" variant="ghost" onClick={() => setShowTimeline((s) => !s)}>
            {showTimeline ? 'Hide' : 'Show timeline'}
          </Button>
        }
      >
        {showTimeline && <CustomerTimeline customerId={customer.id} />}
      </Section>

      {canManageData && industry.uiFlags.showPrivacyBadge && <AccessLog customerId={customer.id} />}

      {canManageData && (
        <CustomerDataSection
          customerId={customer.id}
          name={customer.name}
          phone={customer.phone}
          erased={!!customer.erasedAt}
          onErased={onErased}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-2 py-2">
      <dt className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{label}</dt>
      <dd className="truncate font-mono text-sm font-semibold tabular-nums text-on-surface">{value}</dd>
    </div>
  );
}
