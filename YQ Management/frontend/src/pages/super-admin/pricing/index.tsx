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
  PLAN_FEATURE_CATALOG,
  type PlanFeatureCategory,
  type PlanFeatures,
  type PlanLimits,
  normalizePlanLimits,
} from '@yq/shared';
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

const FEATURE_CATEGORIES: PlanFeatureCategory[] = [
  'Core Platform',
  'Messaging & AI',
  'Branding & Experience',
  'Analytics & Integrations',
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
  features: PlanFeatures;
  limits: PlanLimits;
  maxQueues?: number | null;
  maxVisits?: number | null;
  active?: boolean;
  type?: string;
  sortOrder?: number;
  prices?: { currency: string; monthlyPrice: number; annualPrice: number }[];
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
          limits: {
            ...plan.limits,
            dailyTicketCap: plan.limits.maxTokens,
          },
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
      toast.success('Plan deleted');
      setDeletePlanId(null);
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete plan (it may have active subscriptions)')),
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
      limits: {
        maxTokens: 1000,
        dailyTicketCap: 1000,
        maxServices: 5,
        maxQueues: 5,
        maxLocations: 1,
        maxStaff: 5,
        trialTotalCap: null,
        maxJourneyStages: null,
      },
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
                    {Array.isArray(plan.prices) && plan.prices.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {plan.prices.map((p) => (
                          <span
                            key={p.currency}
                            className="inline-flex items-center rounded-md border border-border bg-surface-container-low px-2 py-0.5 font-mono text-[11px] text-on-surface"
                          >
                            {p.currency} {formatMinorMoney(p.monthlyPrice, p.currency)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Quotas &amp; Allowances
                    </p>
                    {(() => {
                      const lim = normalizePlanLimits(plan.limits, plan);
                      return (
                        <div className="grid grid-cols-2 gap-1.5 text-on-surface-variant">
                          <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                            <span>Locations</span>
                            <span className="font-mono font-semibold text-on-surface">{lim.maxLocations}</span>
                          </div>
                          <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                            <span>Services</span>
                            <span className="font-mono font-semibold text-on-surface">{lim.maxServices}</span>
                          </div>
                          <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                            <span>Queues</span>
                            <span className="font-mono font-semibold text-on-surface">{lim.maxQueues}</span>
                          </div>
                          <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                            <span>Staff</span>
                            <span className="font-mono font-semibold text-on-surface">{lim.maxStaff >= 9999 ? '∞' : lim.maxStaff}</span>
                          </div>
                          <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                            <span>Tickets / day</span>
                            <span className="font-mono font-semibold text-on-surface">{lim.maxTokens.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                            <span>Journey stages</span>
                            <span className="font-mono font-semibold text-on-surface">{lim.maxJourneyStages ?? '∞'}</span>
                          </div>
                          {lim.trialTotalCap != null && (
                            <div className="col-span-2 flex justify-between rounded bg-surface-container-low px-2.5 py-1.5">
                              <span>Trial total cap</span>
                              <span className="font-mono font-semibold text-on-surface">{lim.trialTotalCap.toLocaleString()}</span>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Included Features
                      </p>
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        {PLAN_FEATURE_CATALOG.filter((f) => Boolean(plan.features?.[f.id])).length}/{PLAN_FEATURE_CATALOG.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {FEATURE_CATEGORIES.map((category) => (
                        <div key={category} className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                            {category}
                          </p>
                          <div className="grid grid-cols-1 gap-1">
                            {PLAN_FEATURE_CATALOG.filter((f) => f.category === category).map((feat) => {
                              const enabled = Boolean(plan.features?.[feat.id]);
                              return (
                                <div key={feat.id} className="flex items-center gap-2" title={feat.description}>
                                  {enabled ? (
                                    <Check className="size-3.5 text-success shrink-0" />
                                  ) : (
                                    <X className="size-3.5 text-on-surface-variant/35 shrink-0" />
                                  )}
                                  <span className={enabled ? 'text-on-surface' : 'text-on-surface-variant'}>
                                    {feat.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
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
                        limits: normalizePlanLimits(plan.limits, plan),
                      })
                    }
                  >
                    <Edit className="size-3.5" /> Edit Plan &amp; Currency
                  </Button>
                  {plan.id && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${plan.name}`}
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
                    <Field label="Max Queues">
                      <Input
                        type="number"
                        value={editingPlan.limits.maxQueues ?? 1}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: { ...editingPlan.limits, maxQueues: Number(e.target.value) },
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
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setEditingPlan({
                            ...editingPlan,
                            limits: { ...editingPlan.limits, maxTokens: val, dailyTicketCap: val },
                          });
                        }}
                      />
                    </Field>
                    <Field label="Emails with news / Month">
                      <Input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={editingPlan.limits.marketingEmailsPerMonth ?? ''}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: {
                              ...editingPlan.limits,
                              marketingEmailsPerMonth: Number(e.target.value) || 0,
                            },
                          })
                        }
                      />
                    </Field>
                    <Field label="Max Journey Stages (blank = ∞)">
                      <Input
                        type="number"
                        placeholder="Unlimited"
                        value={editingPlan.limits.maxJourneyStages ?? ''}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: {
                              ...editingPlan.limits,
                              maxJourneyStages: e.target.value === '' ? null : Number(e.target.value),
                            },
                          })
                        }
                      />
                    </Field>
                    <Field label="Trial Total Cap (blank = none)">
                      <Input
                        type="number"
                        placeholder="None"
                        value={editingPlan.limits.trialTotalCap ?? ''}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            limits: {
                              ...editingPlan.limits,
                              trialTotalCap: e.target.value === '' ? null : Number(e.target.value),
                            },
                          })
                        }
                      />
                    </Field>
                    <Field label="Trial Days">
                      <Input
                        type="number"
                        value={editingPlan.trialDays ?? 0}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, trialDays: Number(e.target.value) })
                        }
                      />
                    </Field>
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                    <Shield className="size-3.5 text-primary" /> Feature Flags
                  </p>
                  <div className="space-y-3">
                    {FEATURE_CATEGORIES.map((category) => (
                      <div key={category} className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/80">
                          {category}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {PLAN_FEATURE_CATALOG.filter((f) => f.category === category).map((feat) => (
                            <label
                              key={feat.id}
                              title={feat.description}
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
                              <span className="truncate">{feat.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {editingPlan.id && (
                <div className="border-t border-border pt-4">
                  <PlanPriceBook planId={editingPlan.id} planType={editingPlan.type} />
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
        title="Delete Plan"
        description="Permanently delete this subscription plan? Plans with active or historical subscriptions cannot be deleted—toggle their status to Draft instead."
        confirmText="Delete Plan"
        variant="danger"
        isLoading={deletePlanMutation.isPending}
      />
    </SuperAdminLayout>
  );
}
