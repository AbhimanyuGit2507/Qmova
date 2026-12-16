import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Handle,
  Position,
  MarkerType,
  BackgroundVariant,
  MiniMap,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps,
  type ReactFlowInstance,
  BaseEdge,
  type EdgeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Settings2,
  ScanLine,
  Package,
  CreditCard,
  LayoutGrid,
  LogIn,
  LogOut,
  Bell,
  Clock,
  ClipboardList,
  ShoppingCart,
  Sparkles,
  UserCheck,
  Calendar,
  LayoutTemplate,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { JourneyFlow, JourneyStep, StageType, StepTransition } from '@/types/journey';

/** Accent colour and icon for each stage type. The accent is data (it identifies the type), not theme chrome. */
const TYPE_CONFIG: Record<StageType, { label: string; color: string; icon: LucideIcon }> = {
  CHECK_IN: { label: 'Booking Verification (QR Scan)', color: '#4f46e5', icon: LogIn },
  CHECK_OUT: { label: 'Completed Stage', color: '#059669', icon: LogOut },
  CHECKPOINT: { label: 'Checkpoint', color: '#6366f1', icon: ScanLine },
  SERVICE: { label: 'Service Area', color: '#7c3aed', icon: LayoutGrid },
  COLLECTION: { label: 'Collection', color: '#0891b2', icon: Package },
  PAYMENT: { label: 'Payment', color: '#d97706', icon: CreditCard },
  NOTIFICATION: { label: 'Notify', color: '#db2777', icon: Bell },
  WAITING_PERIOD: { label: 'Waiting / Prep Stage', color: '#64748b', icon: Clock },
  FORM: { label: 'Form', color: '#0284c7', icon: ClipboardList },
  ORDER: { label: 'Order / Menu', color: '#ea580c', icon: ShoppingCart },
};

const BOOKING_NODE_ID = '__booking_channel__';
const EMPTY_NODE_ID = '__empty_prompt__';
const POSITIONS_PREFIX = 'yq_flow_positions_';
const POSITIONS_VERSION = 'v5_';
const FIT_VIEW_OPTIONS = { padding: 0.22, maxZoom: 0.95, duration: 700 } as const;
const HANDLE_CLASS =
  '!size-3.5 !rounded-full !border-2 !border-card shadow-md z-20 transition-transform hover:scale-125 cursor-crosshair';
const NODE_SHELL =
  'group relative w-[260px] cursor-grab rounded-xl border-2 bg-card text-card-foreground active:cursor-grabbing';

// ── Node data ────────────────────────────────────────────────────────────────

interface StepNodeData extends Record<string, unknown> {
  step: JourneyStep;
  isSelected: boolean;
  onEdit: (step: JourneyStep) => void;
  onDelete?: (step: JourneyStep) => void;
}
interface BookingNodeData extends Record<string, unknown> {
  allowAppointments: boolean;
  allowWalkins: boolean;
}
interface EmptyNodeData extends Record<string, unknown> {
  onAddStage?: () => void;
}

const accent = (color: string, alpha: string) => `${color}${alpha}`;

function selectedShadow(color: string, selected: boolean) {
  return selected ? `0 0 0 3.5px ${accent(color, '60')}, 0 16px 36px -6px ${accent(color, '35')}` : undefined;
}

const selectedClass = (selected: boolean) =>
  selected
    ? 'z-20 -translate-y-0.5 scale-[1.01] shadow-lg'
    : 'shadow-sm hover:-translate-y-0.5 hover:shadow-md';

// ── Nodes ────────────────────────────────────────────────────────────────────

/** Editable (middle) stage. */
function CustomNode({ data }: NodeProps) {
  const { step, isSelected, onEdit } = data as StepNodeData;
  const cfg = TYPE_CONFIG[step.type] || TYPE_CONFIG.SERVICE;
  const Icon = cfg.icon;

  return (
    <div
      onClick={() => onEdit(step)}
      style={{
        borderColor: cfg.color,
        boxShadow: selectedShadow(cfg.color, isSelected),
        transition: 'box-shadow 300ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className={cn(NODE_SHELL, selectedClass(isSelected))}
    >
      <Handle type="target" position={Position.Top} className={HANDLE_CLASS} style={{ background: cfg.color, top: -7 }} />
      <div className="overflow-hidden rounded-t-[10px]">
        <div style={{ backgroundColor: cfg.color }} className="h-2 w-full" />
      </div>

      <div className="p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className="flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: cfg.color, background: accent(cfg.color, '18'), border: `1px solid ${accent(cfg.color, '30')}` }}
          >
            <Icon className="size-3" aria-hidden />
            {cfg.label}
          </span>
          {step.isOptional && (
            <Badge size="sm" tone="neutral">
              Optional
            </Badge>
          )}
        </div>

        <h3 className="mb-1 text-sm font-bold leading-snug text-on-surface">{step.name}</h3>
        {step.description && (
          <p className="mb-2.5 line-clamp-2 text-[11px] leading-relaxed text-on-surface-variant">{step.description}</p>
        )}

        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          {step.type === 'WAITING_PERIOD' && (
            <Badge size="sm" tone="warning">
              <Clock className="size-2.5" aria-hidden /> {step.expectedDuration || 5}m wait
            </Badge>
          )}
          {step.requiresQrScan && (
            <Badge size="sm" tone="info">
              <ScanLine className="size-2.5" aria-hidden /> QR scan
            </Badge>
          )}
        </div>

        <Button
          type="button"
          size="xs"
          block
          variant="outline"
          aria-label={`${isSelected ? 'Configuring' : 'Configure'} stage ${step.name}`}
          aria-pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onEdit(step);
          }}
          className={cn(
            'nodrag transition-opacity',
            isSelected ? 'opacity-100' : 'opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100',
          )}
          style={{ color: cfg.color, background: accent(cfg.color, '15'), borderColor: accent(cfg.color, '30') }}
        >
          <Settings2 className="size-3" aria-hidden /> {isSelected ? 'Configuring stage' : 'Configure stage'}
        </Button>
      </div>

      <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} style={{ background: cfg.color, bottom: -7 }} />
    </div>
  );
}

/** Booking Verification / Completed Stage. */
function SystemNode({ data }: NodeProps) {
  const { step, isSelected, onEdit, onDelete } = data as StepNodeData;
  const isCheckIn = step.type === 'CHECK_IN';
  const cfg = TYPE_CONFIG[step.type] || TYPE_CONFIG.CHECK_IN;
  const Icon = cfg.icon;
  const title = isCheckIn
    ? step.name === 'Check-In' || step.name === 'Booking Verification'
      ? 'Booking Verification (QR Scan)'
      : step.name
    : step.name === 'Check-Out' || step.name === 'Completed'
      ? 'Completed Stage'
      : step.name;

  return (
    <div
      onClick={() => onEdit(step)}
      className={cn(NODE_SHELL, selectedClass(isSelected))}
      style={{
        borderColor: cfg.color,
        boxShadow: selectedShadow(cfg.color, isSelected),
        transition: 'box-shadow 300ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <Handle type="target" position={Position.Top} className={HANDLE_CLASS} style={{ background: cfg.color, top: -7 }} />
      <div className="overflow-hidden rounded-t-[10px]">
        <div style={{ backgroundColor: cfg.color }} className="h-2 w-full" />
      </div>

      <div className="p-3.5">
        <div className="flex items-center gap-3">
          <div
            className="flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm"
            style={{ background: accent(cfg.color, '18'), border: `1px solid ${accent(cfg.color, '30')}` }}
          >
            <Icon className="size-5" style={{ color: cfg.color }} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: cfg.color }}>
                {isCheckIn ? 'Optional verification gate' : 'Completed stage'}
              </span>
              {isCheckIn && (
                <Badge size="sm" tone="info">
                  Opt-in
                </Badge>
              )}
            </div>
            <h3 className="text-sm font-bold leading-tight text-on-surface">{title}</h3>
          </div>
        </div>

        {step.description && (
          <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-on-surface-variant">{step.description}</p>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-2 text-[11px]">
          <span className="font-medium text-on-surface-variant">{isCheckIn ? 'QR scan gate' : 'Final handover'}</span>
          <div className="flex items-center gap-1.5">
            {isCheckIn && onDelete && (
              <Button
                type="button"
                size="xs"
                variant="destructive-soft"
                className="nodrag"
                title="Remove the arrival QR verification gate (flow will proceed directly to service)"
                aria-label={`Remove stage ${step.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(step);
                }}
              >
                <Trash2 className="size-3" aria-hidden /> Remove
              </Button>
            )}
            <Button
              type="button"
              size="xs"
              variant="outline"
              aria-label={`${isSelected ? 'Configuring' : 'Configure'} stage ${step.name}`}
              aria-pressed={isSelected}
              className="nodrag"
              style={{ color: cfg.color, background: accent(cfg.color, '15'), borderColor: accent(cfg.color, '30') }}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(step);
              }}
            >
              <Settings2 className="size-3" aria-hidden /> {isSelected ? 'Configuring' : 'Configure'}
            </Button>
          </div>
        </div>
      </div>

      {isCheckIn && (
        <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} style={{ background: cfg.color, bottom: -7 }} />
      )}
    </div>
  );
}

function EnabledBadge({ on }: { on: boolean }) {
  return (
    <Badge size="sm" tone={on ? 'success' : 'neutral'} dot>
      {on ? 'Enabled' : 'Disabled'}
    </Badge>
  );
}

/** Stage 0: where queue entries come from (walk-in and appointments). */
function BookingChannelNode({ data }: NodeProps) {
  const { allowAppointments, allowWalkins } = data as BookingNodeData;
  return (
    <div className={cn(NODE_SHELL, 'border-indigo-400/90', selectedClass(false))}>
      <div className="overflow-hidden rounded-t-[10px]">
        <div className="h-2 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600" />
      </div>
      <div className="space-y-2.5 p-3.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
            <Sparkles className="size-3.5" aria-hidden /> Booking channel
          </span>
          <Badge size="sm" tone="info">
            Stage 0
          </Badge>
        </div>
        <div>
          <h3 className="text-sm font-bold leading-tight text-on-surface">Customer intake / booking</h3>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">Origin point for all queue entries</p>
        </div>
        <dl className="space-y-1.5 border-t border-border pt-2 text-[11px]">
          <div className="flex items-center justify-between">
            <dt className="flex items-center gap-1.5 font-medium text-on-surface-variant">
              <UserCheck className="size-3.5 text-primary" aria-hidden /> Walk-in kiosk / gate
            </dt>
            <dd>
              <EnabledBadge on={allowWalkins} />
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="flex items-center gap-1.5 font-medium text-on-surface-variant">
              <Calendar className="size-3.5 text-primary" aria-hidden /> Online appointments
            </dt>
            <dd>
              <EnabledBadge on={allowAppointments} />
            </dd>
          </div>
        </dl>
      </div>
      <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} style={{ background: '#4f46e5', bottom: -7 }} />
    </div>
  );
}

/** Shown in place of middle stages when there are none. */
function EmptyStagePrompt({ data }: NodeProps) {
  const { onAddStage } = data as EmptyNodeData;
  return (
    <div className="flex w-[260px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-card px-4 py-6 text-center">
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <div className="mb-2 flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Settings2 className="size-5" aria-hidden />
      </div>
      <p className="text-sm font-semibold text-on-surface">Add custom stages</p>
      <p className="mb-3 mt-1 text-[11px] text-on-surface-variant">Build your journey one stage at a time</p>
      <Button type="button" size="sm" className="nodrag" onClick={onAddStage}>
        Add stage
      </Button>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
    </div>
  );
}

const nodeTypes = {
  custom: CustomNode,
  system: SystemNode,
  emptyPrompt: EmptyStagePrompt,
  bookingChannel: BookingChannelNode,
};

// ── Edges ────────────────────────────────────────────────────────────────────

function arrow(color: string) {
  return { type: MarkerType.ArrowClosed, color };
}

/**
 * An edge that jumps over stages (often a labelled branch into Completed) would
 * run straight down behind them and hide its label, so it bows out to the side.
 */
function SkipEdge({ sourceX, sourceY, targetX, targetY, ...props }: EdgeProps) {
  const bow = Math.max(sourceX, targetX) + 240;
  const path = `M ${sourceX},${sourceY} C ${bow},${sourceY} ${bow},${targetY} ${targetX},${targetY}`;
  return (
    <BaseEdge
      {...props}
      path={path}
      // The curve's midpoint.
      labelX={(sourceX + targetX) / 8 + (3 * bow) / 4}
      labelY={(sourceY + targetY) / 2}
    />
  );
}

const edgeTypes = { skip: SkipEdge };

function buildEdges(flow: JourneyFlow | undefined): Edge[] {
  if (!flow?.steps) return [];
  const sorted = [...flow.steps].sort((a, b) => a.stepOrder - b.stepOrder);
  const edges: Edge[] = [];

  const checkIn = sorted.find((s) => s.type === 'CHECK_IN');
  const checkOut = sorted.find((s) => s.type === 'CHECK_OUT');
  const middle = sorted.filter((s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT');

  if (checkIn) {
    edges.push({
      id: 'e-booking-checkin',
      source: BOOKING_NODE_ID,
      target: checkIn.id,
      label: 'Arrival QR Pass',
      animated: true,
      style: { stroke: '#4f46e5', strokeWidth: 2.5 },
      markerEnd: arrow('#4f46e5'),
      labelStyle: { fontSize: 10, fontWeight: 700, fill: '#4f46e5' },
    });
  } else if (middle.length > 0) {
    edges.push({
      id: 'e-booking-first-stage',
      source: BOOKING_NODE_ID,
      target: middle[0].id,
      label: 'Direct Intake (No QR Gate)',
      animated: true,
      style: { stroke: '#10b981', strokeWidth: 2.5 },
      markerEnd: arrow('#10b981'),
      labelStyle: { fontSize: 10, fontWeight: 700, fill: '#059669' },
    });
  }

  if (middle.length === 0) {
    const sourceId = checkIn ? checkIn.id : BOOKING_NODE_ID;
    edges.push({
      id: `e-${sourceId}-empty`,
      source: sourceId,
      target: EMPTY_NODE_ID,
      animated: true,
      style: { stroke: '#818cf8', strokeWidth: 2.5, strokeDasharray: '6,4' },
      markerEnd: arrow('#818cf8'),
    });
    if (checkOut) {
      edges.push({
        id: `e-empty-${checkOut.id}`,
        source: EMPTY_NODE_ID,
        target: checkOut.id,
        animated: true,
        style: { stroke: '#34d399', strokeWidth: 2.5, strokeDasharray: '6,4' },
        markerEnd: arrow('#34d399'),
      });
    }
    return edges;
  }

  sorted.forEach((step, idx) => {
    if (step.transitions && step.transitions.length > 0) {
      step.transitions.forEach((t) => {
        if (!t.toStepId) return;
        const color = t.isDefault ? TYPE_CONFIG[step.type]?.color || '#6366f1' : '#a78bfa';
        edges.push({
          id: `e-${step.id}-${t.toStepId}`,
          source: step.id,
          target: t.toStepId,
          label: t.label || '',
          type: sorted.findIndex((s) => s.id === t.toStepId) > idx + 1 ? 'skip' : undefined,
          animated: Boolean(t.isDefault),
          style: { stroke: color, strokeWidth: 2.5 },
          markerEnd: arrow(color),
          labelStyle: { fontSize: 10, fontWeight: 700, fill: color },
        });
      });
    } else if (idx < sorted.length - 1) {
      // No explicit transitions: connect to the next stage in order.
      const next = sorted[idx + 1];
      const color = TYPE_CONFIG[step.type]?.color || '#818cf8';
      edges.push({
        id: `e-auto-${step.id}-${next.id}`,
        source: step.id,
        target: next.id,
        animated: true,
        style: { stroke: color, strokeWidth: 2.5, strokeDasharray: '6,4', opacity: 0.85 },
        markerEnd: arrow(color),
      });
    }
  });
  return edges;
}

// ── Canvas ───────────────────────────────────────────────────────────────────

type Positions = Record<string, { x: number; y: number }>;

export interface FlowBuilderProps {
  /** Includes all steps (system and custom). */
  flow: JourneyFlow;
  selectedStepId?: string | null;
  onEditStep: (step: JourneyStep) => void;
  onDeleteStep?: (step: JourneyStep) => void;
  onSaveTransitions: (fromStepId: string, transitions: StepTransition[]) => void;
  onEditEdge?: (edge: { source: string; target: string }) => void;
  onAddStage?: () => void;
  fitViewTrigger?: number;
}

export function FlowBuilder({
  flow,
  selectedStepId,
  onEditStep,
  onDeleteStep,
  onSaveTransitions,
  onEditEdge,
  onAddStage,
  fitViewTrigger,
}: FlowBuilderProps) {
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);
  const [zoomPercent, setZoomPercent] = useState(100);

  // Node positions are remembered per flow so they survive drags, selection and refreshes.
  const positionsRef = useRef<Positions>({});
  const storageKey = flow?.id ? `${POSITIONS_PREFIX}${POSITIONS_VERSION}${flow.id}` : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      // Drop layouts saved by older versions.
      const stale: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(POSITIONS_PREFIX) && !k.startsWith(`${POSITIONS_PREFIX}${POSITIONS_VERSION}`)) {
          stale.push(k);
        }
      }
      stale.forEach((k) => localStorage.removeItem(k));
      const saved = localStorage.getItem(storageKey);
      positionsRef.current = saved ? JSON.parse(saved) : {};
    } catch {
      // Storage unavailable: positions just won't persist.
    }
  }, [storageKey]);

  const persistPositions = useCallback(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(positionsRef.current));
    } catch {
      // ignore
    }
  }, [storageKey]);

  const handleFitView = useCallback(() => {
    rfInstance?.fitView(FIT_VIEW_OPTIONS);
  }, [rfInstance]);

  useEffect(() => {
    if (fitViewTrigger && fitViewTrigger > 0) handleFitView();
  }, [fitViewTrigger, handleFitView]);

  const computeNodes = useCallback(
    (forceDefaults: boolean): Node[] => {
      if (!flow?.steps) return [];
      const sorted = [...flow.steps].sort((a, b) => a.stepOrder - b.stepOrder);
      const checkIn = sorted.find((s) => s.type === 'CHECK_IN');
      const checkOut = sorted.find((s) => s.type === 'CHECK_OUT');
      const middle = sorted.filter((s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT');

      const CENTER_X = 140;
      let y = 0;
      const nodes: Node[] = [];
      const posFor = (id: string, defaultY: number) =>
        !forceDefaults && positionsRef.current[id] ? positionsRef.current[id] : { x: CENTER_X, y: defaultY };

      const stepNode = (step: JourneyStep, type: 'system' | 'custom', withDelete: boolean): Node => {
        const isSelected = selectedStepId === step.id;
        const data: StepNodeData = {
          step,
          isSelected,
          onEdit: onEditStep,
          onDelete: withDelete ? onDeleteStep : undefined,
        };
        return { id: step.id, type, position: posFor(step.id, y), data, selected: isSelected, draggable: true };
      };

      const bookingData: BookingNodeData = {
        allowAppointments: Boolean(flow.service?.allowAppointments),
        allowWalkins: flow.service?.communicationConfig?.walkInEnabled !== false,
      };
      nodes.push({ id: BOOKING_NODE_ID, type: 'bookingChannel', position: posFor(BOOKING_NODE_ID, y), data: bookingData, draggable: true });
      y += 360;

      if (checkIn) {
        nodes.push(stepNode(checkIn, 'system', true));
        y += 320;
      }

      if (middle.length === 0) {
        const data: EmptyNodeData = { onAddStage };
        nodes.push({ id: EMPTY_NODE_ID, type: 'emptyPrompt', position: posFor(EMPTY_NODE_ID, y), data, draggable: true });
        y += 280;
      } else {
        for (const step of middle) {
          nodes.push(stepNode(step, 'custom', true));
          y += 290;
        }
      }

      if (checkOut) nodes.push(stepNode(checkOut, 'system', false));
      return nodes;
    },
    [flow, onEditStep, onDeleteStep, onAddStage, selectedStepId],
  );

  const initialEdges = useMemo(() => buildEdges(flow), [flow]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      let moved = false;
      changes.forEach((change) => {
        if (change.type === 'position' && change.position) {
          positionsRef.current[change.id] = change.position;
          moved = true;
        }
      });
      if (moved) persistPositions();
      onNodesChange(changes);
    },
    [onNodesChange, persistPositions],
  );

  const handleAutoAlign = useCallback(() => {
    positionsRef.current = {};
    if (storageKey) {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
    setNodes(computeNodes(true));
    setTimeout(handleFitView, 60);
  }, [storageKey, computeNodes, setNodes, handleFitView]);

  // Rebuild nodes when the flow or selection changes, keeping any dragged positions.
  useEffect(() => {
    const fresh = computeNodes(false);
    setNodes((prev) => {
      const live = new Map(prev.map((n) => [n.id, n.position]));
      return fresh.map((node) => {
        const pos = positionsRef.current[node.id] ?? live.get(node.id);
        return pos ? { ...node, position: pos } : node;
      });
    });
  }, [computeNodes, setNodes]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

  // Glide the camera once when a different stage is selected (never while dragging nodes).
  const lastCenteredIdRef = useRef<string | null>(null);
  const nodesRef = useRef(nodes);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  const hasNodes = nodes.length > 0;
  useEffect(() => {
    if (!selectedStepId || !rfInstance) {
      lastCenteredIdRef.current = null;
      return;
    }
    if (!hasNodes || lastCenteredIdRef.current === selectedStepId) return;
    const target = nodesRef.current.find((n) => n.id === selectedStepId);
    if (target) {
      lastCenteredIdRef.current = selectedStepId;
      rfInstance.setCenter(target.position.x + 130, target.position.y + 80, {
        duration: 500,
        zoom: Math.min(1.05, Math.max(0.88, rfInstance.getZoom())),
      });
    }
  }, [selectedStepId, rfInstance, hasNodes]);

  const onConnect = useCallback(
    (params: Connection) => {
      if (
        !params.source ||
        !params.target ||
        params.source === params.target ||
        params.source === BOOKING_NODE_ID ||
        params.target === BOOKING_NODE_ID ||
        params.source === EMPTY_NODE_ID ||
        params.target === EMPTY_NODE_ID
      ) {
        return;
      }
      setEdges((eds) => {
        const next = addEdge(
          {
            ...params,
            animated: true,
            style: { stroke: '#6366f1', strokeWidth: 2.5 },
            markerEnd: arrow('#6366f1'),
          },
          eds,
        );
        const transitions: StepTransition[] = next
          .filter((e) => e.source === params.source)
          .map((e, i) => ({ toStepId: e.target, isDefault: i === 0, label: (e.label as string) || '' }));
        onSaveTransitions(params.source, transitions);
        return next;
      });
    },
    [setEdges, onSaveTransitions],
  );

  return (
    <div className="flow-builder-canvas relative h-full w-full select-none overflow-hidden">
      <style>{CANVAS_CSS}</style>

      <div className="absolute bottom-4 left-16 z-10 flex items-center gap-2.5 rounded-full border border-border bg-card/90 px-3.5 py-1 text-[11px] font-medium text-on-surface-variant shadow-lg backdrop-blur-md">
        <Button type="button" variant="ghost" size="xs" onClick={handleAutoAlign} title="Auto-align cards into a vertical flow">
          <LayoutTemplate className="size-3.5" aria-hidden /> Auto align
        </Button>
        <span aria-hidden className="text-outline-variant">
          |
        </span>
        <Button
          type="button"
          variant="link"
          size="xs"
          className="font-mono"
          onClick={() => rfInstance?.zoomTo(1, { duration: 400 })}
          title="Reset zoom to 100%"
          aria-label={`Zoom ${zoomPercent}%. Reset to 100%`}
        >
          {zoomPercent}%
        </Button>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onInit={setRfInstance}
        onMove={(_, viewport) => setZoomPercent(Math.round(viewport.zoom * 100))}
        onNodeClick={(_, node) => {
          const step = (node.data as Partial<StepNodeData>)?.step;
          if (step) onEditStep(step);
        }}
        onEdgeClick={(_, edge) => onEditEdge?.(edge)}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={0.2}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
        panOnScroll
        selectionOnDrag={false}
        nodesDraggable
        nodesConnectable
        elementsSelectable
      >
        <Background id="rf-dots-grid" color="var(--rf-dot-color)" gap={32} size={1.6} variant={BackgroundVariant.Dots} />
        <Controls showInteractive={false} fitViewOptions={FIT_VIEW_OPTIONS} onFitView={handleFitView} />
        <MiniMap
          nodeColor={(n) => TYPE_CONFIG[(n.data as Partial<StepNodeData>)?.step?.type as StageType]?.color || '#6366f1'}
          maskColor="rgba(0,0,0,0.06)"
          style={{ borderRadius: 12 }}
        />
      </ReactFlow>
    </div>
  );
}

/** Canvas chrome (grid, controls, minimap, edge labels) on theme tokens, so it follows light/dark. */
const CANVAS_CSS = `
.flow-builder-canvas {
  --rf-dot-color: color-mix(in srgb, var(--on-surface) 20%, transparent);
  background-color: var(--canvas);
}
.flow-builder-canvas .react-flow__pane { background: transparent !important; }
.flow-builder-canvas .react-flow__controls,
.flow-builder-canvas .react-flow__minimap {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 8px 20px -4px rgba(0, 0, 0, 0.12);
}
.flow-builder-canvas .react-flow__minimap-svg { background: transparent !important; }
.flow-builder-canvas .react-flow__controls-button {
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
  color: var(--on-surface-variant);
  fill: currentColor;
  width: 34px;
  height: 34px;
  padding: 7px;
}
.flow-builder-canvas .react-flow__controls-button:last-child { border-bottom: none; }
.flow-builder-canvas .react-flow__controls-button:hover { background: var(--surface-container); color: var(--primary); }
.flow-builder-canvas .react-flow__controls-button:focus-visible { outline: 2px solid var(--ring); outline-offset: -2px; }
.flow-builder-canvas .react-flow__controls-button svg { fill: currentColor; width: 14px; height: 14px; }
.flow-builder-canvas .react-flow__node:focus-visible { outline: 2px solid var(--ring); outline-offset: 4px; border-radius: 18px; }
.flow-builder-canvas .react-flow__edge-textbg { fill: var(--card) !important; stroke: var(--border) !important; stroke-width: 1.5px !important; rx: 8px; ry: 8px; }
.flow-builder-canvas .react-flow__edge-text { fill: var(--on-surface) !important; font-weight: 700; font-size: 10px; }
.flow-builder-canvas .react-flow__handle:hover { box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 35%, transparent); }
`;
