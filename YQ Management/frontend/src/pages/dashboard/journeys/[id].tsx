import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import {
  Workflow,
  Plus,
  Settings2,
  CreditCard,
  ChevronDown,
  ChevronUp,
  BookOpen,
  ArrowLeft,
  Link2,
  AlertCircle,
  FileText,
  Maximize2,
} from "lucide-react";
import { toast } from "sonner";
import { fetchApi } from "../../../lib/api";
import AdminLayout from "../../../components/AdminLayout";
import { FlowBuilder } from "../../../components/settings/FlowBuilder";
import { ConfirmModal } from "../../../components/modals/ConfirmModal";
import { Badge, Button, Skeleton } from "@/components/ui";
import { EdgeInspector, type EdgeForm } from "@/components/journeys/EdgeInspector";
import {
  ApplyTemplateDialog,
  JourneySettingsDialog,
  type BlueprintIndustry,
  type JourneyDetailsForm,
} from "@/components/journeys/JourneyDialogs";
import { PaymentSettings, type FlowPaymentPatch } from "@/components/journeys/PaymentSettings";
import { StageInspector } from "@/components/journeys/StageInspector";
import { StageWalkthrough } from "@/components/journeys/StageWalkthrough";
import { AnimatePresence } from "framer-motion";
import { emptyDraft, stageToDraft, validateEdgeForm, validateStageDraft } from "@/lib/journey-stage";
import type { JourneyFlow, JourneyStep, StageDraft, StepTransition } from "@/types/journey";

/** fetchApi may resolve to null (empty body); the queries below treat that as the typed value. */
const getJson = async <T,>(url: string) => (await fetchApi<T>(url)) as T;

interface ServiceSummary {
  id: string;
  name: string;
}

const PAYMENT_LABELS = {
  timing: { BOOKING: "Online booking", CHECKOUT: "Check-out", CHECKIN: "Check-in" },
  mode: { COUNTER_ONLY: "Counter", STRIPE_ONLY: "Stripe", BOTH: "Stripe or counter" },
} as const;

function paymentSummary(flow: JourneyFlow): string {
  const timing = flow.paymentTiming || "BOOKING";
  if (timing === "NONE") return "No payment";
  const mode = flow.checkinPayMode || "COUNTER_ONLY";
  return `${PAYMENT_LABELS.timing[timing]} · ${PAYMENT_LABELS.mode[mode]}`;
}

export default function JourneyBuilder() {
  const router = useRouter();
  const flowId = router.query.id as string;
  const queryClient = useQueryClient();

  // What the side panel is editing: an existing stage, a new stage, or a connection.
  const [editingStep, setEditingStep] = useState<JourneyStep | null>(null);
  const [isAddingStep, setIsAddingStep] = useState(false);
  const [editingEdge, setEditingEdge] = useState<{ source: string; target: string } | null>(null);
  const [draft, setDraft] = useState<StageDraft>(() => emptyDraft());
  const [isAdvancedMode, setIsAdvancedMode] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [invalidSignal, setInvalidSignal] = useState(0);
  const [edgeForm, setEdgeForm] = useState<EdgeForm>({ label: "", isDefault: false, conditionOutcome: "" });

  const [fitViewTrigger, setFitViewTrigger] = useState(0);
  const [showPaySettings, setShowPaySettings] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [stepToDelete, setStepToDelete] = useState<string | null>(null);

  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [detailsForm, setDetailsForm] = useState<JourneyDetailsForm>({ name: "", description: "", serviceId: "" });
  const [detailsError, setDetailsError] = useState<string | undefined>();

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState("");
  const [selectedSubType, setSelectedSubType] = useState("");

  const { data: services = [] } = useQuery<ServiceSummary[]>({
    queryKey: ["services"],
    queryFn: () => getJson<ServiceSummary[]>("/service"),
  });

  const { data: flow, isLoading: flowLoading } = useQuery<JourneyFlow>({
    queryKey: ["service-flow", flowId],
    queryFn: () => getJson<JourneyFlow>(`/service-flows/${flowId}`),
    enabled: !!flowId,
    retry: false,
  });

  const { data: templates = [] } = useQuery<{ key: string; name: string }[]>({
    queryKey: ["service-flow-templates"],
    queryFn: () => getJson<{ key: string; name: string }[]>("/service-flows/templates/list"),
  });

  const { data: businessCatalog = [] } = useQuery<BlueprintIndustry[]>({
    queryKey: ["business-catalog"],
    queryFn: () => getJson<BlueprintIndustry[]>("/onboarding/business-catalog"),
  });

  const { data: paymentStatus } = useQuery({
    queryKey: ["tenant-payment-status"],
    queryFn: () => fetchApi("/tenant-payments/status").catch(() => null),
  });
  const onlinePaymentsActive = Boolean(
    (paymentStatus?.isOnlinePaymentsEnabled ?? true) &&
      (paymentStatus?.chargesEnabled || paymentStatus?.status === "ENABLED") &&
      (paymentStatus?.stripe?.connected || paymentStatus?.paystack?.connected || paymentStatus?.accountId),
  );
  const stripeConnected = Boolean(
    paymentStatus?.stripe?.connected ||
      paymentStatus?.paystack?.connected ||
      paymentStatus?.chargesEnabled ||
      paymentStatus?.accountId,
  );

  const steps = useMemo<JourneyStep[]>(
    () => (flow?.steps ? [...flow.steps].sort((a, b) => a.stepOrder - b.stepOrder) : []),
    [flow],
  );
  const customSteps = steps.filter((s) => !s.isSystem);
  const linkedService = services.find((s) => s.id === flow?.serviceId);

  const errors = useMemo(() => (attempted ? validateStageDraft(draft).errors : {}), [attempted, draft]);
  const edgeErrors = validateEdgeForm(edgeForm);

  // ── Mutations ────────────────────────────────────────────────────────────

  const invalidateFlow = () => queryClient.invalidateQueries({ queryKey: ["service-flow", flowId] });

  const applyBlueprintMutation = useMutation({
    mutationFn: (templateKey: string) => {
      const url = flow?.serviceId
        ? `/service-flows/templates/${templateKey}/apply?serviceId=${flow.serviceId}`
        : `/service-flows/templates/${templateKey}/apply`;
      return fetchApi(url, { method: "POST" });
    },
    onSuccess: (data) => {
      if (data.id === flowId) {
        invalidateFlow();
      } else {
        queryClient.invalidateQueries({ queryKey: ["service-flows"] });
      }
      setShowTemplateModal(false);
      toast.success("Template applied successfully!");
      if (data.id !== flowId) router.push(`/dashboard/journeys/${data.id}`);
    },
    onError: (err: Error) => toast.error(err.message || "Failed to apply template"),
  });

  const createStepMutation = useMutation({
    mutationFn: (dto: Record<string, unknown>) =>
      fetchApi(`/service-flows/${flow?.id}/steps`, { method: "POST", body: JSON.stringify(dto) }),
    onSuccess: () => {
      invalidateFlow();
      toast.success("Stage added");
      setIsAddingStep(false);
    },
    onError: (err: Error) => toast.error(err?.message || "Failed to create stage"),
  });

  const updateStepMutation = useMutation({
    mutationFn: ({ stepId, dto }: { stepId: string; dto: Record<string, unknown> }) =>
      fetchApi(`/service-flows/${flow?.id}/steps/${stepId}`, { method: "PATCH", body: JSON.stringify(dto) }),
    onSuccess: () => {
      invalidateFlow();
      toast.success("Stage updated");
      setEditingStep(null);
    },
    onError: (err: Error) => toast.error(err?.message || "Failed to update stage"),
  });

  const deleteStepMutation = useMutation({
    mutationFn: (stepId: string) =>
      fetchApi(`/service-flows/${flow?.id}/steps/${stepId}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidateFlow();
      toast.success("Stage removed");
      setEditingStep(null);
    },
    onError: (err: Error) => toast.error(err?.message || "Failed to remove stage"),
  });

  const updateFlowMutation = useMutation({
    mutationFn: (dto: Record<string, unknown>) =>
      fetchApi(`/service-flows/${flowId}`, { method: "PATCH", body: JSON.stringify(dto) }),
    onSuccess: () => {
      invalidateFlow();
      queryClient.invalidateQueries({ queryKey: ["service-flows"] });
      toast.success("Journey updated");
      setIsEditingDetails(false);
    },
    onError: (err: Error) => toast.error(err?.message || "Failed to update journey"),
  });

  // ── Panel actions ────────────────────────────────────────────────────────

  const closePanel = () => {
    setEditingStep(null);
    setIsAddingStep(false);
    setEditingEdge(null);
  };

  const handleSaveTransitions = (fromStepId: string, transitions: StepTransition[]) => {
    updateStepMutation.mutate({ stepId: fromStepId, dto: { transitions } });
  };

  const openEdit = (step: JourneyStep) => {
    setEditingStep(step);
    setIsAddingStep(false);
    setEditingEdge(null);
    setAttempted(false);
    setDraft(stageToDraft(step));
  };

  const openAdd = () => {
    setIsAddingStep(true);
    setEditingStep(null);
    setEditingEdge(null);
    setAttempted(false);
    setDraft(emptyDraft());
  };

  const handleSaveStep = () => {
    const result = validateStageDraft(draft, isAddingStep ? steps.length + 1 : undefined);
    if (!result.ok) {
      setAttempted(true);
      setInvalidSignal((n) => n + 1);
      return;
    }
    if (isAddingStep) {
      createStepMutation.mutate(result.dto);
    } else if (editingStep) {
      updateStepMutation.mutate({ stepId: editingStep.id, dto: result.dto });
    }
  };

  const openEditEdge = (edge: { source: string; target: string }) => {
    setEditingStep(null);
    setIsAddingStep(false);
    setEditingEdge(edge);
    const parentStep = flow?.steps?.find((s) => s.id === edge.source);
    const transition = parentStep?.transitions?.find((t) => t.toStepId === edge.target);
    setEdgeForm({
      label: transition?.label || "",
      isDefault: transition?.isDefault || false,
      conditionOutcome: transition?.condition?.outcome || "",
    });
  };

  const handleSaveEdge = () => {
    if (!editingEdge || !flow || Object.keys(edgeErrors).length > 0) return;
    const parentStep = flow.steps.find((s) => s.id === editingEdge.source);
    if (!parentStep) return;
    const updatedTransitions = (parentStep.transitions || []).map((t) => {
      if (t.toStepId === editingEdge.target) {
        return {
          ...t,
          label: edgeForm.label,
          isDefault: edgeForm.isDefault,
          condition: edgeForm.conditionOutcome ? { outcome: edgeForm.conditionOutcome } : null,
        };
      }
      if (edgeForm.isDefault) return { ...t, isDefault: false };
      return t;
    });
    updateStepMutation.mutate({ stepId: parentStep.id, dto: { transitions: updatedTransitions } });
    setEditingEdge(null);
  };

  const handleDeleteEdge = () => {
    if (!editingEdge || !flow) return;
    const parentStep = flow.steps.find((s) => s.id === editingEdge.source);
    if (!parentStep) {
      toast.info('Default sequential connections update automatically when stages are reordered.');
      setEditingEdge(null);
      return;
    }
    const existing = parentStep.transitions || [];
    if (existing.length === 0) {
      toast.info('Automatic step links cannot be removed individually — drag from handles to override routing.');
      setEditingEdge(null);
      return;
    }
    const remaining = existing.filter((t) => t.toStepId !== editingEdge.target);
    updateStepMutation.mutate({ stepId: parentStep.id, dto: { transitions: remaining } });
    setEditingEdge(null);
  };

  const handleSaveDetails = () => {
    if (!detailsForm.name.trim()) {
      setDetailsError("Journey name is required.");
      return;
    }
    setDetailsError(undefined);
    updateFlowMutation.mutate({
      name: detailsForm.name,
      description: detailsForm.description,
      serviceId: detailsForm.serviceId || null,
    });
  };

  const updatePayment = (patch: FlowPaymentPatch) => updateFlowMutation.mutate(patch);

  const panelOpen = Boolean(editingStep || isAddingStep || editingEdge);
  const saving = createStepMutation.isPending || updateStepMutation.isPending;

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <AdminLayout
      pageTitle={flow?.name || "Journey Builder"}
      pageSubtitle={flow?.description || "Build a step-by-step journey"}
      noPadding
    >
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-border bg-card px-4 py-2 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button type="button" variant="ghost" size="xs" onClick={() => router.push("/dashboard/journeys")}>
                <ArrowLeft className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Journeys</span>
                <span className="sr-only sm:hidden">Back to journeys</span>
              </Button>
              <span aria-hidden className="h-4 w-px shrink-0 bg-border" />
              <span aria-hidden className="shrink-0 rounded-md bg-primary/10 p-1.5 text-primary">
                <Workflow className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-sm font-semibold tracking-tight text-on-surface sm:text-base">
                    {flow?.name || "Journey Builder"}
                  </h2>
                  {linkedService && (
                    <Badge tone="info" size="sm" className="uppercase">
                      <Link2 className="size-2.5" aria-hidden />
                      {linkedService.name}
                    </Badge>
                  )}
                  {flow && !flow.serviceId && (
                    <Badge tone="warning" size="sm" className="uppercase">
                      <AlertCircle className="size-2.5" aria-hidden />
                      Unlinked
                    </Badge>
                  )}
                  {flow && flow.isActive === false && (
                    <Badge tone="neutral" size="sm" className="uppercase">
                      Paused
                    </Badge>
                  )}
                </div>
                {flow?.description && (
                  <p className="max-w-md truncate text-[11px] text-on-surface-variant" title={flow.description}>
                    {flow.description}
                  </p>
                )}
              </div>
            </div>

            {!flowLoading && flow && (
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant={flow.isActive === false ? "default" : "outline"}
                  size="xs"
                  loading={updateFlowMutation.isPending}
                  onClick={() => updateFlowMutation.mutate({ isActive: flow.isActive === false })}
                >
                  {flow.isActive === false ? "Publish" : "Pause"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    setDetailsForm({
                      name: flow.name,
                      description: flow.description || "",
                      serviceId: flow.serviceId || "",
                    });
                    setDetailsError(undefined);
                    setIsEditingDetails(true);
                  }}
                >
                  <Settings2 className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Settings</span>
                  <span className="sr-only sm:hidden">Journey settings</span>
                </Button>
                <Button type="button" variant="secondary" size="xs" onClick={() => setShowTemplateModal(true)}>
                  <BookOpen className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Templates</span>
                  <span className="sr-only sm:hidden">Templates</span>
                </Button>
                <Button type="button" size="xs" onClick={openAdd}>
                  <Plus className="size-3.5" aria-hidden /> Add stage
                </Button>
              </div>
            )}
          </div>
        </div>

        {flowLoading || !flow ? (
          <div className="flex flex-1 min-h-0 flex-col gap-3 p-4 sm:p-5" aria-busy="true" aria-label="Loading journey">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="min-h-[300px] flex-1 w-full rounded-xl" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
            <div className="relative flex min-h-[420px] flex-1 flex-col overflow-hidden bg-canvas lg:min-h-0">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-1.5 sm:px-5">
                <p className="text-xs text-on-surface-variant">
                  <span className="font-semibold text-on-surface">{customSteps.length}</span> custom stage
                  {customSteps.length !== 1 ? "s" : ""}
                  <span aria-hidden className="mx-1.5">
                    ·
                  </span>
                  <span className="font-semibold text-on-surface">{steps.length}</span> total
                </p>
                <div className="flex items-center gap-1.5">
                  <Button type="button" variant="outline" size="xs" onClick={() => setFitViewTrigger((v) => v + 1)}>
                    <Maximize2 className="size-3" aria-hidden /> Fit view
                  </Button>
                  <Button
                    type="button"
                    variant={showSummary ? "secondary" : "ghost"}
                    size="xs"
                    aria-expanded={showSummary}
                    aria-controls="journey-summary-panel"
                    onClick={() => {
                      setShowSummary((v) => !v);
                      if (!showSummary) setShowPaySettings(false);
                    }}
                  >
                    <FileText className="size-3" aria-hidden />
                    Summary
                    {showSummary ? <ChevronUp className="size-3" aria-hidden /> : <ChevronDown className="size-3" aria-hidden />}
                  </Button>
                  <Button
                    type="button"
                    variant={showPaySettings ? "secondary" : "ghost"}
                    size="xs"
                    aria-expanded={showPaySettings}
                    aria-controls="journey-payment-panel"
                    onClick={() => {
                      setShowPaySettings((v) => !v);
                      if (!showPaySettings) setShowSummary(false);
                    }}
                  >
                    <CreditCard className="size-3" aria-hidden />
                    <span>Payment</span>
                    <span className="hidden text-[11px] font-normal text-on-surface-variant md:inline">
                      · {paymentSummary(flow)}
                    </span>
                    {!onlinePaymentsActive && (flow.paymentTiming || "CHECKIN") !== "NONE" && (
                      <span className="size-1.5 rounded-full bg-amber-500" title="Online payments paused or not connected" />
                    )}
                    {showPaySettings ? <ChevronUp className="size-3" aria-hidden /> : <ChevronDown className="size-3" aria-hidden />}
                  </Button>
                </div>
              </div>

              {showSummary && (
                <div id="journey-summary-panel" className="max-h-[40dvh] shrink-0 overflow-y-auto border-b border-border bg-card px-4 py-2.5 sm:px-5">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                          <FileText className="size-3.5 text-primary" aria-hidden />
                          Journey summary &amp; customer walkthrough
                        </h3>
                        <span className="hidden text-[11px] text-on-surface-variant sm:inline">
                          (Sequential progression experienced by customers)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge size="sm" variant="outline">
                          {customSteps.length} custom stages · {steps.length} total
                        </Badge>
                        <Badge size="sm" variant="outline">
                          Payment: {paymentSummary(flow)}
                        </Badge>
                        {linkedService && (
                          <Badge size="sm" tone="info">
                            Service: {linkedService.name}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <StageWalkthrough steps={steps} selectedStepId={editingStep?.id} onStepClick={openEdit} />

                    <p className="border-t border-border pt-1.5 text-[11px] text-on-surface-variant">
                      <strong className="text-on-surface">Customer flow: </strong>
                      Customer joins via QR check-in → progresses through {customSteps.length} custom stages in sequence →
                      reception or operator completes check-out.
                    </p>
                  </div>
                </div>
              )}

              {showPaySettings && (
                <div id="journey-payment-panel" className="max-h-[40dvh] shrink-0 overflow-y-auto border-b border-border">
                  <PaymentSettings
                    flow={flow}
                    onlinePaymentsActive={onlinePaymentsActive}
                    stripeConnected={stripeConnected}
                    onUpdate={updatePayment}
                    onConnectStripe={() => router.push("/dashboard/settings/payments")}
                  />
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-hidden">
                <FlowBuilder
                  flow={flow}
                  selectedStepId={editingStep?.id}
                  fitViewTrigger={fitViewTrigger}
                  onEditStep={openEdit}
                  onDeleteStep={(step) => setStepToDelete(step.id)}
                  onSaveTransitions={handleSaveTransitions}
                  onEditEdge={openEditEdge}
                  onAddStage={openAdd}
                />
              </div>
            </div>

            <AnimatePresence mode="wait">
              {panelOpen &&
                (editingEdge ? (
                  <EdgeInspector
                    key={`edge-${editingEdge.source}-${editingEdge.target}`}
                    focusKey={`${editingEdge.source}-${editingEdge.target}`}
                    form={edgeForm}
                    errors={edgeErrors}
                    saving={updateStepMutation.isPending}
                    onChange={setEdgeForm}
                    onSave={handleSaveEdge}
                    onDelete={handleDeleteEdge}
                    onClose={closePanel}
                  />
                ) : (
                  <StageInspector
                    key={editingStep?.id ?? "new-stage"}
                    step={editingStep}
                    draft={draft}
                    errors={errors}
                    invalidSignal={invalidSignal}
                    advanced={isAdvancedMode}
                    saving={saving}
                    catalogActive={Boolean(flow.service?.enableCatalog)}
                    onAdvancedChange={setIsAdvancedMode}
                    onChange={setDraft}
                    onSave={handleSaveStep}
                    onDelete={editingStep ? () => setStepToDelete(editingStep.id) : undefined}
                    onClose={closePanel}
                  />
                ))}
            </AnimatePresence>
          </div>
        )}

        <JourneySettingsDialog
          open={isEditingDetails}
          form={detailsForm}
          error={detailsError}
          services={services}
          saving={updateFlowMutation.isPending}
          onChange={setDetailsForm}
          onSave={handleSaveDetails}
          onClose={() => setIsEditingDetails(false)}
        />

        <ApplyTemplateDialog
          open={showTemplateModal}
          catalog={businessCatalog}
          templates={templates}
          selectedSubType={selectedSubType}
          applying={applyBlueprintMutation.isPending}
          onSelect={(subType, templateKey) => {
            setSelectedSubType(subType);
            setSelectedTemplateKey(templateKey);
          }}
          onApply={() => applyBlueprintMutation.mutate(selectedTemplateKey)}
          onClose={() => setShowTemplateModal(false)}
        />
      </div>

      <ConfirmModal
        isOpen={!!stepToDelete}
        onClose={() => setStepToDelete(null)}
        onConfirm={async () => {
          if (!stepToDelete) return;
          try {
            await deleteStepMutation.mutateAsync(stepToDelete);
            setStepToDelete(null);
          } catch {
            // the mutation already shows an error toast
          }
        }}
        title="Remove Stage"
        description="Are you sure you want to remove this stage from the flow?"
        confirmText="Remove Stage"
        variant="danger"
        isLoading={deleteStepMutation.isPending}
      />
    </AdminLayout>
  );
}
