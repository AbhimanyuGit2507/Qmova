import { useState } from 'react';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save, Users } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { questionProblem } from '@/lib/question-sets';
import { usePlan } from '../../hooks/usePlan';
import { PlanSelectModal } from '../billing/PlanSelectModal';
import { FeatureGuard } from '../guards/FeatureGuard';
import {
  Button,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  Tabs,
} from '@/components/ui';
import { AfterVisitTab } from './experience-tabs/AfterVisitTab';
import { BookingTab } from './experience-tabs/BookingTab';
import { LookTab } from './experience-tabs/LookTab';
import { formFromTenant, type ExperienceForm } from './experience-tabs/form';

type Tab = 'portal' | 'intake' | 'feedback';
const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'portal', label: 'Look and words' },
  { id: 'intake', label: 'Booking and check-in' },
  { id: 'feedback', label: 'After the visit' },
];

export default function CustomerExperienceSettings() {
  const plan = usePlan();
  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  if (!tenant || plan.isLoading) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }
  return <ExperienceForTenant key={tenant.id} tenant={tenant} plan={plan} />;
}

function ExperienceForTenant({ tenant, plan }: { tenant: AnyFixMe; plan: ReturnType<typeof usePlan> }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const tab = TABS.find((t) => t.id === router.query.subtab)?.id ?? 'portal';
  const [showPlans, setShowPlans] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const branding = Boolean(tenant.planFeatures?.customBranding);
  const allowed = {
    branding,
    whiteLabel: Boolean(tenant.planFeatures?.whiteLabeling),
    emails: plan.isFeatureEnabled('whiteLabeling') || tenant.customPortalDomainStatus === 'VERIFIED',
    domain: Boolean(tenant.planFeatures?.customDomain) || plan.isFeatureEnabled('customDomain'),
  };

  const [form, setWholeForm] = useState<ExperienceForm>(() => formFromTenant(tenant, branding));
  const setForm = (patch: Partial<ExperienceForm>) => setWholeForm((prev) => ({ ...prev, ...patch }));
  const setExperience = (patch: Partial<ExperienceForm['experience']>) =>
    setWholeForm((prev) => ({ ...prev, experience: { ...prev.experience, ...patch } }));

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          customerExperience: form.experience,
          // Without the plan the server hides the saved branding; do not wipe it.
          ...(allowed.branding ? { branding: { ...tenant.branding, ...form.branding } } : {}),
          strictPrivacyMode: form.experience.tvPrivacyMode === 'TICKET_ONLY',
          enableSmartReviews: form.askForRating,
          reviewWaitThresholdMins: form.longWaitMins,
          googleReviewUrl: form.googleReviewUrl.trim(),
        }),
      }),
    onSuccess: () => {
      setShowProblems(false);
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Saved. Customers see it right away.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  const openTab = (subtab: Tab) =>
    router.replace({ pathname: router.pathname, query: { ...router.query, subtab } }, undefined, { shallow: true });

  const submit = () => {
    const unfinished = (['intake', 'feedback'] as const).find((id) =>
      (id === 'intake' ? form.experience.globalIntakeForm : form.experience.feedback.questions).some(questionProblem),
    );
    if (unfinished) {
      setShowProblems(true);
      if (tab !== unfinished) openTab(unfinished);
      toast.error('One of your questions is not finished.');
      return;
    }
    if (!(form.longWaitMins >= 1 && form.longWaitMins <= 240)) {
      if (tab !== 'feedback') openTab('feedback');
      toast.error('Choose a waiting time between 1 and 240 minutes.');
      return;
    }
    save.mutate();
  };

  const saveButton = (
    <Button type="button" size="sm" onClick={submit} loading={save.isPending}>
      <Save className="size-3.5" />
      Save changes
    </Button>
  );

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<Users strokeWidth={1.75} />}
        title="Customer experience"
        description="What customers see and what you ask them, before and after a visit."
        actions={saveButton}
      />
      <SectionCardBody className="space-y-6">
        <Tabs
          variant="underline"
          aria-label="Customer experience sections"
          value={tab}
          onChange={openTab}
          items={TABS}
        />
        {tab === 'portal' && (
          <LookTab
            form={form}
            setForm={setForm}
            setExperience={setExperience}
            tenant={tenant}
            allowed={allowed}
            onUpgrade={() => setShowPlans(true)}
          />
        )}
        {tab === 'intake' && (
          <BookingTab
            form={form}
            setForm={setForm}
            setExperience={setExperience}
            tenant={tenant}
            showProblems={showProblems}
          />
        )}
        {tab === 'feedback' && (
          <FeatureGuard
            featureKey="reviewAuditing"
            featureName="Ratings and Google reviews"
            description="Ask every customer how the visit went, link to your Google page, and hear about a low score or a long wait."
          >
            <AfterVisitTab form={form} setForm={setForm} setExperience={setExperience} showProblems={showProblems} />
          </FeatureGuard>
        )}
      </SectionCardBody>
      <SectionCardFooter>{saveButton}</SectionCardFooter>

      <PlanSelectModal
        isOpen={showPlans}
        onClose={() => setShowPlans(false)}
        onSelectPlan={() => {
          setShowPlans(false);
          router.push('/dashboard/settings/billing');
        }}
      />
    </SectionCard>
  );
}
