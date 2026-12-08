import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import {
  Save,
  Plus,
  GripVertical,
  Trash2,
  MessagesSquare,
  FormInput,
  PhoneCall,
  LayoutTemplate,
  Loader2,
  Upload,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { FeatureNudge } from '../FeatureNudge';
import { usePlan } from '../../hooks/usePlan';
import { PlanSelectModal } from '../billing/PlanSelectModal';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  Switch,
  Tabs,
  Textarea,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface FormField {
  id: string;
  type: string;
  label: string;
  required: boolean;
  options?: string[];
}

const PRESET_TEMPLATES = [
  {
    name: 'Hospital / Clinic',
    fields: [
      { id: 't_symptoms', type: 'textarea', label: 'Primary Symptoms', required: true },
      {
        id: 't_fever',
        type: 'dropdown',
        label: 'Do you have a fever?',
        required: true,
        options: ['Yes', 'No'],
      },
      {
        id: 't_travel',
        type: 'dropdown',
        label: 'Have you traveled recently?',
        required: false,
        options: ['Yes', 'No'],
      },
    ],
  },
  {
    name: 'Restaurant / Dining',
    fields: [
      {
        id: 't_party',
        type: 'dropdown',
        label: 'Party Size',
        required: true,
        options: ['1-2', '3-4', '5-6', '7+'],
      },
      {
        id: 't_seating',
        type: 'dropdown',
        label: 'Seating Preference',
        required: false,
        options: ['Indoor', 'Outdoor', 'Any'],
      },
      { id: 't_allergies', type: 'textarea', label: 'Any allergies?', required: false },
    ],
  },
  {
    name: 'General Queue',
    fields: [{ id: 't_purpose', type: 'text', label: 'Purpose of Visit', required: true }],
  },
];

export default function CustomerExperienceSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const plan = usePlan();
  const rawSub = typeof router.query.subtab === 'string' ? router.query.subtab : 'portal';
  const activeTab: 'portal' | 'intake' | 'feedback' =
    rawSub === 'intake' || rawSub === 'feedback' ? rawSub : 'portal';
  const setActiveTab = (next: 'portal' | 'intake' | 'feedback') => {
    router.replace(
      { pathname: router.pathname, query: { ...router.query, subtab: next } },
      undefined,
      { shallow: true },
    );
  };
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const { data: tenant = null, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const isCustomBrandingAllowed = Boolean(
    tenant?.planFeatures?.customBranding !== false &&
      (plan.isTrialActive || plan.isFeatureEnabled('customBranding')),
  );

  const [config, setConfig] = useState<AnyFixMe>({
    portal: { welcomeTitle: '', welcomeMessage: '', supportContact: '' },
    globalIntakeForm: [],
    feedback: { enabled: false, questions: [] },
    tvPrivacyMode: 'FULL_NAME',
  });

  const [brandingConfig, setBrandingConfig] = useState<AnyFixMe>({
    enabled: false,
    logoUrl: '',
    primaryColor: '#1571FF',
  });

  useEffect(() => {
    if (tenant) {
      if (tenant.customerExperience) {
        setConfig({
          portal: tenant.customerExperience.portal || {
            welcomeTitle: '',
            welcomeMessage: '',
            supportContact: '',
          },
          globalIntakeForm: tenant.customerExperience.globalIntakeForm || [],
          feedback: tenant.customerExperience.feedback || { enabled: false, questions: [] },
          tvPrivacyMode:
            tenant.customerExperience.tvPrivacyMode ||
            (tenant.strictPrivacyMode ? 'TICKET_ONLY' : 'FULL_NAME'),
        });
      } else if (tenant.strictPrivacyMode) {
        setConfig((prev: AnyFixMe) => ({ ...prev, tvPrivacyMode: 'TICKET_ONLY' }));
      }
      const canBrand = Boolean(
        tenant.planFeatures?.customBranding !== false &&
          (plan.isTrialActive || plan.isFeatureEnabled('customBranding')),
      );
      setBrandingConfig({
        enabled: canBrand && Boolean(tenant.branding?.enabled),
        logoUrl: tenant.branding?.logoUrl || '',
        primaryColor: tenant.branding?.primaryColor || '#1571FF',
      });
    }
  }, [tenant, plan]);

  const saveSettingsMutation = useMutation({
    mutationFn: (data: {
      newConfig: AnyFixMe;
      branding: AnyFixMe;
      strictPrivacyMode?: boolean;
    }) =>
      fetchApi(`/tenant/${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          customerExperience: data.newConfig,
          branding: data.branding,
          strictPrivacyMode: data.strictPrivacyMode,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Customer Experience settings saved!');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const uploadLogoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('logo', file);
      return fetchApi(`/tenant/${tenant.id}/logo`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: (data) => {
      if (data && data.logoUrl) {
        setBrandingConfig((prev: AnyFixMe) => ({ ...prev, logoUrl: data.logoUrl }));
        toast.success('Logo uploaded successfully');
      }
    },
    onError: () => toast.error('Failed to upload logo'),
  });

  const handleSave = () => {
    const tvMode = config.tvPrivacyMode || 'FULL_NAME';
    const newConfig = {
      ...(typeof tenant?.customerExperience === 'object' ? tenant.customerExperience : {}),
      ...config,
      tvPrivacyMode: tvMode,
    };
    const finalBranding = isCustomBrandingAllowed
      ? brandingConfig
      : { ...brandingConfig, enabled: false };
    saveSettingsMutation.mutate({
      newConfig,
      branding: finalBranding,
      strictPrivacyMode: tvMode === 'TICKET_ONLY',
    });
  };

  const handleAddField = (path: 'globalIntakeForm' | 'feedback.questions') => {
    setConfig((prev: AnyFixMe) => {
      const newField = {
        id: `field_${Date.now()}`,
        type: 'text',
        label: 'New Question',
        required: false,
      };
      if (path === 'globalIntakeForm') {
        return { ...prev, globalIntakeForm: [...prev.globalIntakeForm, newField] };
      }
      return {
        ...prev,
        feedback: { ...prev.feedback, questions: [...prev.feedback.questions, newField] },
      };
    });
  };

  const handleUpdateField = (
    path: 'globalIntakeForm' | 'feedback.questions',
    index: number,
    updates: Partial<FormField>,
  ) => {
    setConfig((prev: AnyFixMe) => {
      if (path === 'globalIntakeForm') {
        const newArr = [...prev.globalIntakeForm];
        newArr[index] = { ...newArr[index], ...updates };
        return { ...prev, globalIntakeForm: newArr };
      }
      const newArr = [...prev.feedback.questions];
      newArr[index] = { ...newArr[index], ...updates };
      return { ...prev, feedback: { ...prev.feedback, questions: newArr } };
    });
  };

  const handleRemoveField = (
    path: 'globalIntakeForm' | 'feedback.questions',
    index: number,
  ) => {
    setConfig((prev: AnyFixMe) => {
      if (path === 'globalIntakeForm') {
        const newArr = [...prev.globalIntakeForm];
        newArr.splice(index, 1);
        return { ...prev, globalIntakeForm: newArr };
      }
      const newArr = [...prev.feedback.questions];
      newArr.splice(index, 1);
      return { ...prev, feedback: { ...prev.feedback, questions: newArr } };
    });
  };

  const renderFormBuilder = (
    path: 'globalIntakeForm' | 'feedback.questions',
    title: string,
    description: string,
  ) => {
    const fields: FormField[] =
      path === 'globalIntakeForm' ? config.globalIntakeForm : config.feedback.questions;

    return (
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
            <p className="mt-0.5 text-xs text-on-surface-variant">{description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {path === 'globalIntakeForm' && (
              <select
                onChange={(e) => {
                  const t = PRESET_TEMPLATES.find((tpl) => tpl.name === e.target.value);
                  if (t) {
                    setConfig((prev: AnyFixMe) => ({ ...prev, globalIntakeForm: t.fields }));
                  }
                  e.target.value = '';
                }}
                aria-label="Load form preset"
                className={cn(fieldBase, 'h-8 w-auto cursor-pointer py-1 text-xs')}
              >
                <option value="">Load Template...</option>
                {PRESET_TEMPLATES.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleAddField(path)}
            >
              <Plus className="size-3.5" />
              Add Question
            </Button>
          </div>
        </div>

        <div className="p-5 space-y-3">
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface-container-low/50 p-4"
            >
              <div className="pt-2 text-outline">
                <GripVertical className="size-4 cursor-grab" />
              </div>
              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Field label="Field Label">
                    <Input
                      type="text"
                      value={field.label}
                      onChange={(e) => handleUpdateField(path, index, { label: e.target.value })}
                    />
                  </Field>
                  <Field label="Field Type">
                    <select
                      value={field.type}
                      onChange={(e) => handleUpdateField(path, index, { type: e.target.value })}
                      className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                    >
                      <option value="text">Short Text</option>
                      <option value="textarea">Long Text</option>
                      <option value="dropdown">Dropdown (Select)</option>
                      <option value="phone">Phone Number</option>
                      <option value="checkbox">Checkbox</option>
                      <option value="rating">Star Rating (1-5)</option>
                    </select>
                  </Field>
                </div>

                {field.type === 'dropdown' && (
                  <Field label="Options (comma separated)">
                    <Input
                      type="text"
                      value={(field.options || []).join(', ')}
                      onChange={(e) =>
                        handleUpdateField(path, index, {
                          options: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Option 1, Option 2, Option 3"
                    />
                  </Field>
                )}

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) => handleUpdateField(path, index, { required: e.target.checked })}
                    className="size-3.5 rounded accent-primary"
                  />
                  <span>Required Field</span>
                </label>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => handleRemoveField(path, index)}
                aria-label="Remove question"
                className="text-outline hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}

          {fields.length === 0 && (
            <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
              <EmptyState
                icon={<LayoutTemplate />}
                title="No questions configured yet"
                description="Click Add Question or pick a preset template above to start."
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<Users strokeWidth={1.75} />}
        title="Customer Experience"
        description="Customize branding, public portal copy, intake forms, and post-visit surveys."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            loading={saveSettingsMutation.isPending}
          >
            <Save className="size-3.5" />
            Save Changes
          </Button>
        }
      />

      <SectionCardBody className="space-y-6">
        {plan.isFeatureEnabled('customBranding') && !brandingConfig.logoUrl && (
          <FeatureNudge
            featureKey="customBranding_logo"
            message="Your plan includes Custom Branding — add your logo and brand colors to personalize your customer portal."
            ctaLabel="Set Up Branding"
            ctaHref="#branding-settings"
          />
        )}

        <Tabs
          variant="underline"
          aria-label="Experience sections"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'portal', label: 'Portal Branding', icon: <PhoneCall className="size-4" /> },
            { id: 'intake', label: 'Global Intake Form', icon: <FormInput className="size-4" /> },
            { id: 'feedback', label: 'Feedback Survey', icon: <MessagesSquare className="size-4" /> },
          ]}
        />

        {activeTab === 'portal' && (
          <div className="space-y-6">
            {/* Branding Section */}
            <div id="branding-settings" className="space-y-4">
              <h3 className="text-sm font-semibold text-on-surface">Custom Branding</h3>

              <div
                onClick={() => {
                  if (!isCustomBrandingAllowed) setShowUpgradeModal(true);
                }}
                className={cn(
                  'flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4 transition-colors',
                  !isCustomBrandingAllowed && 'cursor-pointer hover:border-warning/50',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-on-surface">
                      Enable Custom Branding
                    </span>
                    {!isCustomBrandingAllowed && (
                      <Badge tone="warning" size="sm">
                        Premium Required
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {!isCustomBrandingAllowed
                      ? 'Upgrade to Premium to customize your logo and accent colors on public pages.'
                      : 'Display your logo and accent colors across booking, check-in, and pass screens.'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {!isCustomBrandingAllowed && (
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowUpgradeModal(true);
                      }}
                    >
                      Upgrade Plan
                    </Button>
                  )}
                  <Switch
                    aria-label="Enable Custom Branding"
                    checked={isCustomBrandingAllowed && Boolean(brandingConfig.enabled)}
                    disabled={!isCustomBrandingAllowed}
                    onCheckedChange={(checked) => {
                      if (!isCustomBrandingAllowed) {
                        setShowUpgradeModal(true);
                        return;
                      }
                      setBrandingConfig({ ...brandingConfig, enabled: checked });
                    }}
                  />
                </div>
              </div>

              <div
                className={cn(
                  'grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2',
                  (!isCustomBrandingAllowed || !brandingConfig.enabled) &&
                    'pointer-events-none opacity-50',
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-on-surface">Logo URL</label>
                    <label
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline',
                        (!brandingConfig.enabled || uploadLogoMutation.isPending) &&
                          'pointer-events-none opacity-50',
                      )}
                    >
                      {uploadLogoMutation.isPending ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Upload className="size-3" />
                      )}
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={!brandingConfig.enabled || uploadLogoMutation.isPending}
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            uploadLogoMutation.mutate(e.target.files[0]);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <Input
                    type="url"
                    value={brandingConfig.logoUrl}
                    onChange={(e) => {
                      let url = e.target.value;
                      const driveMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)\//);
                      if (driveMatch && driveMatch[1]) {
                        url = `https://drive.google.com/uc?export=view&id=${driveMatch[1]}`;
                        toast.success('Google Drive link converted to direct image URL');
                      }
                      setBrandingConfig({ ...brandingConfig, logoUrl: url });
                    }}
                    disabled={!brandingConfig.enabled}
                    placeholder="https://example.com/logo.png"
                  />
                </div>

                <Field label="Brand Color">
                  <div className="flex h-9 items-center gap-3 rounded-lg border border-input bg-surface-container-lowest px-2.5">
                    <input
                      type="color"
                      value={brandingConfig.primaryColor}
                      onChange={(e) =>
                        setBrandingConfig({ ...brandingConfig, primaryColor: e.target.value })
                      }
                      disabled={!brandingConfig.enabled}
                      className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-on-surface-variant">
                      {brandingConfig.primaryColor}
                    </span>
                  </div>
                </Field>
              </div>
            </div>

            {/* Portal Copy */}
            <div className="space-y-4 border-t border-border pt-5">
              <h3 className="text-sm font-semibold text-on-surface">Portal Details</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Welcome Title">
                  <Input
                    type="text"
                    value={config.portal.welcomeTitle}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        portal: { ...config.portal, welcomeTitle: e.target.value },
                      })
                    }
                    placeholder={`e.g. Welcome to ${tenant?.name || 'Acme Clinic'}`}
                  />
                </Field>

                <Field label="Support Contact">
                  <Input
                    type="text"
                    value={config.portal.supportContact}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        portal: { ...config.portal, supportContact: e.target.value },
                      })
                    }
                    placeholder={`e.g. ${tenant?.users?.[0]?.email || 'support@acme.com'}`}
                  />
                </Field>

                <div className="md:col-span-2">
                  <Field label="Welcome Message">
                    <Textarea
                      rows={3}
                      value={config.portal.welcomeMessage}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          portal: { ...config.portal, welcomeMessage: e.target.value },
                        })
                      }
                      placeholder="e.g. Please enter your details to join the queue..."
                    />
                  </Field>
                </div>
              </div>
            </div>

            {/* Waiting Room Privacy */}
            <div className="space-y-3 border-t border-border pt-5">
              <div className="space-y-0.5">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <ShieldCheck className="size-4 text-primary" />
                  Waiting Room & TV Privacy Mode
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Control how customer identities appear on lobby TV displays and TTS announcements.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    id: 'FULL_NAME',
                    title: 'Full Name',
                    desc: 'Displays full name and ticket number. Ideal for retail and salons.',
                    badge: 'Standard',
                    tone: 'neutral' as const,
                  },
                  {
                    id: 'MASKED_NAME',
                    title: 'Masked Name',
                    desc: 'Partial masked initials (e.g. J*** D***) for added discretion.',
                    badge: 'Privacy+',
                    tone: 'info' as const,
                  },
                  {
                    id: 'TICKET_ONLY',
                    title: 'Ticket Only (HIPAA)',
                    desc: 'Ticket numbers only — zero patient names displayed or announced.',
                    badge: 'Healthcare Compliant',
                    tone: 'success' as const,
                  },
                ].map((opt) => {
                  const selected = (config.tvPrivacyMode || 'FULL_NAME') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setConfig({ ...config, tvPrivacyMode: opt.id })}
                      className={cn(
                        'flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer',
                        selected
                          ? 'border-primary bg-info-soft/40'
                          : 'border-border bg-card hover:bg-surface-container-low',
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-on-surface">{opt.title}</span>
                          <Badge tone={opt.tone} size="sm">
                            {opt.badge}
                          </Badge>
                        </div>
                        <p className="text-xs leading-relaxed text-on-surface-variant">{opt.desc}</p>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant">
                        <span
                          className={cn(
                            'size-2.5 rounded-full border',
                            selected ? 'border-primary bg-primary' : 'border-outline',
                          )}
                        />
                        <span>{selected ? 'Active' : 'Select'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'intake' &&
          renderFormBuilder(
            'globalIntakeForm',
            'Global Intake Questions',
            'Asked to all customers during check-in across services.',
          )}

        {activeTab === 'feedback' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4">
              <div>
                <p className="text-xs font-semibold text-on-surface">
                  Enable Automated Feedback Collection
                </p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Send a post-visit survey link automatically once a ticket completes.
                </p>
              </div>
              <Switch
                aria-label="Enable Automated Feedback Collection"
                checked={config.feedback.enabled}
                onCheckedChange={(checked) =>
                  setConfig({ ...config, feedback: { ...config.feedback, enabled: checked } })
                }
              />
            </div>

            {config.feedback.enabled &&
              renderFormBuilder(
                'feedback.questions',
                'Feedback Survey Questions',
                'Customize post-visit questions sent to completed customers.',
              )}
          </div>
        )}
      </SectionCardBody>

      <SectionCardFooter hint="Public customer portal reflects saved changes immediately.">
        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          loading={saveSettingsMutation.isPending}
        >
          <Save className="size-3.5" />
          Save Changes
        </Button>
      </SectionCardFooter>

      <PlanSelectModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        onSelectPlan={() => {
          setShowUpgradeModal(false);
          router.push('/dashboard/settings/billing');
        }}
      />
    </SectionCard>
  );
}
