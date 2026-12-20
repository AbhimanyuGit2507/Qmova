import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tvPrivacyModeFor } from '@/lib/tv-privacy';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import {
  Save,
  Plus,
  ChevronUp,
  ChevronDown,
  Trash2,
  MessagesSquare,
  FormInput,
  PhoneCall,
  LayoutTemplate,
  Loader2,
  Upload,
  ShieldCheck,
  Users,
  Smartphone,
  Navigation,
  KeyRound,
  Check,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  Palette,
} from 'lucide-react';
import {
  PORTAL_TEMPLATES,
  normalizeCustomerExperience,
  resolvePortalTemplate,
  type PortalCornerStyle,
  type PortalMotionStyle,
  type PortalThemeMode,
} from '@yq/shared';
import { buildBrandTheme } from '@/lib/brand-theme';
import { FeatureNudge } from '../FeatureNudge';
import { usePlan } from '../../hooks/usePlan';
import { PlanSelectModal } from '../billing/PlanSelectModal';
import { CustomDomainPanel } from './CustomDomainPanel';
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
  id?: string;
  type?: string;
  label: string;
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

type ExperienceFormState = Omit<
  ReturnType<typeof normalizeCustomerExperience>,
  'portal' | 'pwa' | 'geolocation' | 'otp' | 'feedback' | 'globalIntakeForm'
> & {
  tvPrivacyMode?: string;
  portal: NonNullable<ReturnType<typeof normalizeCustomerExperience>['portal']>;
  pwa: NonNullable<ReturnType<typeof normalizeCustomerExperience>['pwa']>;
  geolocation: NonNullable<ReturnType<typeof normalizeCustomerExperience>['geolocation']>;
  otp: NonNullable<ReturnType<typeof normalizeCustomerExperience>['otp']>;
  feedback: { enabled: boolean; questions: FormField[] };
  globalIntakeForm: FormField[];
};

const toExperienceFormState = (raw: unknown): ExperienceFormState => {
  const n = normalizeCustomerExperience(raw);
  return {
    ...n,
    portal: n.portal ?? {},
    pwa: n.pwa ?? { enabled: true },
    geolocation: n.geolocation ?? { enabled: true, autoSelectNearest: false, enforceCheckinRadius: false },
    otp: n.otp ?? { requiredOnBooking: true, requiredOnCheckin: true, channels: ['whatsapp', 'email'] },
    feedback: { enabled: n.feedback?.enabled !== false, questions: (n.feedback?.questions ?? []) as FormField[] },
    globalIntakeForm: (n.globalIntakeForm ?? []) as FormField[],
  };
};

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
  const isCustomDomainAllowed = Boolean(
    tenant?.planFeatures?.customDomain === true ||
      plan.isFeatureEnabled('customDomain'),
  );
  const isWhiteLabelAllowed = Boolean(
    isCustomBrandingAllowed ||
      tenant?.planFeatures?.whiteLabeling === true ||
      plan.isFeatureEnabled('whiteLabeling') ||
      tenant?.customPortalDomainStatus === 'VERIFIED',
  );

  const [config, setConfig] = useState<ExperienceFormState>(() =>
    toExperienceFormState({}),
  );

  const [brandingConfig, setBrandingConfig] = useState<{
    enabled: boolean;
    logoUrl: string;
    primaryColor: string;
    secondaryColor?: string;
  }>({
    enabled: false,
    logoUrl: '',
    primaryColor: '#1571FF',
    secondaryColor: '',
  });

  useEffect(() => {
    if (tenant) {
      const normalized = toExperienceFormState(tenant.customerExperience);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load the saved settings into the form
      setConfig({
        ...normalized,
        tvPrivacyMode: tvPrivacyModeFor(tenant),
      });
      const canBrand = Boolean(
        tenant.planFeatures?.customBranding !== false &&
          (plan.isTrialActive || plan.isFeatureEnabled('customBranding')),
      );
      setBrandingConfig({
        enabled: canBrand && Boolean(tenant.branding?.enabled),
        logoUrl: tenant.branding?.logoUrl || '',
        primaryColor: tenant.branding?.primaryColor || '#1571FF',
        secondaryColor: tenant.branding?.secondaryColor || '',
      });
    }
  }, [tenant, plan]);

  const saveSettingsMutation = useMutation({
    mutationFn: (data: {
      newConfig: Record<string, unknown>;
      branding: { enabled: boolean; logoUrl: string; primaryColor: string; secondaryColor?: string };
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
        setBrandingConfig((prev) => ({ ...prev, logoUrl: data.logoUrl }));
        toast.success('Logo uploaded successfully');
      }
    },
    onError: () => toast.error('Failed to upload logo'),
  });

  const handleSave = () => {
    const tvMode = config.tvPrivacyMode || tvPrivacyModeFor(tenant);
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
    setConfig((prev) => {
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
    setConfig((prev) => {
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

  const handleMoveField = (
    path: 'globalIntakeForm' | 'feedback.questions',
    index: number,
    direction: -1 | 1,
  ) => {
    setConfig((prev) => {
      const target = index + direction;
      if (path === 'globalIntakeForm') {
        const arr = [...prev.globalIntakeForm];
        if (target < 0 || target >= arr.length) return prev;
        [arr[index], arr[target]] = [arr[target], arr[index]];
        return { ...prev, globalIntakeForm: arr };
      }
      const arr = [...prev.feedback.questions];
      if (target < 0 || target >= arr.length) return prev;
      [arr[index], arr[target]] = [arr[target], arr[index]];
      return { ...prev, feedback: { ...prev.feedback, questions: arr } };
    });
  };

  const handleRemoveField = (
    path: 'globalIntakeForm' | 'feedback.questions',
    index: number,
  ) => {
    setConfig((prev) => {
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
                    setConfig((prev) => ({ ...prev, globalIntakeForm: t.fields }));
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
              <div className="flex flex-col gap-0.5 pt-1">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => handleMoveField(path, index, -1)}
                  aria-label="Move field up"
                  className="rounded p-0.5 text-outline hover:bg-surface-container hover:text-on-surface disabled:opacity-30 cursor-pointer"
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={index === fields.length - 1}
                  onClick={() => handleMoveField(path, index, 1)}
                  aria-label="Move field down"
                  className="rounded p-0.5 text-outline hover:bg-surface-container hover:text-on-surface disabled:opacity-30 cursor-pointer"
                >
                  <ChevronDown className="size-3.5" />
                </button>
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
                      <option value="number">Number</option>
                      <option value="date">Date</option>
                      <option value="dropdown">Dropdown (Select)</option>
                      <option value="phone">Phone Number</option>
                      <option value="checkbox">Checkbox</option>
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
            featureKey="customBranding"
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
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brandingConfig.primaryColor || '#1571FF'}
                      onChange={(e) =>
                        setBrandingConfig({ ...brandingConfig, primaryColor: e.target.value })
                      }
                      disabled={!brandingConfig.enabled}
                      className="size-9 shrink-0 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-1"
                    />
                    <Input
                      type="text"
                      value={brandingConfig.primaryColor || '#1571FF'}
                      onChange={(e) =>
                        setBrandingConfig({ ...brandingConfig, primaryColor: e.target.value })
                      }
                      disabled={!brandingConfig.enabled}
                      placeholder="#1571FF"
                      className="font-mono text-xs"
                    />
                    {(() => {
                      const previewTheme = buildBrandTheme(brandingConfig.primaryColor || '#1571FF', false);
                      return (
                        <span
                          className="shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: previewTheme.brandSolid,
                            color: previewTheme.brandFg,
                          }}
                        >
                          CTA Preview
                        </span>
                      );
                    })()}
                  </div>
                </Field>

                <Field label="Secondary Accent Color (Optional)" hint="Subtle companion tint used on secondary accents and highlights.">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brandingConfig.secondaryColor || '#0F172A'}
                      onChange={(e) =>
                        setBrandingConfig({ ...brandingConfig, secondaryColor: e.target.value })
                      }
                      disabled={!brandingConfig.enabled}
                      className="size-9 shrink-0 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-1"
                    />
                    <Input
                      type="text"
                      value={brandingConfig.secondaryColor || ''}
                      onChange={(e) =>
                        setBrandingConfig({ ...brandingConfig, secondaryColor: e.target.value })
                      }
                      disabled={!brandingConfig.enabled}
                      placeholder="Optional #hex"
                      className="font-mono text-xs"
                    />
                  </div>
                </Field>
              </div>

              {/* White-label toggle (under Custom Branding) */}
              <div
                onClick={() => {
                  if (!isWhiteLabelAllowed) setShowUpgradeModal(true);
                }}
                className={cn(
                  'flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4 transition-colors',
                  !isWhiteLabelAllowed && 'cursor-pointer hover:border-warning/50',
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-on-surface">
                      Remove &ldquo;Powered by Qmova&rdquo; Badge (White-Label)
                    </span>
                    {!isWhiteLabelAllowed && (
                      <Badge tone="warning" size="sm">
                        Custom Branding Plan
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Hide Qmova attribution on booking pages, live ticket trackers, and installed PWA manifests.
                  </p>
                </div>
                <Switch
                  aria-label="Remove Powered by Qmova badge"
                  checked={
                    isWhiteLabelAllowed &&
                    Boolean(config.portal?.whiteLabelEnabled ?? true)
                  }
                  disabled={!isWhiteLabelAllowed}
                  onCheckedChange={(checked) => {
                    if (!isWhiteLabelAllowed) {
                      setShowUpgradeModal(true);
                      return;
                    }
                    setConfig({
                      ...config,
                      portal: { ...(config.portal || {}), whiteLabelEnabled: checked },
                    });
                  }}
                />
              </div>

              {/* Visual Portal Template Gallery */}
              {(() => {
                const selectedTemplate = resolvePortalTemplate(config.portal?.templateId);
                const previewTheme = buildBrandTheme(
                  brandingConfig.enabled ? brandingConfig.primaryColor || selectedTemplate.defaultColor : '#1571FF',
                  config.themeMode === 'dark',
                );
                const activeCorners: PortalCornerStyle = config.portal?.cornerStyle || selectedTemplate.corners;
                const activeMotion: PortalMotionStyle = config.portal?.motionStyle || selectedTemplate.motion;
                const activeThemeMode: PortalThemeMode = config.themeMode || 'system';
                const radiusClass =
                  activeCorners === 'sharp'
                    ? 'rounded-sm'
                    : activeCorners === 'pill'
                      ? 'rounded-3xl'
                      : 'rounded-xl';
                const btnRadiusClass =
                  activeCorners === 'sharp'
                    ? 'rounded-sm'
                    : activeCorners === 'pill'
                      ? 'rounded-full'
                      : 'rounded-lg';

                return (
                  <div
                    className={cn(
                      'space-y-4 rounded-xl border border-border bg-surface-container-low/40 p-4',
                      (!isCustomBrandingAllowed || !brandingConfig.enabled) &&
                        'pointer-events-none opacity-55',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                          <Palette className="size-3.5 text-primary" />
                          Portal UI Template &amp; Vibe
                        </h4>
                        <p className="mt-0.5 text-[11px] text-on-surface-variant">
                          Pick a curated aesthetic preset — typography, canvas tint, corners, and motion update instantly across booking &amp; tracking screens.
                        </p>
                      </div>
                      <Badge tone="info" size="sm">
                        <Sparkles className="size-3 mr-1" />
                        {selectedTemplate.name}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                      {PORTAL_TEMPLATES.map((tpl) => {
                        const isSelected = selectedTemplate.id === tpl.id;
                        const tplFontClass =
                          tpl.headingFont === 'serif'
                            ? 'font-[var(--font-instrument-serif)]'
                            : tpl.headingFont === 'newsreader'
                              ? 'font-[var(--font-newsreader)]'
                              : tpl.headingFont === 'display'
                                ? 'font-[var(--font-geist)]'
                                : '';
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setConfig({
                                ...config,
                                portal: {
                                  ...(config.portal || {}),
                                  templateId: tpl.id,
                                  cornerStyle: tpl.corners,
                                  motionStyle: tpl.motion,
                                },
                              });
                              if (!brandingConfig.primaryColor || brandingConfig.primaryColor === '#1571FF') {
                                setBrandingConfig({
                                  ...brandingConfig,
                                  primaryColor: tpl.defaultColor,
                                });
                              }
                            }}
                            className={cn(
                              'group relative flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer',
                              isSelected
                                ? 'border-primary bg-card ring-2 ring-primary/20 shadow-xs'
                                : 'border-border bg-card/70 hover:border-primary/40 hover:bg-card',
                            )}
                          >
                            <div
                              className="relative flex h-14 w-full flex-col justify-between overflow-hidden rounded-lg border border-black/5 p-2"
                              style={{ backgroundColor: tpl.previewBg }}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className="size-3.5 rounded-full"
                                  style={{ backgroundColor: tpl.defaultColor }}
                                />
                                {isSelected && (
                                  <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                    <Check className="size-2.5" strokeWidth={3} />
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={cn('text-xs font-bold text-slate-900 leading-none truncate', tplFontClass)}
                                >
                                  Aa
                                </span>
                                <span
                                  className={cn(
                                    'h-3 w-10',
                                    tpl.corners === 'sharp'
                                      ? 'rounded-[2px]'
                                      : tpl.corners === 'pill'
                                        ? 'rounded-full'
                                        : 'rounded',
                                  )}
                                  style={{ backgroundColor: tpl.defaultColor }}
                                />
                              </div>
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-on-surface">
                                {tpl.name}
                              </p>
                              <p className="line-clamp-1 text-[10px] text-on-surface-variant">
                                {tpl.tagline}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Fine-tune controls: Theme, Corners, Motion */}
                    <div className="grid grid-cols-1 gap-3 border-t border-border/70 pt-3 md:grid-cols-3">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-on-surface">Default Theme</span>
                        <div className="flex gap-1.5">
                          {(
                            [
                              { id: 'light', label: 'Light', icon: Sun },
                              { id: 'dark', label: 'Dark', icon: Moon },
                              { id: 'system', label: 'Auto', icon: Monitor },
                            ] as const
                          ).map(({ id, label, icon: Icon }) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setConfig({ ...config, themeMode: id })}
                              className={cn(
                                'inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer',
                                activeThemeMode === id
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
                              )}
                            >
                              <Icon className="size-3" />
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-on-surface">Corner Style</span>
                        <div className="flex gap-1.5">
                          {(['sharp', 'rounded', 'pill'] as const).map((style) => (
                            <button
                              key={style}
                              type="button"
                              onClick={() =>
                                setConfig({
                                  ...config,
                                  portal: { ...(config.portal || {}), cornerStyle: style },
                                })
                              }
                              className={cn(
                                'flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium capitalize transition-colors cursor-pointer',
                                activeCorners === style
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
                              )}
                            >
                              {style}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-on-surface">Animation Vibe</span>
                        <div className="flex gap-1">
                          {(['smooth', 'crisp', 'gentle', 'none'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                setConfig({
                                  ...config,
                                  portal: { ...(config.portal || {}), motionStyle: m },
                                })
                              }
                              className={cn(
                                'flex-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-medium capitalize transition-colors cursor-pointer',
                                activeMotion === m
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
                              )}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Live Miniature Customer Card Preview */}
                    <div
                      className="rounded-xl border border-border p-4 transition-colors"
                      style={{
                        backgroundColor:
                          config.themeMode === 'dark' ? '#0D1014' : selectedTemplate.previewBg,
                      }}
                    >
                      <div
                        className={cn(
                          'mx-auto max-w-sm border p-4 shadow-sm',
                          radiusClass,
                          config.themeMode === 'dark'
                            ? 'border-zinc-800 bg-zinc-950 text-white'
                            : 'border-slate-200 bg-white text-slate-900',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={cn(
                                'flex size-7 shrink-0 items-center justify-center text-xs font-bold',
                                btnRadiusClass,
                              )}
                              style={{ backgroundColor: previewTheme.brandSolid, color: previewTheme.brandFg }}
                            >
                              {(tenant?.name || 'Q').charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p
                                className={cn(
                                  'truncate text-xs font-bold',
                                  selectedTemplate.headingFont === 'serif' && 'font-[var(--font-instrument-serif)] text-sm font-normal',
                                  selectedTemplate.headingFont === 'newsreader' && 'font-[var(--font-newsreader)]',
                                )}
                              >
                                {config.portal?.welcomeTitle || `Welcome to ${tenant?.name || 'Your Business'}`}
                              </p>
                              <p className="text-[10px] opacity-65">Live Queue Preview · {selectedTemplate.name}</p>
                            </div>
                          </div>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{ backgroundColor: previewTheme.brandSoft, color: previewTheme.brandInk }}
                          >
                            A-042
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-[11px] opacity-75">Est. wait · ~6 min</span>
                          <span
                            className={cn('px-3 py-1 text-[11px] font-semibold', btnRadiusClass)}
                            style={{ backgroundColor: previewTheme.brandSolid, color: previewTheme.brandFg }}
                          >
                            Enable Alerts
                          </span>
                        </div>
                        {!(isWhiteLabelAllowed && (config.portal?.whiteLabelEnabled ?? true)) && (
                          <p className="mt-3 text-center text-[9px] opacity-50">
                            Powered by Qmova
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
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
                    placeholder={`e.g. Welcome to ${tenant?.name || 'Acme Studio'}`}
                  />
                </Field>

                <Field
                  label="Support Contact"
                  hint={
                    <>
                      Displayed support email and phone are managed in{' '}
                      <Link href="/dashboard/settings/workspace?tab=identity" className="font-medium text-primary underline">
                        Identity &amp; Workspace
                      </Link>
                      .
                    </>
                  }
                >
                  <Input
                    type="text"
                    value={config.portal.supportContact}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        portal: { ...config.portal, supportContact: e.target.value },
                      })
                    }
                    placeholder="e.g. support@yourbusiness.com"
                  />
                </Field>

                <div className="md:col-span-2">
                  <Field
                    label="Custom Browser Favicon URL (Optional)"
                    hint="Tab icon displayed on white-labeled portals and custom domains (defaults to your Logo URL)."
                  >
                    <Input
                      type="url"
                      value={config.portal?.faviconUrl || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          portal: { ...(config.portal || {}), faviconUrl: e.target.value },
                        })
                      }
                      disabled={!isCustomBrandingAllowed || !brandingConfig.enabled}
                      placeholder="https://example.com/favicon.png"
                    />
                  </Field>
                </div>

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

            {tenant?.id && (
              <CustomDomainPanel
                tenantId={tenant.id}
                isEntitled={isCustomDomainAllowed}
                isWhiteLabelEntitled={isWhiteLabelAllowed}
                onRequestUpgrade={() => setShowUpgradeModal(true)}
              />
            )}

            {/* PWA & Live Alerts Settings */}
            <div className="space-y-4 border-t border-border pt-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                    <Smartphone className="size-4 text-primary" />
                    Customer PWA &amp; Live Alerts
                  </h3>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Let customers install your branded ticket tracker and opt into zero-cost lock-screen push alerts.
                  </p>
                </div>
                <Switch
                  aria-label="Enable Customer PWA & Live Alerts"
                  checked={config.pwa?.enabled !== false}
                  onCheckedChange={(checked) =>
                    setConfig({ ...config, pwa: { ...config.pwa, enabled: checked } })
                  }
                />
              </div>

              {config.pwa?.enabled !== false && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4 md:grid-cols-3">
                  <Field label="Installed App Title">
                    <Input
                      type="text"
                      value={config.pwa?.appName || ''}
                      onChange={(e) =>
                        setConfig({ ...config, pwa: { ...config.pwa, appName: e.target.value } })
                      }
                      placeholder={tenant?.name || 'Workspace Portal'}
                    />
                  </Field>
                  <Field label="Home Screen Short Name" hint="12 chars max under app icon.">
                    <Input
                      type="text"
                      maxLength={12}
                      value={config.pwa?.shortName || ''}
                      onChange={(e) =>
                        setConfig({ ...config, pwa: { ...config.pwa, shortName: e.target.value } })
                      }
                      placeholder={(tenant?.name || 'Portal').slice(0, 12)}
                    />
                  </Field>
                  <Field label="Alert Bar Prompt">
                    <Input
                      type="text"
                      value={config.pwa?.promptMessage || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          pwa: { ...config.pwa, promptMessage: e.target.value },
                        })
                      }
                      placeholder="Get instant lock-screen alerts when your turn approaches."
                    />
                  </Field>
                </div>
              )}
            </div>

            {/* Geolocation & Check-In Radius */}
            <div className="space-y-4 border-t border-border pt-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                    <Navigation className="size-4 text-primary" />
                    Geolocation &amp; Nearest Branch Finder
                  </h3>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Sort branches by distance using GPS coordinates and optionally verify customer proximity on self check-in.
                  </p>
                </div>
                <Switch
                  aria-label="Enable Geolocation Finder"
                  checked={config.geolocation?.enabled !== false}
                  onCheckedChange={(checked) =>
                    setConfig({
                      ...config,
                      geolocation: { ...config.geolocation, enabled: checked },
                    })
                  }
                />
              </div>

              {config.geolocation?.enabled !== false && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-on-surface">Auto-highlight closest open branch</span>
                    <Switch
                      checked={Boolean(config.geolocation?.autoSelectNearest)}
                      onCheckedChange={(checked) =>
                        setConfig({
                          ...config,
                          geolocation: { ...config.geolocation, autoSelectNearest: checked },
                        })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-on-surface">Enforce check-in GPS radius</span>
                    <Switch
                      checked={Boolean(config.geolocation?.enforceCheckinRadius)}
                      onCheckedChange={(checked) =>
                        setConfig({
                          ...config,
                          geolocation: { ...config.geolocation, enforceCheckinRadius: checked },
                        })
                      }
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Customer OTP Policy */}
            <div className="space-y-4 border-t border-border pt-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                    <KeyRound className="size-4 text-primary" />
                    Booking OTP Verification Policy
                  </h3>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Control whether customers verify their phone or email with a one-time passcode before confirming free bookings.
                  </p>
                </div>
                <Switch
                  aria-label="Require Booking OTP"
                  checked={config.otp?.requiredOnBooking !== false}
                  onCheckedChange={(checked) =>
                    setConfig({
                      ...config,
                      otp: { ...config.otp, requiredOnBooking: checked },
                    })
                  }
                />
              </div>
              {config.otp?.requiredOnBooking !== false && (
                <div className="flex flex-wrap gap-3 rounded-xl border border-border bg-surface-container-low/50 p-3 text-xs">
                  {(['whatsapp', 'email'] as const).map((ch) => {
                    const active = (config.otp?.channels || ['whatsapp', 'email']).includes(ch);
                    return (
                      <label key={ch} className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) => {
                            const prev: Array<'whatsapp' | 'email'> =
                              config.otp?.channels || ['whatsapp', 'email'];
                            const next = e.target.checked
                              ? Array.from(new Set([...prev, ch]))
                              : prev.filter((c) => c !== ch);
                            if (next.length === 0) return;
                            setConfig({ ...config, otp: { ...config.otp, channels: next } });
                          }}
                          className="size-3.5 accent-primary"
                        />
                        <span className="capitalize font-medium text-on-surface">{ch} OTP</span>
                      </label>
                    );
                  })}
                </div>
              )}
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
                  const selected = (config.tvPrivacyMode || tvPrivacyModeFor(tenant)) === opt.id;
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
