import React, { useEffect, useState } from 'react';
import { ArrowRight, Boxes, Check, ChevronRight, LayoutTemplate, Loader2, Workflow } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useRouter } from 'next/router';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
} from '../ui';

interface CreateJourneyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Step = 'service' | 'template';

export function CreateJourneyModal({ isOpen, onClose }: CreateJourneyModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<Step>('service');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [journeyName, setJourneyName] = useState('');
  const [journeyDescription, setJourneyDescription] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep('service');
      setSelectedServiceId('');
      setJourneyName('');
      setJourneyDescription('');
      setSelectedTemplate('');
    }
  }, [isOpen]);

  const { data: services = [], isLoading: servicesLoading } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const { data: flows = [] } = useQuery({
    queryKey: ['service-flows'],
    queryFn: () => fetchApi('/service-flows'),
    enabled: isOpen,
  });

  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ['journey-templates'],
    queryFn: () => fetchApi('/service-flows/templates/list'),
    enabled: isOpen && step === 'template',
  });

  const linkedServiceIds = new Set<string>(
    (flows as AnyFixMe[]).map((f) => f.serviceId).filter(Boolean),
  );

  const availableServices = (services as AnyFixMe[]).filter((s) => !linkedServiceIds.has(s.id));
  const selectedServiceObj = (services as AnyFixMe[]).find((s) => s.id === selectedServiceId);

  const createMutation = useMutation({
    mutationFn: async () => {
      if (selectedTemplate) {
        const flow = await fetchApi(
          `/service-flows/templates/${selectedTemplate}/apply?serviceId=${selectedServiceId}`,
          { method: 'POST' },
        );
        if (journeyName.trim()) {
          await fetchApi(`/service-flows/${flow.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: journeyName.trim() || flow.name,
              description: journeyDescription.trim() || flow.description,
            }),
          });
        }
        return flow;
      }

      return fetchApi('/service-flows', {
        method: 'POST',
        body: JSON.stringify({
          name: journeyName.trim() || selectedServiceObj?.name || 'New Journey',
          description: journeyDescription.trim(),
          serviceId: selectedServiceId,
        }),
      });
    },
    onSuccess: (data) => {
      toast.success('Journey created!');
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      onClose();
      router.push(`/dashboard/journeys/${data.id}`);
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to create journey'),
  });

  const canProceedToTemplate = !!selectedServiceId;
  const canCreate = !!selectedServiceId;

  const handleServiceSelect = (id: string) => {
    setSelectedServiceId(id);
    const svc = (services as AnyFixMe[]).find((s) => s.id === id);
    if (svc && !journeyName) {
      setJourneyName(svc.name);
      if (svc.description && !journeyDescription) setJourneyDescription(svc.description);
    }
  };

  const selectedTemplateObj = (templates as AnyFixMe[]).find((t) => t.key === selectedTemplate);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <Workflow className="size-4" />
          </div>
          <div>
            <DialogTitle>New Journey</DialogTitle>
            <DialogDescription>Design a multi-step flow for a service</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="flex items-center gap-2 border-b border-border bg-surface-container-low px-5 py-2.5">
        {[
          { id: 'service', label: 'Select Service' },
          { id: 'template', label: 'Choose Template' },
        ].map((s, i) => {
          const isActive = step === s.id;
          const isDone = s.id === 'service' && step === 'template';
          return (
            <React.Fragment key={s.id}>
              {i > 0 && <ChevronRight className="size-3.5 text-on-surface-variant" />}
              <div
                className={cn(
                  'flex items-center gap-1.5 text-xs font-medium transition-colors',
                  isDone
                    ? 'text-primary'
                    : isActive
                      ? 'text-on-surface'
                      : 'text-on-surface-variant',
                )}
              >
                {isDone ? (
                  <span className="flex size-4 items-center justify-center rounded-full bg-primary text-white">
                    <Check className="size-2.5" />
                  </span>
                ) : (
                  <span
                    className={cn(
                      'flex size-4 items-center justify-center rounded-full text-[10px] font-semibold',
                      isActive
                        ? 'bg-primary text-white'
                        : 'bg-surface-container-highest text-on-surface-variant',
                    )}
                  >
                    {i + 1}
                  </span>
                )}
                {s.label}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <DialogBody className="space-y-4">
        {step === 'service' && (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-on-surface">
                Which service will this journey belong to?
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Each service can have one journey. Only services without a journey are shown.
              </p>
            </div>

            {servicesLoading ? (
              <div className="flex items-center justify-center py-8 text-on-surface-variant">
                <Loader2 className="mr-2 size-4 animate-spin text-primary" />
                <span className="text-xs">Loading services...</span>
              </div>
            ) : availableServices.length === 0 ? (
              <EmptyState
                icon={<Boxes className="size-5" />}
                title="All services have journeys"
                description="Every existing service already has a journey. Create a new service first."
              />
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {availableServices.map((svc: AnyFixMe) => {
                  const selected = selectedServiceId === svc.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => handleServiceSelect(svc.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors',
                        selected
                          ? 'border-primary bg-info-soft/40'
                          : 'border-border bg-surface-container-low hover:border-outline-variant',
                      )}
                    >
                      <div
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-lg',
                          selected
                            ? 'bg-info-soft text-primary'
                            : 'bg-surface-container text-on-surface-variant',
                        )}
                      >
                        <Workflow className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-on-surface">
                          {svc.name}
                        </div>
                        {svc.description && (
                          <div className="mt-0.5 truncate text-xs text-on-surface-variant">
                            {svc.description}
                          </div>
                        )}
                      </div>
                      {selected && <Check className="size-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedServiceId && (
              <div className="border-t border-border pt-4">
                <Field label="Journey Name" hint="Optional, defaults to the selected service name.">
                  <Input
                    type="text"
                    value={journeyName}
                    onChange={(e) => setJourneyName(e.target.value)}
                    placeholder={selectedServiceObj?.name || 'Journey name...'}
                  />
                </Field>
              </div>
            )}
          </div>
        )}

        {step === 'template' && (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-on-surface">
                Start from a template or blank canvas?
              </p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Templates provide a ready-made flow for your industry that you can customize later.
              </p>
            </div>

            {templatesLoading ? (
              <div className="flex items-center justify-center py-6 text-on-surface-variant">
                <Loader2 className="mr-2 size-4 animate-spin text-primary" />
                <span className="text-xs">Loading templates...</span>
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => setSelectedTemplate('')}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors',
                    selectedTemplate === ''
                      ? 'border-primary bg-info-soft/40'
                      : 'border-border bg-surface-container-low hover:border-outline-variant',
                  )}
                >
                  <div
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg',
                      selectedTemplate === ''
                        ? 'bg-info-soft text-primary'
                        : 'bg-surface-container text-on-surface-variant',
                    )}
                  >
                    <LayoutTemplate className="size-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium text-on-surface">Blank Canvas</div>
                    <div className="mt-0.5 text-xs text-on-surface-variant">
                      Start with just check-in and check-out
                    </div>
                  </div>
                  {selectedTemplate === '' && <Check className="size-4 shrink-0 text-primary" />}
                </button>

                {(templates as AnyFixMe[]).map((tpl) => {
                  const selected = selectedTemplate === tpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => setSelectedTemplate(tpl.key)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors',
                        selected
                          ? 'border-primary bg-info-soft/40'
                          : 'border-border bg-surface-container-low hover:border-outline-variant',
                      )}
                    >
                      <div
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-lg text-sm',
                          selected ? 'bg-info-soft' : 'bg-surface-container',
                        )}
                      >
                        {tpl.icon || '📋'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-on-surface">
                            {tpl.name}
                          </span>
                          <Badge tone="neutral" size="sm">
                            {tpl.stepCount} stages
                          </Badge>
                        </div>
                        {tpl.description && (
                          <div className="mt-0.5 truncate text-xs text-on-surface-variant">
                            {tpl.description}
                          </div>
                        )}
                      </div>
                      {selected && <Check className="size-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-1 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-on-surface-variant">Service:</span>
                <span className="font-semibold text-on-surface">{selectedServiceObj?.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-on-surface-variant">Journey Name:</span>
                <span className="font-semibold text-on-surface">
                  {journeyName || selectedServiceObj?.name || '—'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-on-surface-variant">Template:</span>
                <span className="font-semibold text-on-surface">
                  {selectedTemplateObj?.name || 'Blank Canvas'}
                </span>
              </div>
            </div>
          </div>
        )}
      </DialogBody>

      <DialogFooter className="justify-between">
        {step === 'service' ? (
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => setStep('template')}
              disabled={!canProceedToTemplate}
            >
              Next <ChevronRight className="size-4" />
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={() => setStep('service')}>
              Back
            </Button>
            <Button
              type="button"
              onClick={() => createMutation.mutate()}
              disabled={!canCreate || createMutation.isPending}
              loading={createMutation.isPending}
            >
              {createMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Creating...
                </>
              ) : (
                <>
                  Create Journey <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </>
        )}
      </DialogFooter>
    </Dialog>
  );
}
