import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { ArrowDown, ArrowUp, Bell, BookOpen, Clock, GitBranch, List, MapPin, Pencil, Plus, ScanLine, Trash2, Workflow } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Notice } from '@/components/ui';
import { FlowBuilder } from '@/components/settings/FlowBuilder';
import { StageInspector } from '@/components/journeys/StageInspector';
import { EdgeInspector, type EdgeForm } from '@/components/journeys/EdgeInspector';
import { ApplyTemplateDialog, type BlueprintIndustry } from '@/components/journeys/JourneyDialogs';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import {
  STAGE_TYPE_OPTIONS,
  emptyDraft,
  stageToDraft,
  validateEdgeForm,
  validateStageDraft,
} from '@/lib/journey-stage';
import type { JourneyFlow, StageDraft, StageType } from '@/types/journey';
import {
  addStep,
  isTempId,
  moveStep,
  removeStep, saveTransition, isStageEdge,
  setTransitions,
  updateStep,
  type DraftStep,
} from './flow-draft';

interface Props {
  steps: DraftStep[];
  onChange: (steps: DraftStep[]) => void;
  /** Saved flow id; keeps canvas positions between visits. */
  flowId?: string;
  serviceName: string;
  catalogActive: boolean;
  /** Templates replace saved stages on the server, so they need a saved offering. */
  canApplyTemplate: boolean;
  applyingTemplate: boolean;
  onApplyTemplate: (templateKey: string) => void;
}

const typeLabel = (type: string) => STAGE_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;

const STAGE_ACCENTS: Record<string, string> = {
  CHECK_IN: '#4f46e5',
  CHECK_OUT: '#059669',
  CHECKPOINT: '#6366f1',
  SERVICE: '#7c3aed',
  COLLECTION: '#0891b2',
  PAYMENT: '#d97706',
  NOTIFICATION: '#db2777',
  WAITING_PERIOD: '#64748b',
  FORM: '#0284c7',
  ORDER: '#ea580c',
};

/**
 * The offering's visit flow: a simple ordered stage list by default, with the
 * visual branching canvas one click away. Both edit the same unsaved draft;
 * the Save bar sends it.
 */
export function VisitFlowTab({
  steps,
  onChange,
  flowId,
  serviceName,
  catalogActive,
  canApplyTemplate,
  applyingTemplate,
  onApplyTemplate,
}: Props) {
  const [canvas, setCanvas] = React.useState(false);
  const [picking, setPicking] = React.useState(false);
  const [insertIndex, setInsertIndex] = React.useState<number | null>(null);
  // What the side panel edits: a stage id, 'new', or a connection.
  const [editing, setEditing] = React.useState<string | null>(null);
  const [stage, setStage] = React.useState<StageDraft>(() => emptyDraft());
  const [attempted, setAttempted] = React.useState(false);
  const [invalidSignal, setInvalidSignal] = React.useState(0);
  const [advanced, setAdvanced] = React.useState(false);
  const [edge, setEdge] = React.useState<{ source: string; target: string } | null>(null);
  const [edgeForm, setEdgeForm] = React.useState<EdgeForm>({ label: '', isDefault: false, conditionOutcome: '' });
  const [fitView, setFitView] = React.useState(0);

  const [templateOpen, setTemplateOpen] = React.useState(false);
  const [templateKey, setTemplateKey] = React.useState('');
  const [subType, setSubType] = React.useState('');
  const [confirmTemplate, setConfirmTemplate] = React.useState(false);
  const [confirmEmptyForm, setConfirmEmptyForm] = React.useState(false);

  const { data: templates = [] } = useQuery<{ key: string; name: string }[]>({
    queryKey: ['service-flow-templates'],
    queryFn: async () => (await fetchApi('/service-flows/templates/list')) ?? [],
    enabled: templateOpen,
  });
  const { data: catalog = [] } = useQuery<BlueprintIndustry[]>({
    queryKey: ['business-catalog'],
    queryFn: async () => (await fetchApi('/onboarding/business-catalog')) ?? [],
    enabled: templateOpen,
  });

  const editingStep = editing && editing !== 'new' ? steps.find((s) => s.id === editing) ?? null : null;
  const errors = attempted ? validateStageDraft(stage).errors : {};
  const edgeErrors = validateEdgeForm(edgeForm);
  const hasCheckIn = steps.some((s) => s.type === 'CHECK_IN');
  const addable = STAGE_TYPE_OPTIONS.filter(
    (o) => o.value !== 'CHECK_OUT' && o.value !== 'PAYMENT' && !(o.value === 'CHECK_IN' && hasCheckIn),
  );

  const close = () => {
    setEditing(null);
    setEdge(null);
  };

  const openStage = (step: DraftStep) => {
    setEdge(null);
    setPicking(false);
    setAttempted(false);
    setEditing(step.id);
    setStage(stageToDraft(step));
  };

  const openNew = (type: StageType) => {
    setEdge(null);
    setPicking(false);
    setAttempted(false);
    setEditing('new');
    setStage(emptyDraft(type));
  };

  const saveStage = (allowEmptyForm = false) => {
    const result = validateStageDraft(stage);
    if (!result.ok || !result.dto) {
      setAttempted(true);
      setInvalidSignal((n) => n + 1);
      return;
    }
    if (!allowEmptyForm && result.dto.type === 'FORM' && !(result.dto.formConfig as { fields?: unknown[] } | null | undefined)?.fields?.length) {
      setConfirmEmptyForm(true);
      return;
    }
    const added = addStep(steps, result.dto);
    if (editing === 'new' && insertIndex !== null && added.length > 1) {
      const inserted = added.find((x) => !steps.some((y) => y.id === x.id));
      if (inserted) {
        const rest = added.filter((x) => x.id !== inserted.id);
        const clamped = Math.max(0, Math.min(insertIndex, rest.length));
        rest.splice(clamped, 0, inserted);
        onChange(rest.map((x, idx) => ({ ...x, stepOrder: idx + 1 })));
      } else {
        onChange(added);
      }
      setInsertIndex(null);
    } else {
      onChange(editing === 'new' ? added : updateStep(steps, editing!, result.dto));
      setInsertIndex(null);
    }
    close();
  };

  const remove = (id: string) => {
    onChange(removeStep(steps, id));
    if (editing === id) close();
  };

  const openEdge = (e: { source: string; target: string }) => {
    if (!isStageEdge(steps, e)) return;
    setEditing(null);
    setEdge(e);
    const t = steps.find((s) => s.id === e.source)?.transitions?.find((x) => x.toStepId === e.target);
    setEdgeForm({
      label: t?.label || '',
      isDefault: Boolean(t?.isDefault),
      conditionOutcome: t?.condition?.outcome || '',
    });
  };

  const saveEdge = () => {
    if (!edge || Object.keys(edgeErrors).length > 0) return;
    onChange(
      saveTransition(steps, edge.source, edge.target, {
        label: edgeForm.label,
        isDefault: edgeForm.isDefault,
        condition: edgeForm.conditionOutcome ? { outcome: edgeForm.conditionOutcome } : null,
      }),
    );
    setEdge(null);
  };

  const deleteEdge = () => {
    if (!edge) return;
    const parent = steps.find((s) => s.id === edge.source);
    if (parent) {
      onChange(setTransitions(steps, parent.id, (parent.transitions ?? []).filter((t) => t.toStepId !== edge.target)));
    }
    setEdge(null);
  };

  const flow = React.useMemo(
    () => ({ id: flowId ?? 'new-offering', name: serviceName, steps, service: { enableCatalog: catalogActive } }) as unknown as JourneyFlow,
    [flowId, serviceName, steps, catalogActive],
  );

  const middle = steps.filter((s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-on-surface-variant">
          The steps a customer goes through, in order. Changes are saved with the Save bar.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTemplateOpen(true)}
            disabled={!canApplyTemplate}
            title={canApplyTemplate ? undefined : 'Save the service first'}
          >
            <BookOpen className="size-4" aria-hidden /> Use a template
          </Button>
          <Button
            type="button"
            variant={canvas ? 'secondary' : 'outline'}
            size="sm"
            aria-pressed={canvas}
            onClick={() => setCanvas((c) => !c)}
          >
            {canvas ? <List className="size-4" aria-hidden /> : <GitBranch className="size-4" aria-hidden />}
            {canvas ? 'Back to simple list' : 'Open Visual Branching Canvas'}
          </Button>
        </div>
      </div>

      <div className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-border bg-card lg:flex-row">
        <div className="min-w-0 flex-1">
          {canvas ? (
            <div className="flex h-[560px] flex-col">
              <div className="flex shrink-0 justify-end gap-2 border-b border-border px-3 py-1.5">
                <Button type="button" variant="ghost" size="xs" onClick={() => setFitView((n) => n + 1)}>
                  Fit view
                </Button>
                <Button type="button" size="xs" onClick={() => setPicking(true)}>
                  <Plus className="size-3.5" aria-hidden /> Add stage
                </Button>
              </div>
              <div className="min-h-0 flex-1">
                <FlowBuilder
                  flow={flow}
                  selectedStepId={editingStep?.id}
                  fitViewTrigger={fitView}
                  onEditStep={(s) => openStage(s as DraftStep)}
                  onDeleteStep={(s) => remove(s.id)}
                  onSaveTransitions={(from, transitions) => onChange(setTransitions(steps, from, transitions))}
                  onEditEdge={openEdge}
                  onAddStage={() => setPicking(true)}
                />
              </div>
            </div>
          ) : (
            <ol className="flex flex-col gap-1.5 p-3 sm:p-4" aria-label="Stages in order">
              {steps.length === 0 && (
                <li className="rounded-lg border border-dashed border-border p-4 text-sm text-on-surface-variant">
                  No stages yet. Customers are simply served and completed. Add a stage to guide them step by step.
                </li>
              )}
              {steps.map((s, i) => {
                const fixed = s.type === 'CHECK_IN' || s.type === 'CHECK_OUT';
                const mi = middle.findIndex((m) => m.id === s.id);
                const branches = (s.transitions ?? []).length;
                const accentColor = STAGE_ACCENTS[s.type] || '#6366f1';
                const isSelected = editingStep?.id === s.id;
                const meta = s as { floorNumber?: number | null; roomNumber?: string | null; notifyCustomerOnActivation?: boolean };
                const roomLabel = [
                  meta.floorNumber ? `F${meta.floorNumber}` : '',
                  meta.roomNumber || '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <React.Fragment key={s.id}>
                    <li
                      className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                        isSelected
                          ? 'border-primary/60 bg-primary/[0.04] ring-1 ring-primary/25'
                          : 'border-border bg-surface-container-lowest hover:border-outline-variant hover:bg-surface-container-low/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openStage(s)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-lg"
                      >
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs"
                          style={{ backgroundColor: accentColor }}
                        >
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-on-surface">{s.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                              style={{
                                color: accentColor,
                                backgroundColor: `${accentColor}16`,
                              }}
                            >
                              {typeLabel(s.type)}
                            </span>
                            {s.type === 'CHECK_OUT' && (
                              <Badge tone="neutral" size="sm">Always last</Badge>
                            )}
                            {!fixed && Boolean(s.expectedDuration) && (
                              <Badge tone="neutral" size="sm" className="gap-1">
                                <Clock className="size-2.5" aria-hidden />
                                {s.expectedDuration}m
                              </Badge>
                            )}
                            {s.requiresQrScan && (
                              <Badge tone="info" size="sm" className="gap-1">
                                <ScanLine className="size-2.5" aria-hidden />
                                QR scan
                              </Badge>
                            )}
                            {Boolean(meta.notifyCustomerOnActivation) && (
                              <Badge tone="success" size="sm" className="gap-1">
                                <Bell className="size-2.5" aria-hidden />
                                Alert
                              </Badge>
                            )}
                            {roomLabel && (
                              <Badge tone="neutral" size="sm" className="gap-1">
                                <MapPin className="size-2.5" aria-hidden />
                                {roomLabel}
                              </Badge>
                            )}
                            {s.isOptional && (
                              <Badge tone="neutral" size="sm">Optional</Badge>
                            )}
                            {branches > 0 && (
                              <Badge tone="info" size="sm">
                                {branches} {branches === 1 ? 'route' : 'routes'}
                              </Badge>
                            )}
                            {(isTempId(s.id) || s.pending) && (
                              <Badge tone="warning" size="sm">Not saved</Badge>
                            )}
                          </div>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {!fixed && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Move ${s.name} up`}
                              disabled={mi <= 0}
                              onClick={() => onChange(moveStep(steps, s.id, -1))}
                            >
                              <ArrowUp className="size-4" aria-hidden />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Move ${s.name} down`}
                              disabled={mi === middle.length - 1}
                              onClick={() => onChange(moveStep(steps, s.id, 1))}
                            >
                              <ArrowDown className="size-4" aria-hidden />
                            </Button>
                          </>
                        )}
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${s.name}`} onClick={() => openStage(s)}>
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                        {s.type !== 'CHECK_OUT' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${s.name}`}
                            onClick={() => remove(s.id)}
                            className="hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        )}
                      </div>
                    </li>
                    {s.type !== 'CHECK_OUT' && (
                      <li className="flex justify-center py-0.5" aria-hidden="false">
                        <button
                          type="button"
                          onClick={() => {
                            setInsertIndex(i + 1);
                            setPicking(true);
                          }}
                          className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-transparent px-2.5 text-[11px] font-medium text-outline opacity-60 transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                        >
                          <Plus className="size-3" aria-hidden />
                          Insert stage here
                        </button>
                      </li>
                    )}
                  </React.Fragment>
                );
              })}
              <li className="pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setInsertIndex(null);
                    setPicking((p) => !p);
                  }}
                  aria-expanded={picking}
                >
                  <Plus className="size-4" aria-hidden /> Add Stage
                </Button>
              </li>
            </ol>
          )}

          {picking && (
            <div className="border-t border-border p-3 sm:p-4">
              <p className="mb-2 text-sm font-semibold text-on-surface">What happens in this stage?</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {addable.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => openNew(o.value)}
                    className="flex min-h-11 flex-col items-start gap-0.5 rounded-lg border border-border bg-surface-container-lowest px-3 py-2.5 text-left outline-none transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <span className="text-sm font-semibold text-on-surface">{o.label}</span>
                    <span className="text-xs text-on-surface-variant">{o.info}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <AnimatePresence mode="wait">
          {edge ? (
            <EdgeInspector
              key={`edge-${edge.source}-${edge.target}`}
              focusKey={`${edge.source}-${edge.target}`}
              sourceName={steps.find((s) => s.id === edge.source)?.name}
              targetName={steps.find((s) => s.id === edge.target)?.name}
              form={edgeForm}
              errors={edgeErrors}
              outcomeOptions={steps.find((s) => s.id === edge.source)?.outcomeOptions ?? []}
              saving={false}
              onChange={setEdgeForm}
              onSave={saveEdge}
              onDelete={deleteEdge}
              onClose={close}
            />
          ) : editing ? (
            <StageInspector
              key={editing}
              step={editingStep}
              draft={stage}
              errors={errors}
              invalidSignal={invalidSignal}
              advanced={advanced}
              saving={false}
              catalogActive={catalogActive}
              onAdvancedChange={setAdvanced}
              onChange={setStage}
              onSave={() => saveStage()}
              onDelete={editingStep && editingStep.type !== 'CHECK_OUT' ? () => remove(editingStep.id) : undefined}
              onClose={close}
            />
          ) : null}
        </AnimatePresence>
      </div>

      {!canvas && steps.some((s) => (s.transitions ?? []).length > 0) && (
        <Notice tone="info" icon={<Workflow className="size-4" aria-hidden />}>
          Some stages have routes that depend on an outcome. Open the canvas to see or change them.
        </Notice>
      )}

      <ApplyTemplateDialog
        open={templateOpen}
        catalog={catalog}
        templates={templates}
        selectedSubType={subType}
        applying={applyingTemplate}
        onSelect={(sub, key) => {
          setSubType(sub);
          setTemplateKey(key);
        }}
        onApply={() => setConfirmTemplate(true)}
        onClose={() => setTemplateOpen(false)}
      />
      <ConfirmModal
        isOpen={confirmEmptyForm}
        onClose={() => setConfirmEmptyForm(false)}
        onConfirm={() => {
          setConfirmEmptyForm(false);
          saveStage(true);
        }}
        title="Save a form with no questions?"
        description="Customers would see an empty form. Add at least one question, or save it like this."
        confirmText="Save anyway"
        variant="warning"
      />
      <ConfirmModal
        isOpen={confirmTemplate}
        onClose={() => setConfirmTemplate(false)}
        onConfirm={() => {
          setConfirmTemplate(false);
          setTemplateOpen(false);
          close();
          onApplyTemplate(templateKey);
        }}
        title="Replace all stages?"
        description="The template replaces this service's saved stages right away. Stage changes you have not saved are lost. Other unsaved changes stay."
        confirmText="Replace stages"
        variant="danger"
        isLoading={applyingTemplate}
      />
    </div>
  );
}
