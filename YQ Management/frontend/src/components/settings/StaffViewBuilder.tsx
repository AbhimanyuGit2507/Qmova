import React, { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  resolveCanonicalIndustry,
  type StationMode,
} from '@yq/shared';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Dumbbell,
  Grip,
  Layout,
  LayoutDashboard,
  Monitor,
  Pencil,
  Plus,
  Save,
  Scissors,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Trash2,
  Users,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { fetchApi } from '../../lib/api';
import { mergeOnGroundStaff } from '../../lib/staff-list';
import { cn } from '@/lib/utils';
import { WIDGET_MAP } from '../my-desk/WidgetRegistry';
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
  fieldBase,
} from '../ui';

interface WidgetConfig {
  id: string;
  type: string;
  position: { colSpan: number; rowSpan: number };
}

interface DeskTemplate {
  id: string;
  name: string;
  color: string;
  description?: string;
  industry?: string;
  role?: string;
  stationLabel?: string;
  mode?: StationMode;
  timerPresetsMinutes?: number[];
  quickNoteChips?: string[];
  layout: WidgetConfig[];
}

interface StaffViewData {
  version: 2;
  templates: DeskTemplate[];
  assignments: Record<string, string>;
}

type OnGroundStaff = {
  id: string;
  name: string;
  title?: string;
  color?: string;
  status: string;
  deskToken?: string | null;
  userId?: string | null;
  services?: { id: string; name: string }[];
};

const WIDGET_LABELS: Record<string, string> = {
  CurrentTicketWidget: 'Active Ticket Card',
  CustomerHistoryWidget: 'Customer History & Notice',
  CustomFormWidget: 'Quick Visit Notes',
  QueueGridWidget: 'Live Queue Board',
  ScheduleWidget: "Today's Appointments",
  ClinicalNotesWidget: 'Clinical SOAP Notes & Vitals',
  PrescriptionWidget: 'e-Prescription (Rx)',
  TeamCommsWidget: 'Team Internal Chat',
  VisitPipelineWidget: 'Live Stage Pipeline (VisitStep)',
  StructuredRecordWidget: 'Structured Record / Checklist',
};

const WIDGET_DESCRIPTIONS: Record<string, string> = {
  CurrentTicketWidget: 'Shows the active visit/ticket being served.',
  CustomerHistoryWidget: 'Shows past visit history & editable Staff Notice.',
  CustomFormWidget: 'Records and syncs visit & shift handoff notes.',
  QueueGridWidget: 'Displays live active tickets with filters & quick completion.',
  ScheduleWidget: "Shows today's appointment schedule with quick check-in.",
  ClinicalNotesWidget: 'Lets clinical staff add and view SOAP notes & vitals.',
  PrescriptionWidget: 'Manage and send e-prescriptions to patients.',
  TeamCommsWidget: 'Internal staff-to-staff & front-desk chat with ticket tagging.',
  VisitPipelineWidget: 'Advance, redeem, skip, or restore multi-step journey stages live.',
  StructuredRecordWidget: 'Schema-driven Vitals, Inspection, Color Formula, KYC, or Order card with voice dictation.',
};

const AVAILABLE_WIDGETS = Object.keys(WIDGET_MAP).map((key) => ({
  id: key,
  name: WIDGET_LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').trim(),
  description: WIDGET_DESCRIPTIONS[key] ?? 'A useful station widget.',
}));

const TEMPLATE_COLORS = [
  '#0284C7',
  '#7C3AED',
  '#059669',
  '#D97706',
  '#DC2626',
  '#DB2777',
  '#0891B2',
  '#4F46E5',
  '#65A30D',
  '#9333EA',
];

interface PresetCategory {
  label: string;
  icon: React.ElementType;
  color: string;
  presets: DeskTemplate[];
}

const PRESET_CATEGORIES: PresetCategory[] = [
  {
    label: 'Healthcare & Clinic',
    icon: Stethoscope,
    color: '#059669',
    presets: [
      {
        id: 'preset-doctor',
        name: 'Doctor Station',
        color: '#059669',
        industry: 'healthcare',
        role: 'Doctor / Physician',
        description: 'Full clinical workflow — active patient, notes & prescriptions',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'cn-1', type: 'ClinicalNotesWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'px-1', type: 'PrescriptionWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'ch-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
        ],
      },
      {
        id: 'preset-nurse',
        name: 'Nurse Station',
        color: '#0891B2',
        industry: 'healthcare',
        role: 'Nurse / Care Assistant',
        description: 'Queue overview + patient history for triage and care',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'ch-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'cn-1', type: 'ClinicalNotesWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
      {
        id: 'preset-reception-clinic',
        name: 'Clinic Reception',
        color: '#7C3AED',
        industry: 'healthcare',
        role: 'Receptionist',
        description: 'Front desk — check-in queue, appointments & history',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
      {
        id: 'preset-lab',
        name: 'Lab Technician',
        color: '#D97706',
        industry: 'healthcare',
        role: 'Lab Technician',
        description: 'Sample queue management with custom form for lab results',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'cf-1', type: 'CustomFormWidget', position: { colSpan: 3, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    label: 'Restaurant & Hospitality',
    icon: UtensilsCrossed,
    color: '#DC2626',
    presets: [
      {
        id: 'preset-chef',
        name: 'Kitchen Station',
        color: '#DC2626',
        industry: 'restaurant',
        role: 'Chef / Cook',
        description: 'Full-screen order queue for kitchen operations',
        layout: [{ id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 3, rowSpan: 2 } }],
      },
      {
        id: 'preset-waiter',
        name: 'Waiter Desk',
        color: '#D97706',
        industry: 'restaurant',
        role: 'Waiter / Server',
        description: 'Table ticket view + active order at a glance',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
      {
        id: 'preset-host',
        name: "Host / Maître D'",
        color: '#7C3AED',
        industry: 'restaurant',
        role: 'Host / Seating',
        description: 'Queue management for walk-ins and reservations',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 3, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    label: 'Salon & Beauty',
    icon: Scissors,
    color: '#DB2777',
    presets: [
      {
        id: 'preset-barber',
        name: 'Barber / Stylist',
        color: '#DB2777',
        industry: 'salon',
        role: 'Barber / Hair Stylist',
        description: 'Personal appointment schedule + active client info',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 2, rowSpan: 2 } },
        ],
      },
      {
        id: 'preset-beauty-reception',
        name: 'Salon Reception',
        color: '#9333EA',
        industry: 'salon',
        role: 'Receptionist',
        description: 'Walk-in queue + appointment management',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 3, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    label: 'Fitness & Gym',
    icon: Dumbbell,
    color: '#4F46E5',
    presets: [
      {
        id: 'preset-trainer',
        name: 'Personal Trainer',
        color: '#4F46E5',
        industry: 'fitness',
        role: 'Personal Trainer',
        description: 'Client schedule + session history for training sessions',
        layout: [
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 2, rowSpan: 2 } },
          { id: 'ch-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 2 } },
        ],
      },
      {
        id: 'preset-gym-reception',
        name: 'Gym Check-in Desk',
        color: '#0284C7',
        industry: 'fitness',
        role: 'Front Desk',
        description: 'Full queue overview for member check-in',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'ch-1', type: 'CustomerHistoryWidget', position: { colSpan: 3, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    label: 'Retail & Service',
    icon: ShoppingCart,
    color: '#65A30D',
    presets: [
      {
        id: 'preset-counter',
        name: 'Service Counter',
        color: '#65A30D',
        industry: 'retail',
        role: 'Counter Staff',
        description: 'Minimal — current ticket + queue at a glance',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
        ],
      },
      {
        id: 'preset-technician',
        name: 'Technician / Repair',
        color: '#D97706',
        industry: 'retail',
        role: 'Technician',
        description: 'Work orders queue + custom job notes form',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'qg-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
          { id: 'cf-1', type: 'CustomFormWidget', position: { colSpan: 3, rowSpan: 1 } },
        ],
      },
    ],
  },
  {
    label: 'Education & Admin',
    icon: BookOpen,
    color: '#0891B2',
    presets: [
      {
        id: 'preset-advisor',
        name: 'Advisor Desk',
        color: '#0891B2',
        industry: 'education',
        role: 'Student Advisor',
        description: 'Student queue + meeting schedule for advisors',
        layout: [
          { id: 'ct-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
          { id: 'sc-1', type: 'ScheduleWidget', position: { colSpan: 1, rowSpan: 1 } },
          { id: 'ch-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
        ],
      },
    ],
  },
];

function TemplateColorDot({ color }: { color: string }) {
  return <div className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

function RoleTag({ role }: { role?: string }) {
  if (!role) return null;
  return (
    <Badge tone="neutral" variant="outline" size="sm">
      {role}
    </Badge>
  );
}

function WidgetChip({
  widget,
  index,
  total,
  onMove,
  onRemove,
  onUpdateSpan,
}: {
  widget: WidgetConfig;
  index: number;
  total: number;
  onMove: (dir: 'up' | 'down') => void;
  onRemove: () => void;
  onUpdateSpan: (field: 'colSpan' | 'rowSpan', val: number) => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 sm:flex-row sm:items-center">
      <div className="flex shrink-0 flex-col gap-0.5">
        <button
          type="button"
          onClick={() => onMove('up')}
          disabled={index === 0}
          aria-label="Move widget up"
          className="cursor-pointer rounded p-0.5 text-on-surface-variant hover:bg-surface-container disabled:opacity-25"
        >
          <ChevronUp className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onMove('down')}
          disabled={index === total - 1}
          aria-label="Move widget down"
          className="cursor-pointer rounded p-0.5 text-on-surface-variant hover:bg-surface-container disabled:opacity-25"
        >
          <ChevronDown className="size-4" />
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-on-surface">
          {widget.type.replace(/([A-Z])/g, ' $1').trim()}
        </p>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          {WIDGET_DESCRIPTIONS[widget.type] ?? ''}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-on-surface-variant">
          <span>Cols</span>
          <select
            value={widget.position.colSpan}
            onChange={(e) => onUpdateSpan('colSpan', +e.target.value)}
            className={cn(fieldBase, 'h-7 w-auto cursor-pointer px-2 text-xs')}
          >
            <option value={1}>1 — 33%</option>
            <option value={2}>2 — 66%</option>
            <option value={3}>3 — 100%</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-on-surface-variant">
          <span>Rows</span>
          <select
            value={widget.position.rowSpan}
            onChange={(e) => onUpdateSpan('rowSpan', +e.target.value)}
            className={cn(fieldBase, 'h-7 w-auto cursor-pointer px-2 text-xs')}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </label>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onRemove}
          aria-label="Remove widget"
          className="text-on-surface-variant hover:text-danger"
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

let _idCounter = 0;
function makeId(prefix: string): string {
  _idCounter += 1;
  return `${prefix}-${_idCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

function LayoutPreview({ layout, color }: { layout: WidgetConfig[]; color: string }) {
  if (layout.length === 0) {
    return (
      <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-border">
        <Grip className="size-4 text-on-surface-variant" />
      </div>
    );
  }
  return (
    <div className="grid h-16 grid-cols-3 gap-1 overflow-hidden rounded-lg">
      {layout.slice(0, 4).map((w, i) => (
        <div
          key={i}
          className="flex items-center justify-center truncate rounded-md px-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-white"
          style={{
            backgroundColor: `${color}cc`,
            gridColumn:
              w.position.colSpan > 1 ? `span ${Math.min(w.position.colSpan, 3)}` : undefined,
          }}
        >
          {w.type
            .replace(/Widget$/, '')
            .replace(/([A-Z])/g, ' $1')
            .trim()
            .split(' ')[0]}
        </div>
      ))}
    </div>
  );
}

export default function StaffViewSettings() {
  const { refetch: refetchAuth } = useAuth();
  const queryClient = useQueryClient();
  const [tenantBusinessType, setTenantBusinessType] = useState('');
  const [data, setData] = useState<StaffViewData>({ version: 2, templates: [], assignments: {} });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [view, setView] = useState<'templates' | 'editor' | 'assign' | 'presets'>('templates');
  const [editingTemplate, setEditingTemplate] = useState<DeskTemplate | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editColor, setEditColor] = useState(TEMPLATE_COLORS[0]);
  const [editMode, setEditMode] = useState<StationMode>('split');
  const [editStationLabel, setEditStationLabel] = useState('');
  const [editLayout, setEditLayout] = useState<WidgetConfig[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [presetsCategory, setPresetsCategory] = useState<PresetCategory | null>(null);

  const [assignTemplate, setAssignTemplate] = useState<DeskTemplate | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const t = await fetchApi('/tenant/me');
        setTenantBusinessType(t.businessType || '');
        const raw = t.staffViewLayout;
        if (raw && raw.version === 2) {
          setData(raw as StaffViewData);
        } else if (Array.isArray(raw) && raw.length > 0) {
          setData({
            version: 2,
            templates: [{ id: 'migrated-default', name: 'Default Layout', color: '#0284C7', layout: raw }],
            assignments: {},
          });
        }
      } catch {
        toast.error('Failed to load settings');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const save = useCallback(
    async (payload: StaffViewData, silent = false): Promise<boolean> => {
      setSaving(true);
      try {
        const res = await fetchApi('/tenant/me/staff-view', {
          method: 'PATCH',
          body: JSON.stringify({ staffViewLayout: payload }),
        });
        setData(res?.staffViewLayout ?? payload);
        if (!silent) toast.success('Saved!');
        queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
        await refetchAuth();
        return true;
      } catch (err: AnyFixMe) {
        toast.error(err?.message || 'Failed to save');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [refetchAuth, queryClient],
  );

  const handleAutoSeed = async () => {
    setSaving(true);
    try {
      const industry = resolveCanonicalIndustry(tenantBusinessType);
      const seededTemplates: DeskTemplate[] = industry.roles.map((r, idx) => ({
        id: makeId('template'),
        name: r.stationLabel,
        color: TEMPLATE_COLORS[idx % TEMPLATE_COLORS.length],
        description: `${r.label} — ${industry.label}`,
        industry: industry.id,
        role: r.id,
        stationLabel: r.stationLabel,
        mode: r.mode,
        timerPresetsMinutes: r.timerPresetsMinutes,
        quickNoteChips: r.quickNoteChips,
        layout: r.widgets.map((w) => ({
          id: `${w.id}-${idx}`,
          type: w.type,
          position: w.position,
        })),
      }));

      const [staffList, users] = await Promise.all([
        fetchApi('/staff').catch(() => []) as Promise<OnGroundStaff[]>,
        fetchApi('/users').catch(() => []) as Promise<AnyFixMe[]>,
      ]);
      const assignments: Record<string, string> = {};
      const primaryTplId = seededTemplates[0]?.id;

      if (primaryTplId) {
        (staffList || []).forEach((s) => {
          assignments[s.id] = primaryTplId;
          if (s.userId) assignments[s.userId] = primaryTplId;
        });
        (users || [])
          .filter((u: AnyFixMe) => u.role === 'STAFF')
          .forEach((u: AnyFixMe) => {
            assignments[u.id] = primaryTplId;
          });
      }

      const payload: StaffViewData = {
        version: 2,
        templates: seededTemplates,
        assignments,
      };

      const ok = await save(payload);
      if (ok) {
        toast.success(`Loaded ${seededTemplates.length} station layouts for ${industry.label}!`);
      }
    } catch {
      toast.error('Failed to auto-seed templates');
    } finally {
      setSaving(false);
    }
  };

  const openNew = () => {
    const id = makeId('template');
    setEditingTemplate({ id, name: 'New Layout', color: TEMPLATE_COLORS[0], layout: [] });
    setEditName('New Layout');
    setEditDesc('');
    setEditColor(TEMPLATE_COLORS[0]);
    setEditMode('split');
    setEditStationLabel('');
    setEditLayout([]);
    setIsDirty(false);
    setView('editor');
  };

  const openEdit = (t: DeskTemplate) => {
    setEditingTemplate(t);
    setEditName(t.name);
    setEditDesc(t.description ?? '');
    setEditColor(t.color);
    setEditMode(t.mode || 'split');
    setEditStationLabel(t.stationLabel ?? '');
    setEditLayout(JSON.parse(JSON.stringify(t.layout)));
    setIsDirty(false);
    setView('editor');
  };

  const openPreset = (preset: DeskTemplate) => {
    const id = makeId('template');
    const newT: DeskTemplate = {
      ...preset,
      id,
      layout: JSON.parse(JSON.stringify(preset.layout)),
    };
    setEditingTemplate(newT);
    setEditName(newT.name);
    setEditDesc(newT.description ?? '');
    setEditColor(newT.color);
    setEditMode(newT.mode || 'split');
    setEditStationLabel(newT.stationLabel ?? '');
    setEditLayout(newT.layout);
    setIsDirty(true);
    setView('editor');
  };

  const saveTemplate = async () => {
    if (!editingTemplate) return;
    const t: DeskTemplate = {
      ...editingTemplate,
      id: editingTemplate.id,
      name: editName.trim() || 'Untitled',
      color: editColor,
      description: editDesc,
      mode: editMode,
      stationLabel: editStationLabel.trim() || undefined,
      layout: editLayout,
    };
    const existing = data.templates.find((x) => x.id === t.id);
    const templates = existing
      ? data.templates.map((x) => (x.id === t.id ? t : x))
      : [...data.templates, t];
    const ok = await save({ ...data, templates });
    if (ok) {
      setIsDirty(false);
      setView('templates');
    }
  };

  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<DeskTemplate | null>(null);
  const deleteTemplate = async (id: string) => {
    const templates = data.templates.filter((t) => t.id !== id);
    const assignments = { ...data.assignments };
    Object.keys(assignments).forEach((uid) => {
      if (assignments[uid] === id) delete assignments[uid];
    });
    await save({ ...data, templates, assignments });
  };

  const duplicateTemplate = (t: DeskTemplate) => {
    const id = makeId('template');
    const newT: DeskTemplate = {
      ...t,
      id,
      name: `${t.name} (Copy)`,
      layout: JSON.parse(JSON.stringify(t.layout)),
    };
    setEditingTemplate(newT);
    setEditName(newT.name);
    setEditDesc(newT.description ?? '');
    setEditColor(newT.color);
    setEditLayout(newT.layout);
    setIsDirty(true);
    setView('editor');
  };

  const addWidget = (type: string) => {
    const w: WidgetConfig = { id: makeId(type), type, position: { colSpan: 1, rowSpan: 1 } };
    setEditLayout((l) => [...l, w]);
    setIsDirty(true);
  };

  const removeWidget = (i: number) => {
    setEditLayout((l) => l.filter((_, idx) => idx !== i));
    setIsDirty(true);
  };

  const moveWidget = (i: number, dir: 'up' | 'down') => {
    const j = dir === 'up' ? i - 1 : i + 1;
    setEditLayout((l) => {
      const n = [...l];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    setIsDirty(true);
  };

  const updateSpan = (i: number, field: 'colSpan' | 'rowSpan', val: number) => {
    setEditLayout((l) =>
      l.map((w, idx) => (idx === i ? { ...w, position: { ...w.position, [field]: val } } : w)),
    );
    setIsDirty(true);
  };

  const { data: onGroundStaff = [] } = useQuery<OnGroundStaff[]>({
    queryKey: ['staffListUnified'],
    queryFn: async () => {
      const [legacyStaff, users] = await Promise.all([
        fetchApi('/staff').catch(() => []) as Promise<AnyFixMe[]>,
        fetchApi('/users').catch(() => []) as Promise<AnyFixMe[]>,
      ]);

      const staffUsers: OnGroundStaff[] = (users || [])
        .filter((u: AnyFixMe) => u.role === 'STAFF')
        .map((u: AnyFixMe) => ({
          id: u.id,
          name: u.name || u.email?.split('@')[0] || 'Staff Specialist',
          title: u.title || 'Staff Specialist',
          status: (u.status as 'ACTIVE' | 'INACTIVE') || 'ACTIVE',
          color: u.color || '#10b981',
          deskToken: u.deskToken,
          services: u.services || [],
          location: u.location,
          userId: u.id,
        }));

      return mergeOnGroundStaff(staffUsers, legacyStaff || []);
    },
    enabled: view === 'assign' || view === 'templates',
  });

  const openAssign = (t: DeskTemplate) => {
    setAssignTemplate(t);
    setView('assign');
  };

  const toggleAssignment = async (staff: OnGroundStaff) => {
    if (!assignTemplate) return;
    const isCurrentlyAssigned =
      data.assignments[staff.id] === assignTemplate.id ||
      Boolean(staff.userId && data.assignments[staff.userId] === assignTemplate.id);
    const nextTemplateId = isCurrentlyAssigned ? null : assignTemplate.id;
    setSaving(true);
    try {
      const res = await fetchApi('/tenant/me/staff-view/assignment', {
        method: 'PATCH',
        body: JSON.stringify({
          staffId: staff.id,
          userId: staff.userId || undefined,
          templateId: nextTemplateId,
        }),
      });
      if (res?.staffViewLayout) {
        setData(res.staffViewLayout);
      } else {
        const assignments = { ...data.assignments };
        if (!nextTemplateId) {
          delete assignments[staff.id];
          if (staff.userId) delete assignments[staff.userId];
        } else {
          assignments[staff.id] = nextTemplateId;
          if (staff.userId) assignments[staff.userId] = nextTemplateId;
        }
        setData({ ...data, assignments });
      }
      toast.success('Assignment updated');
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      await refetchAuth();
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to update assignment');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-on-surface-variant">
        Loading…
      </div>
    );
  }

  if (view === 'presets') {
    const category = presetsCategory;
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setView('templates');
              setPresetsCategory(null);
            }}
          >
            <ArrowLeft className="size-4" /> Back
          </Button>
          {category && (
            <>
              <ChevronRight className="size-4 text-on-surface-variant" />
              <span className="text-sm font-semibold text-on-surface">{category.label}</span>
            </>
          )}
        </div>

        {!category && (
          <SectionCard>
            <SectionCardHeader
              title="Industry Templates"
              description="Choose a category to browse pre-built desk layouts tailored for specific on-ground roles."
            />
            <SectionCardBody>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {PRESET_CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.label}
                      type="button"
                      onClick={() => setPresetsCategory(cat)}
                      className="group cursor-pointer rounded-xl border border-border bg-surface-container-low p-4 text-left transition-colors hover:border-outline-variant hover:bg-surface-container"
                    >
                      <div className="mb-3 flex items-center gap-3">
                        <div
                          className="flex size-10 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: `${cat.color}20` }}
                        >
                          <Icon className="size-5" style={{ color: cat.color }} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-on-surface transition-colors group-hover:text-primary">
                            {cat.label}
                          </p>
                          <p className="text-xs text-on-surface-variant">
                            {cat.presets.length} templates
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cat.presets.map((p) => (
                          <Badge key={p.id} tone="neutral" variant="outline" size="sm">
                            {p.role}
                          </Badge>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </SectionCardBody>
          </SectionCard>
        )}

        {category && (
          <SectionCard>
            <SectionCardHeader
              title={category.label}
              description={`${category.presets.length} ready-to-use desk layouts`}
              icon={<category.icon style={{ color: category.color }} />}
            />
            <SectionCardBody>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {category.presets.map((preset) => (
                  <div
                    key={preset.id}
                    className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="mb-1 flex items-center gap-2">
                          <TemplateColorDot color={preset.color} />
                          <p className="text-sm font-semibold text-on-surface">{preset.name}</p>
                        </div>
                        <RoleTag role={preset.role} />
                      </div>
                      <Button type="button" size="sm" onClick={() => openPreset(preset)}>
                        <Plus className="size-3.5" /> Use
                      </Button>
                    </div>
                    <p className="text-xs text-on-surface-variant">{preset.description}</p>
                    <LayoutPreview layout={preset.layout} color={preset.color} />
                    <p className="text-[11px] text-on-surface-variant">
                      {preset.layout.length} widget{preset.layout.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCardBody>
          </SectionCard>
        )}
      </div>
    );
  }

  if (view === 'templates') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-sm text-on-surface-variant">
            Build named desk layouts for on-ground staff — doctors, nurses, waiters, technicians,
            and more. Assign layouts so their My Desk view displays exactly what they need.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPresetsCategory(null);
                setView('presets');
              }}
            >
              <Sparkles className="size-4 text-primary" /> Industry Templates
            </Button>
            <Button type="button" size="sm" onClick={openNew}>
              <Plus className="size-4" /> New Template
            </Button>
          </div>
        </div>

        {data.templates.length === 0 ? (
          <SectionCard>
            <SectionCardBody className="py-10">
              <EmptyState
                icon={<LayoutDashboard className="size-6" />}
                title="No desk layouts yet"
                description="Activate recommended industry layouts in one click, or create custom desk views for your staff."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Button
                      type="button"
                      onClick={handleAutoSeed}
                      disabled={saving}
                      loading={saving}
                    >
                      <Sparkles className="size-4" />
                      {saving ? 'Setting up…' : 'Quick-Setup Recommended Layouts'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setPresetsCategory(null);
                        setView('presets');
                      }}
                    >
                      Browse All Presets
                    </Button>
                    <Button type="button" variant="ghost" onClick={openNew}>
                      <Plus className="size-4" /> Blank Layout
                    </Button>
                  </div>
                }
              />
            </SectionCardBody>
          </SectionCard>
        ) : (
          <SectionCard>
            <SectionCardHeader
              icon={<Layout />}
              title={`Your Templates (${data.templates.length})`}
            />
            <div className="divide-y divide-border">
              {data.templates.map((t) => {
                const assignedCount = onGroundStaff.filter(
                  (s) => (data.assignments[s.id] ?? data.assignments[s.userId ?? '']) === t.id,
                ).length;
                return (
                  <div key={t.id} className="flex items-center gap-4 px-5 py-4">
                    <div
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${t.color}20` }}
                    >
                      <LayoutDashboard className="size-5" style={{ color: t.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TemplateColorDot color={t.color} />
                        <span className="text-sm font-semibold text-on-surface">{t.name}</span>
                        {t.role && <RoleTag role={t.role} />}
                        {assignedCount > 0 && (
                          <Badge tone="success" size="sm">
                            <Users className="size-3" /> {assignedCount} assigned
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        {t.description ||
                          `${t.layout.length} widget${t.layout.length !== 1 ? 's' : ''}`}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => openAssign(t)}
                        title="Assign to on-ground staff"
                      >
                        <Users className="size-3.5" /> Assign
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => duplicateTemplate(t)}
                        title="Duplicate"
                      >
                        <Copy className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => openEdit(t)}
                        title="Edit layout"
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setPendingDeleteTemplate(t)}
                        title="Delete"
                        className="text-on-surface-variant hover:text-danger"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        )}

        <ConfirmModal
          isOpen={Boolean(pendingDeleteTemplate)}
          onClose={() => setPendingDeleteTemplate(null)}
          onConfirm={() => {
            if (pendingDeleteTemplate) deleteTemplate(pendingDeleteTemplate.id);
            setPendingDeleteTemplate(null);
          }}
          title="Delete desk layout?"
          description={
            pendingDeleteTemplate
              ? `"${pendingDeleteTemplate.name}" will be removed and any staff assigned to it will return to the default layout.`
              : ''
          }
          confirmText="Delete layout"
          variant="danger"
        />

        <SectionCard>
          <SectionCardHeader
            icon={<Zap className="text-primary" />}
            title="How On-Ground Staff Access Their Desk"
          />
          <SectionCardBody>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                {
                  icon: LayoutDashboard,
                  step: '1',
                  title: 'Build a Template',
                  desc: 'Design a layout for each role — Doctor, Chef, Nurse, etc.',
                },
                {
                  icon: Users,
                  step: '2',
                  title: 'Assign to Staff',
                  desc: 'Click Assign and pick which on-ground staff members use this layout.',
                },
                {
                  icon: Monitor,
                  step: '3',
                  title: 'Staff Sign In',
                  desc: 'Staff sign in with their own account and open My Desk on any tablet or computer.',
                },
              ].map((item) => (
                <div key={item.step} className="flex gap-3">
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-info-soft text-xs font-semibold text-primary">
                    {item.step}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-on-surface">{item.title}</p>
                    <p className="mt-0.5 text-xs text-on-surface-variant">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </SectionCardBody>
        </SectionCard>
      </div>
    );
  }

  if (view === 'editor') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (isDirty && !confirm('Discard unsaved changes?')) return;
              setView('templates');
            }}
          >
            <ArrowLeft className="size-4" /> All Templates
          </Button>
          <div className="flex items-center gap-2.5">
            {isDirty && (
              <Badge dot tone="warning" size="sm">
                Unsaved changes
              </Badge>
            )}
            <Button type="button" size="sm" onClick={saveTemplate} disabled={saving} loading={saving}>
              <Save className="size-4" /> {saving ? 'Saving…' : 'Save Template'}
            </Button>
          </div>
        </div>

        <SectionCard>
          <SectionCardHeader title="Template Details" />
          <SectionCardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Template Name" required>
                <Input
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Front desk"
                />
              </Field>
              <Field label="Role / Description">
                <Input
                  value={editDesc}
                  onChange={(e) => {
                    setEditDesc(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. For clinic doctors on duty"
                />
              </Field>
              <Field label="Station Display Label" hint="Shown in the Station header for assigned staff.">
                <Input
                  value={editStationLabel}
                  onChange={(e) => {
                    setEditStationLabel(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Consult Desk, Triage Station, Service Bay"
                />
              </Field>
              <Field label="Station Density Mode" hint="Controlled strictly here in Settings — staff cannot override.">
                <div className="flex gap-1.5">
                  {([
                    { id: 'focus', label: 'Focus (Mobile)' },
                    { id: 'split', label: 'Split Console' },
                    { id: 'kds', label: 'KDS / Tiles' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setEditMode(opt.id);
                        setIsDirty(true);
                      }}
                      className={cn(
                        'flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer',
                        editMode === opt.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-on-surface">Colour</label>
              <div className="flex flex-wrap gap-2">
                {TEMPLATE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select colour ${c}`}
                    onClick={() => {
                      setEditColor(c);
                      setIsDirty(true);
                    }}
                    className="size-7 cursor-pointer rounded-full border-2 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c,
                      borderColor: editColor === c ? '#fff' : 'transparent',
                      boxShadow: editColor === c ? `0 0 0 2px ${c}` : 'none',
                    }}
                  />
                ))}
              </div>
            </div>
          </SectionCardBody>
        </SectionCard>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <SectionCard>
              <SectionCardHeader title={`Layout Widgets (${editLayout.length})`} />
              <SectionCardBody>
                {editLayout.length === 0 ? (
                  <EmptyState
                    icon={<Grip className="size-5" />}
                    title="No widgets yet"
                    description="Click widgets from the Widget Library to compose your desk layout."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {editLayout.map((w, i) => (
                      <WidgetChip
                        key={w.id}
                        widget={w}
                        index={i}
                        total={editLayout.length}
                        onMove={(dir) => moveWidget(i, dir)}
                        onRemove={() => removeWidget(i)}
                        onUpdateSpan={(f, v) => updateSpan(i, f, v)}
                      />
                    ))}
                  </div>
                )}
              </SectionCardBody>
            </SectionCard>
          </div>

          <div>
            <SectionCard className="sticky top-20">
              <SectionCardHeader
                title="Widget Library"
                description="Click to add a widget to your layout."
              />
              <SectionCardBody className="space-y-2">
                {AVAILABLE_WIDGETS.map((w) => {
                  const count = editLayout.filter((x) => x.type === w.id).length;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => addWidget(w.id)}
                      className="group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-container-low p-3 text-left transition-colors hover:border-primary/40 hover:bg-surface-container"
                    >
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                        <LayoutDashboard className="size-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-on-surface transition-colors group-hover:text-primary">
                          {w.name}
                        </p>
                        {count > 0 && (
                          <p className="text-[11px] text-on-surface-variant">×{count} in layout</p>
                        )}
                      </div>
                      <Plus className="size-4 shrink-0 text-on-surface-variant transition-colors group-hover:text-primary" />
                    </button>
                  );
                })}
              </SectionCardBody>
            </SectionCard>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'assign' && assignTemplate) {
    return (
      <div className="space-y-6">
        <Button type="button" variant="ghost" size="sm" onClick={() => setView('templates')}>
          <ArrowLeft className="size-4" /> All Templates
        </Button>

        <SectionCard>
          <SectionCardBody className="flex items-center gap-3">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: `${assignTemplate.color}20` }}
            >
              <LayoutDashboard className="size-5" style={{ color: assignTemplate.color }} />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-on-surface">{assignTemplate.name}</p>
              <p className="text-xs text-on-surface-variant">
                {assignTemplate.layout.length} widgets ·{' '}
                {assignTemplate.description || 'Custom layout'}
              </p>
            </div>
          </SectionCardBody>
        </SectionCard>

        <SectionCard>
          <SectionCardHeader
            icon={<Users />}
            title="Staff Specialists"
            description="Click any staff specialist to assign or unassign this desk layout."
          />
          <SectionCardBody>
            {onGroundStaff.length === 0 ? (
              <EmptyState
                icon={<Users className="size-5" />}
                title="No staff specialists found"
                description="Add staff specialists in Settings → Team & Staff."
              />
            ) : (
              <div className="space-y-2.5">
                {onGroundStaff.map((staff) => {
                  const assignedId =
                    data.assignments[staff.id] ?? (staff.userId ? data.assignments[staff.userId] : undefined);
                  const assigned = assignedId === assignTemplate.id;
                  const otherTemplate =
                    !assigned && assignedId
                      ? data.templates.find((t) => t.id === assignedId)
                      : null;
                  return (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() => toggleAssignment(staff)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-4 rounded-xl border p-3.5 text-left transition-colors',
                        assigned
                          ? 'border-primary/50 bg-info-soft/40'
                          : 'border-border bg-surface-container-low hover:border-outline-variant',
                      )}
                    >
                      <div
                        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
                        style={{ backgroundColor: staff.color || '#6366f1' }}
                      >
                        {staff.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-on-surface">{staff.name}</p>
                          {staff.title && (
                            <span className="text-xs text-on-surface-variant">{staff.title}</span>
                          )}
                          <Badge tone={staff.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
                            {staff.status}
                          </Badge>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                          {staff.services && staff.services.length > 0 && (
                            <span>
                              {staff.services
                                .slice(0, 2)
                                .map((s) => s.name)
                                .join(', ')}
                              {staff.services.length > 2 && ` +${staff.services.length - 2}`}
                            </span>
                          )}
                          {otherTemplate && (
                            <span className="inline-flex items-center gap-1">
                              currently: <TemplateColorDot color={otherTemplate.color} />
                              <span>{otherTemplate.name}</span>
                            </span>
                          )}
                        </div>
                      </div>
                      <div
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                          assigned ? 'border-primary bg-primary' : 'border-border',
                        )}
                      >
                        {assigned && <Check className="size-3 text-white" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SectionCardBody>
        </SectionCard>

        <p className="text-center text-xs text-on-surface-variant">
          On-ground staff without an assignment see the default layout when they open My Desk.
        </p>
      </div>
    );
  }

  return null;
}
