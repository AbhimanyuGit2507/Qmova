import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, MoreHorizontal, UserX, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { bookedText } from '@/lib/booking-time';
import { fromBranchWall, toBranchWall } from '@/lib/branch-time';
import { useBranchZone } from '@/hooks/useBranchZone';
import { Button, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, Input } from '@/components/ui';
import type { VisitActionsController } from './useVisitActions';
import { canReschedule, isPureAppointment } from './helpers';

/** Local `YYYY-MM-DDTHH:mm` for a datetime-local input. */
function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The `⋯` button in the drawer footer: Reschedule, No-show, Cancel. */
export function MoreActions({ visit, controller }: { visit: AnyFixMe; controller: VisitActionsController }) {
  const [open, setOpen] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pureAppt = isPureAppointment(visit);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const item = (label: string, icon: ReactNode, onClick: () => void, danger = false) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        setOpen(false);
        onClick();
      }}
      className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-container ${danger ? 'text-danger' : 'text-on-surface'}`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div ref={ref} className="relative">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        title="More actions"
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal className="size-4" />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-10 mb-2 w-48 rounded-xl border border-border bg-popover p-1 shadow-lg"
        >
          {canReschedule(visit) && item('Reschedule', <CalendarClock className="size-4" />, () => setRescheduling(true))}
          {!pureAppt && item('Mark no-show', <UserX className="size-4" />, () => controller.requestNoShow(visit))}
          {item('Cancel visit', <XCircle className="size-4" />, () => controller.requestCancel(visit), true)}
        </div>
      )}
      {rescheduling && <RescheduleDialog visit={visit} onClose={() => setRescheduling(false)} />}
    </div>
  );
}

function RescheduleDialog({ visit, onClose }: { visit: AnyFixMe; onClose: () => void }) {
  const qc = useQueryClient();
  // Staff type and read branch time, whatever zone the device is in.
  const tz = useBranchZone(visit.locationId);
  const [{ initial, durationMs }] = useState(() => {
    const start = new Date(visit.scheduledTime || visit.scheduledStart || Date.now());
    const end = visit.scheduledEnd ? new Date(visit.scheduledEnd) : null;
    return {
      initial: toLocalInput(toBranchWall(start, tz)),
      durationMs:
        end && end > start ? end.getTime() - start.getTime() : (visit.service?.expectedDuration || 30) * 60_000,
    };
  });
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const next = fromBranchWall(new Date(value), tz);
    if (Number.isNaN(next.getTime())) return;
    setSaving(true);
    try {
      await fetchApi(`/appointments/${visit.appointmentId || visit.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          scheduledStart: next.toISOString(),
          scheduledEnd: new Date(next.getTime() + durationMs).toISOString(),
        }),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['appointments'] }),
        qc.invalidateQueries({ queryKey: ['schedule-view'] }),
        qc.invalidateQueries({ queryKey: ['visits'] }),
        qc.invalidateQueries({ queryKey: ['visit-detail'] }),
      ]);
      toast.success(`Booking moved to ${bookedText(next, tz)}`);
      onClose();
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Could not move this booking');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()} size="sm" flush>
      <DialogHeader>
        <DialogTitle>Reschedule booking</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-on-surface">
          New date and time
          <Input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Keep time
        </Button>
        <Button onClick={save} loading={saving}>
          Move booking
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
