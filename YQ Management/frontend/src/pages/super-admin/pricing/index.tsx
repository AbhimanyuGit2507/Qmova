import React, { useState } from 'react';
import Head from 'next/head';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Edit, Plus, Shield, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { PlanPriceBook } from '@/components/super-admin/PlanPriceBook';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { fetchApi, fetchSa } from '@/lib/api';
import { formatMinorMoney, getErrorMessage } from '@/lib/super-admin';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Textarea,
} from '@/components/ui';

const ALL_FEATURES = [
  { id: 'whatsappNotifications', label: 'WhatsApp Notifications' },
  { id: 'whatsappChat', label: 'WhatsApp Live Chat' },
  { id: 'whatsappChatbot', label: 'AI WhatsApp Chatbot' },
  { id: 'customBranding', label: 'Custom Branding' },
  { id: 'multiLocation', label: 'Multi-Location' },
  { id: 'advancedAnalytics', label: 'Advanced Analytics' },
  { id: 'appointmentsModule', label: 'Appointments Module' },
  { id: 'apiAccess', label: 'API & Webhooks' },
  { id: 'textToSpeech', label: 'TV Text-to-Speech' },
];

export interface PlanData {
  id?: string;
  name: string;
  description: string;
  price: number;
  annualPrice: number;
  currency: string;
  billingInterval: string;
  trialDays: number;
  features: Record<string, boolean | undefined>;
  limits: {
    maxTokens: number;
    maxServices: number;
    maxLocations: number;
    maxStaff: number;
  };
  active?: boolean;
  type?: string;
  sortOrder?: number;
}

export default function SuperAdminPricingPage() {
  const queryClient = useQueryClient();
  const [editingPlan, setEditingPlan] = useState<PlanData | null>(null);
  const [deletePlanId, setDeletePlanId] = useState<string | null>(null);

  const { data: plans = [], isLoading } = useQuery<PlanData[]>({
    queryKey: ['plans'],
    queryFn: () => fetchSa<PlanData[]>('/billing/plans', []),
  });

  const savePlanMutation = useMutation({
    mutationFn: (plan: PlanData) => {
      const url = plan.id ? `/billing/plans/${plan.id}` : '/billing/plans';
      const method = plan.id ? 'PUT' : 'POST';
      return fetchApi(url, {
        method,
        body: JSON.stringify({
          name: plan.name,
          description: plan.description,
          type: plan.type,
          billingInterval: plan.billingInterval?.toUpperCase() || 'MONTHLY',
          price: plan.price,
          annualPrice: plan.annualPrice,
          currency: plan.currency,
          trialDays: plan.trialDays,
          features: plan.features,
          limits: plan.limits,
          sortOrder: plan.sortOrder,
          active: plan.active !== undefined ? plan.active : true,
        }),
      });
    },
    onSuccess: () => {
      toast.success('Subscription plan saved');
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-active-plans'] });
      setEditingPlan(null);
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to save plan')),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (plan: PlanData) =>
      fetchApi(`/billing/plans/${plan.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: plan.active ? 'INACTIVE' : 'ACTIVE' }),
      }),
    onSuccess: () => {
      toast.success('Plan status updated');
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
  });

  const deletePlanMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/billing/plans/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Plan archived');
      setDeletePlanId(null);
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to archive plan')),
  });

  const handleCreate = () => {
    setEditingPlan({
      name: '',
      description: '',
      price: 0,
      annualPrice: 0,
      currency: 'ZAR',
      billingInterval: 'MONTHLY',
      trialDays: 0,
      features: {},
      limits: { maxTokens: 1000, maxServices: 5, maxLocations: 1, maxStaff: 5 },
      active: true,
    });
  };

  return (
    <SuperAdminLayout pageTitle="Plans & Pricing">
      <Head>
        <title>Plans &amp; Pricing | Super Admin</title>
      </Head>

      <div className="space-y-6">
        <PageHeader
          title="Plans & Pricing Catalog"
          description="Configure standard subscription tiers, regional currencies, feature entitlements, and workspace resource quotas."
          actions={
            <Button size="sm" onClick={handleCreate}>
              <Plus className="size-3.5" />
              <span>New Plan</span>
            </Button>
          }
        />

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-80 rounded-xl bg-surface-container animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((plan) => (
              <SectionCard key={plan.id} className={plan.active === false ? 'opacity-65 flex flex-col' : 'flex flex-col'}>
                <SectionCardHeader
                  title={plan.name}
                  description={plan.description || undefined}
                  actions={
                    <button
                      type="button"
                      onClick={() => toggleStatusMutation.mutate(plan)}
                      className="cursor-pointer"
                    >
                      <Badge tone={plan.active ? 'success' : 'neutral'} size="sm" dot>
                        {plan.active ? 'Active' : 'Draft'}
                      </Badge>
                    </button>
                  }
                />

                <SectionCardBody className="flex-1 space-y-4 text-xs">
                  <div className="rounded-lg border border-border bg-surface-container-low p-3 space-y-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-semibold font-mono text-on-surface tabular-nums">
                        {formatMinorMoney(plan.price, plan.currency)}
                      </span>
                      <span className="text-on-surface-variant">/mo</span>
                    </div>
                    {plan.annualPrice > 0 && (
                      <div className="flex items-center gap-2 text-on-surface-variant">
                        <span className="font-mono tabular-nums">
                          {formatMinorMoney(plan.annualPrice, plan.currency)} /yr
                        </span>
                        {plan.price > 0 && (
                          <Badge tone="success" size="sm">
                            {Math.round(((plan.price * 12 - plan.annualPrice) / (plan.price * 12)) * 100)}% OFF
                          </Badge>
                        )}
                      </div>
                    )}
                    {(plan.trialDays || 0) > 0 && (
                      <Badge tone="info" size="sm">{plan.trialDays}-day one-time trial</Badge>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Quotas &amp; Allowances
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-on-surface-variant">
                      <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                        <span>Locations</span>
                        <span className="font-mono font-semibold text-on-surface">{plan.limits?.maxLocations ?? 1}</span>
                      </div>
                      <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                        <span>Services</span>
                        <span className="font-mono font-semibold text-on-surface">{plan.limits?.maxServices ?? 1}</span>
                      </div>
                      <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                        <span>Staff</span>
                        <span className="font-mono font-semibold text-on-surface">{plan.limits?.maxStaff ?? 1}</span>
                      </div>
                      <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                        <span>Tickets</span>
                        <span className="font-mono font-semibold text-on-surface">{plan.limits?.maxTokens ?? '—'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Included Features
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {ALL_FEATURES.map((feat) => {
                        const enabled = Boolean(plan.features?.[feat.id]);
                        return (
                          <div key={feat.id} className="flex items-center gap-2">
                            {enabled ? (
                              <Check className="size-3.5 text-success shrink-0" />
                            ) : (
                              <X className="size-3.5 text-on-surface-variant/40 shrink-0" />
                            )}
                            <span className={enabled ? 'text-on-surface' : 'text-on-surface-variant/60'}>
                              {feat.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </SectionCardBody>

                <SectionCardFooter>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setEditingPlan({
                        ...plan,
                        features: plan.features || {},
                        limits: {
                          maxTokens: plan.limits?.maxTokens ?? 1000,
                          maxServices: plan.limits?.maxServices ?? 5,
                          maxLocations: plan.limits?.maxLocations ?? 1,
                          maxStaff: plan.limits?.maxStaff ?? 5,
                        },
                      })
                    }
                  >
                    <Edit className="size-3.5" /> Edit Plan &amp; Currency
                  </Button>
                  {plan.id && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-danger hover:bg-danger-soft"
                      onClick={() => setDeletePlanId(plan.id!)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </SectionCardFooter>
              </SectionCard>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Plan Modal */}
      <Dialog open={Boolean(editingPlan)} onOpenChange={(v) => !v && setEditingPlan(null)} size="lg" flush>
        <DialogHeader onClose={() => setEditingPlan(null)}>
          <DialogTitle>{editingPlan?.id ? `Edit ${editingPlan.name}` : 'Create Standard Plan'}</DialogTitle>
          <DialogDescription>Configure tier pricing, multi-currency overrides, resource limits, and entitlements.</DialogDescription>
        </DialogHeader>
        {editingPlan && (
          <>
            <DialogBody className="space-y-5 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Plan Name" required>
                  <Input
                    value={editingPlan.name}
                    onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  />
                </Field>
                <Field label={`Monthly Price (${editingPlan.currency})`}>
                  <Input
                    type="number"
                    value={editingPlan.price ? editingPlan.price / 100 : 0}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, price: Math.round(Number(e.target.value) * 100) })
                    }
                  />
                </Field>
                <Field label={`Annual Price (${editingPlan.currency})`}>
                  <Input
                    type="number"
                    value={editingPlan.annualPrice ? editingPlan.annualPrice / 100 : 0}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, annualPrice: Math.round(Number(e.target.value) * 100) })
                    }
                  />
                </Field>
              </div>

              <Field label="Description">
                <Textarea
                  rows={2}
                  value={editingPlan.description || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                />
              </Field>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-border pt-4">
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Resource Quotas
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label="Max Services">
                      <Input
                        type="number"
                        value={editingPlan.limits.maxServices ?? 1}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: { ...editingPlan.limits, maxServices: Number(e.target.value) },
                          })
                        }
                      />
                    </Field>
                    <Field label="Max Locations">
                      <Input
                        type="number"
                        value={editingPlan.limits.maxLocations ?? 1}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: { ...editingPlan.limits, maxLocations: Number(e.target.value) },
                          })
                        }
                      />
                    </Field>
                    <Field label="Max Staff">
                      <Input
                        type="number"
                        value={editingPlan.limits.maxStaff ?? 1}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: { ...editingPlan.limits, maxStaff: Number(e.target.value) },
                          })
                        }
                      />
                    </Field>
                    <Field label="Max Tickets / Day">
                      <Input
                        type="number"
                        value={editingPlan.limits.maxTokens ?? 500}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: { ...editingPlan.limits, maxTokens: Number(e.target.value) },
                          })
                        }
                      />
                    </Field>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                    <Shield className="size-3.5 text-primary" /> Feature Flags
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {ALL_FEATURES.map((feat) => (
                      <label
                        key={feat.id}
                        className="flex items-center gap-2 rounded-lg border border-border bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(editingPlan.features?.[feat.id])}
                          onChange={(e) =>
                            setEditingPlan({
                              ...editingPlan,
                              features: { ...editingPlan.features, [feat.id]: e.target.checked },
                            })
                          }
                          className="size-3.5 accent-primary"
                        />
                        <span>{feat.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {editingPlan.id && (
                <div className="border-t border-border pt-4">
                  <PlanPriceBook planId={editingPlan.id} />
                </div>
              )}
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingPlan(null)}>Cancel</Button>
              <Button
                disabled={!editingPlan.name}
                loading={savePlanMutation.isPending}
                onClick={() => savePlanMutation.mutate(editingPlan)}
              >
                Save Plan
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      <ConfirmModal
        isOpen={Boolean(deletePlanId)}
        onClose={() => setDeletePlanId(null)}
        onConfirm={() => deletePlanId && deletePlanMutation.mutate(deletePlanId)}
        title="Archive Plan"
        description="Archive this subscription plan? Existing subscribers keep their terms until renewal."
        confirmText="Archive Plan"
        variant="danger"
        isLoading={deletePlanMutation.isPending}
      />
    </SuperAdminLayout>
  );
}
