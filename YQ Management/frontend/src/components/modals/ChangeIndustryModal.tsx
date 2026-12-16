import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  ChevronLeft,
  Layers,
  Loader2,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  INDUSTRY_GROUPS,
  findSubIndustry,
  type IndustryGroup,
  type SubIndustry,
} from '../../lib/subIndustries';
import { getIndustryConfig } from '../../lib/industryConfig';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Notice,
} from '../ui';

interface ChangeIndustryModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  currentBusinessType: string;
  onSuccess?: (newBusinessType: string) => void;
}

export function ChangeIndustryModal({
  isOpen,
  onClose,
  tenantId,
  currentBusinessType,
  onSuccess,
}: ChangeIndustryModalProps) {
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedGroup, setSelectedGroup] = useState<IndustryGroup | null>(null);
  const [selectedSub, setSelectedSub] = useState<SubIndustry | null>(null);

  const [serviceStrategy, setServiceStrategy] = useState<
    'KEEP' | 'REMOVE_TEMPLATE_ONLY' | 'DELETE_ALL'
  >('REMOVE_TEMPLATE_ONLY');
  const [provisionNewService, setProvisionNewService] = useState(true);
  const [confirmInput, setConfirmInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: preview, isLoading: isLoadingPreview } = useQuery({
    queryKey: ['tenant', tenantId, 'industry-migration-preview'],
    queryFn: () =>
      fetchApi(`/tenant/${tenantId}/industry-migration-preview`).catch(() => ({
        currentBusinessType: currentBusinessType || 'general',
        totalServices: 0,
        templateServices: [],
        customServices: [],
        activeVisitsCount: 0,
      })),
    enabled: isOpen && !!tenantId,
  });

  const currentSub = findSubIndustry(currentBusinessType);
  const currentGroup = INDUSTRY_GROUPS.find(
    (g) =>
      g.id === currentBusinessType ||
      g.subIndustries.some((s) => s.id === currentBusinessType),
  );
  const currentConfig = getIndustryConfig(currentBusinessType);
  const targetConfig = selectedSub ? getIndustryConfig(selectedSub.id) : null;

  // Start over each time the dialog opens.
  const [wasOpen, setWasOpen] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setStep(1);
      setSelectedGroup(null);
      setSelectedSub(null);
      setServiceStrategy('REMOVE_TEMPLATE_ONLY');
      setProvisionNewService(true);
      setConfirmInput('');
    }
  }

  const handleProceedToAudit = () => {
    if (!selectedSub) {
      toast.error('Please select a business type to proceed.');
      return;
    }
    if (selectedSub.id === currentBusinessType) {
      toast.info('You already have this business type selected.');
      return;
    }
    setStep(2);
  };

  const handleExecuteChange = async () => {
    if (confirmInput.trim().toUpperCase() !== 'CONFIRM') {
      toast.error('Please type CONFIRM to authorize this change.');
      return;
    }
    if (!selectedSub || !tenantId) return;

    setIsSubmitting(true);
    try {
      await fetchApi(`/tenant/${tenantId}/change-industry`, {
        method: 'POST',
        body: JSON.stringify({
          newBusinessType: selectedSub.id,
          serviceStrategy,
          provisionNewService,
        }),
      });

      toast.success(
        `Business category changed to ${selectedSub.label}! Workspace reconfigured.`,
      );

      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });

      onSuccess?.(selectedSub.id);
      onClose();
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to change business category');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
      size="xl"
      flush
    >
      <DialogHeader onClose={isSubmitting ? undefined : onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-warning/20 bg-warning-soft text-warning">
            <ShieldAlert className="size-4" />
          </div>
          <div>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              Change Business Category &amp; Template
              <Badge tone="danger" size="sm">
                High Impact
              </Badge>
            </DialogTitle>
            <DialogDescription>
              {step === 1
                ? 'Step 1 of 2: Select your new industry vertical & business type'
                : 'Step 2 of 2: Impact audit, service handling & confirmation'}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-5">
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low p-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{currentSub?.icon || currentGroup?.icon || '🏢'}</span>
                <div>
                  <div className="text-[11px] font-medium text-on-surface-variant">
                    Current Business Type
                  </div>
                  <div className="text-sm font-semibold text-on-surface">
                    {currentSub?.label || currentBusinessType.replace(/_/g, ' ')}
                  </div>
                </div>
              </div>
              <p className="text-xs text-on-surface-variant">
                Changing this updates customer portal terminology, blueprints, and labels.
              </p>
            </div>

            {selectedGroup ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    onClick={() => {
                      setSelectedGroup(null);
                      setSelectedSub(null);
                    }}
                  >
                    <ChevronLeft className="size-3.5" /> Back to all categories
                  </Button>
                  <span className="text-xs font-medium text-on-surface-variant">
                    {selectedGroup.icon} {selectedGroup.label}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {selectedGroup.subIndustries.map((sub) => {
                    const isSelected = selectedSub?.id === sub.id;
                    const isCurrent = currentBusinessType === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => !isCurrent && setSelectedSub(sub)}
                        className={cn(
                          'relative rounded-xl border p-4 text-left transition-colors',
                          isCurrent
                            ? 'cursor-not-allowed border-border bg-surface-container opacity-55'
                            : isSelected
                              ? 'cursor-pointer border-primary bg-info-soft/40 ring-1 ring-primary/30'
                              : 'cursor-pointer border-border bg-surface-container-low hover:border-outline-variant',
                        )}
                      >
                        <div className="flex items-start justify-between">
                          <span className="mb-2 text-2xl">{sub.icon}</span>
                          {isCurrent && (
                            <Badge tone="neutral" size="sm">
                              Current Active
                            </Badge>
                          )}
                          {isSelected && !isCurrent && (
                            <CheckCircle2 className="size-4 text-primary" />
                          )}
                        </div>
                        <div className="text-sm font-semibold text-on-surface">{sub.label}</div>
                        <p className="mt-1 line-clamp-2 text-xs text-on-surface-variant">
                          {sub.description}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-1">
                          {sub.whatYouGet.slice(0, 3).map((stg, idx) => (
                            <Badge key={idx} tone="neutral" variant="outline" size="sm">
                              {stg}
                            </Badge>
                          ))}
                          {sub.whatYouGet.length > 3 && (
                            <Badge tone="neutral" size="sm">
                              +{sub.whatYouGet.length - 3}
                            </Badge>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Select New Industry Category
                </label>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {INDUSTRY_GROUPS.map((group) => {
                    const isCurrentGroup =
                      group.id === currentBusinessType ||
                      group.subIndustries.some((s) => s.id === currentBusinessType);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => setSelectedGroup(group)}
                        className="group flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-border bg-surface-container-low p-3.5 text-center transition-colors hover:border-primary/40 hover:bg-surface-container"
                      >
                        <span className="text-2xl transition-transform group-hover:scale-105">
                          {group.icon}
                        </span>
                        <span className="text-xs font-semibold leading-tight text-on-surface">
                          {group.label}
                        </span>
                        <span className="text-[11px] text-on-surface-variant">
                          {group.subIndustries.length} types{isCurrentGroup ? ' • Active' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 2 && selectedSub && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low p-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{currentSub?.icon || currentGroup?.icon || '🏢'}</span>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                    Current
                  </div>
                  <div className="text-sm font-semibold text-on-surface">
                    {currentSub?.label || currentBusinessType}
                  </div>
                </div>
              </div>

              <ArrowRightLeft className="size-4 shrink-0 text-warning" />

              <div className="flex items-center gap-3 text-right">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                    New Target
                  </div>
                  <div className="text-sm font-semibold text-primary">{selectedSub.label}</div>
                </div>
                <span className="text-2xl">{selectedSub.icon}</span>
              </div>
            </div>

            {isLoadingPreview ? (
              <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                <Loader2 className="size-4 animate-spin text-primary" /> Loading impact audit...
              </div>
            ) : preview && preview.activeVisitsCount > 0 ? (
              <Notice
                tone="warning"
                icon={<AlertTriangle />}
                title={`Attention: ${preview.activeVisitsCount} Active Visits In Progress`}
                className="text-xs"
              >
                Active customer visits are waiting or in service. Complete or clear active tickets
                before reconfiguring workflows.
              </Notice>
            ) : (
              <Notice tone="success" icon={<CheckCircle2 />} className="text-xs">
                No active customer visits in queues. Safe window for reconfiguration.
              </Notice>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                <Layers className="size-4 text-primary" />
                Audit: What this change will affect
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-3.5">
                  <div className="text-xs font-semibold text-primary">Terminology Shift</div>
                  <p className="text-xs text-on-surface-variant">
                    Service desk, portal, and TV displays update labels:
                  </p>
                  <div className="space-y-0.5 pt-1 text-xs text-on-surface">
                    <div>
                      <span className="text-on-surface-variant">Person: </span>
                      <span className="line-through text-on-surface-variant">
                        {currentConfig.terminology.customer}
                      </span>{' '}
                      →{' '}
                      <strong className="text-success">
                        {targetConfig?.terminology.customer || 'Customer'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Staff: </span>
                      <span className="line-through text-on-surface-variant">
                        {currentConfig.terminology.provider}
                      </span>{' '}
                      →{' '}
                      <strong className="text-success">
                        {targetConfig?.terminology.provider || 'Staff'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Token: </span>
                      <span className="line-through text-on-surface-variant">
                        {currentConfig.terminology.ticket}
                      </span>{' '}
                      →{' '}
                      <strong className="text-success">
                        {targetConfig?.terminology.ticket || 'Ticket'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-3.5">
                  <div className="text-xs font-semibold text-primary">Flow Blueprint</div>
                  <p className="text-xs text-on-surface-variant">
                    Standard stages for {selectedSub.label}:
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {selectedSub.whatYouGet.slice(0, 4).map((stage, i) => (
                      <Badge key={i} tone="neutral" variant="outline" size="sm">
                        {stage}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-3.5">
                  <div className="text-xs font-semibold text-primary">Service Desk</div>
                  <p className="text-xs text-on-surface-variant">
                    Desk action buttons, triage cards, and layout adapt to {selectedSub.label}{' '}
                    operations.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-on-surface">
                  Select Service Handling Strategy
                </label>
                <span className="text-xs text-on-surface-variant">
                  Existing services: {preview?.totalServices ?? 0}
                </span>
              </div>

              <div className="space-y-2">
                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
                    serviceStrategy === 'KEEP'
                      ? 'border-primary bg-info-soft/40'
                      : 'border-border bg-surface-container-low',
                  )}
                >
                  <input
                    type="radio"
                    name="serviceStrategy"
                    value="KEEP"
                    checked={serviceStrategy === 'KEEP'}
                    onChange={() => setServiceStrategy('KEEP')}
                    className="mt-1 accent-primary"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-on-surface">
                        Keep All Existing Services
                      </span>
                      <Badge tone="neutral" size="sm">
                        Safest
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      Keeps all {preview?.totalServices ?? 0} existing services and preserves all
                      queues untouched.
                    </p>
                  </div>
                </label>

                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
                    serviceStrategy === 'REMOVE_TEMPLATE_ONLY'
                      ? 'border-primary bg-info-soft/40'
                      : 'border-border bg-surface-container-low',
                  )}
                >
                  <input
                    type="radio"
                    name="serviceStrategy"
                    value="REMOVE_TEMPLATE_ONLY"
                    checked={serviceStrategy === 'REMOVE_TEMPLATE_ONLY'}
                    onChange={() => setServiceStrategy('REMOVE_TEMPLATE_ONLY')}
                    className="mt-1 accent-primary"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-on-surface">
                        Remove Previous Template Services Only
                      </span>
                      <Badge tone="info" size="sm">
                        Recommended
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      Removes {preview?.templateServices?.length ?? 0} auto-provisioned services while
                      keeping {preview?.customServices?.length ?? 0} custom services. Historical
                      visits remain archived.
                    </p>
                    {preview?.templateServices && preview.templateServices.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-on-surface-variant">
                        <span>To remove:</span>
                        {preview.templateServices.map((s: AnyFixMe) => (
                          <Badge key={s.id} tone="neutral" size="sm">
                            {s.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </label>

                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
                    serviceStrategy === 'DELETE_ALL'
                      ? 'border-danger bg-danger-soft/50'
                      : 'border-border bg-surface-container-low',
                  )}
                >
                  <input
                    type="radio"
                    name="serviceStrategy"
                    value="DELETE_ALL"
                    checked={serviceStrategy === 'DELETE_ALL'}
                    onChange={() => setServiceStrategy('DELETE_ALL')}
                    className="mt-1 accent-danger"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-danger">
                        Delete All Services (Clean Slate)
                      </span>
                      <Badge tone="danger" size="sm">
                        Destructive
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      Deletes all {preview?.totalServices ?? 0} services including custom ones and
                      unlinks active queues.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-container-low p-3.5">
              <input
                type="checkbox"
                checked={provisionNewService}
                onChange={(e) => setProvisionNewService(e.target.checked)}
                className="size-4 rounded border-input accent-primary"
              />
              <div>
                <div className="text-xs font-semibold text-on-surface">
                  Auto-provision starter service for {selectedSub.label}
                </div>
                <div className="text-xs text-on-surface-variant">
                  Creates a starter service with pre-configured {selectedSub.label} journey stages.
                </div>
              </div>
            </label>

            <div className="space-y-2.5 rounded-xl border border-danger/25 bg-danger-soft p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
                <div className="text-xs">
                  <span className="font-semibold text-danger">
                    Non-Reversible Action Confirmation
                  </span>
                  <p className="mt-0.5 text-on-surface-variant">
                    Type <strong className="font-mono text-danger">CONFIRM</strong> below to
                    authorize this workspace reconfiguration.
                  </p>
                </div>
              </div>
              <Input
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="Type CONFIRM to proceed"
                className="font-mono text-xs font-bold uppercase"
              />
            </div>
          </div>
        )}
      </DialogBody>

      <DialogFooter className="justify-between">
        {step === 1 ? (
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleProceedToAudit}
              disabled={!selectedSub || selectedSub.id === currentBusinessType}
            >
              Proceed to Impact Audit
              <ArrowRight className="size-4" />
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(1)}
              disabled={isSubmitting}
            >
              <ChevronLeft className="size-4" /> Back to Categories
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleExecuteChange}
              disabled={confirmInput.trim().toUpperCase() !== 'CONFIRM' || isSubmitting}
              loading={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Reconfiguring Workspace...
                </>
              ) : (
                <>
                  <Shield className="size-4" />
                  Authorize &amp; Apply Migration
                </>
              )}
            </Button>
          </>
        )}
      </DialogFooter>
    </Dialog>
  );
}
