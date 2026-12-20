import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Confetti from 'react-confetti';
import { CheckCircle2, Clock, Loader2, ShieldCheck, Sparkles, Store, Users } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { useAuth } from '../../components/AuthContext';
import { Logo } from '../../components/Logo';
import { JoinWorkspaceModal } from '../../components/modals/JoinWorkspaceModal';
import { Button, Card, CardContent, Notice, WorkspaceLoader } from '@/components/ui';
import { useOfferingContext } from '@/components/offering/use-offering-context';
import { OnboardingStepper } from '@/components/onboarding/OnboardingStepper';
import { StepBusiness } from '@/components/onboarding/StepBusiness';
import { StepOffering } from '@/components/onboarding/StepOffering';
import { StepShare } from '@/components/onboarding/StepShare';
import { parseSignupPlan } from '@yq/shared';
import { clearSignupPlan, storedSignupPlan } from '@/lib/signup-plan';
import {
  STEP_LABELS,
  clearSaved,
  currencyForCountry,
  loadSaved,
  persistSaved,
  phaseToStep,
  slugifySubdomain,
  type BusinessForm,
  type OnboardingPhase,
  type OnboardingSaved,
} from '@/components/onboarding/onboarding-state';
import type { OfferingBasics } from '@/components/offering/offering-model';
import { extraServices } from '@/components/onboarding/extra-offerings';

/**
 * First-run onboarding: three steps (business, first offering, share).
 * The workspace is created at the end of step 2 on the 14-day trial; the plan
 * chooser is shown later from the dashboard. Progress is saved in localStorage.
 */
export default function Onboarding() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [saved, setSaved] = useState<OnboardingSaved>(() => loadSaved());
  const { phase: storedPhase, business, offering, extras, provisioned, aiDismissed } = saved;

  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<AnyFixMe>(null);
  const [isJoinTeamModalOpen, setIsJoinTeamModalOpen] = useState(false);
  const [joiningWorkspace, setJoiningWorkspace] = useState(false);
  const [joinError, setJoinError] = useState<string | undefined>();
  const [showConfetti, setShowConfetti] = useState(false);
  const [finishError, setFinishError] = useState<string | undefined>();
  const [finishing, setFinishing] = useState(false);

  // An invited member never sees the workspace steps.
  const phase: OnboardingPhase = !inviteCode
    ? storedPhase
    : storedPhase === 'offering' || storedPhase === 'share'
      ? 'invite-confirm'
      : storedPhase === 'welcome'
        ? 'business'
        : storedPhase;

  const setPhase = useCallback((p: OnboardingPhase) => setSaved((s) => ({ ...s, phase: p })), []);
  const setBusiness = useCallback(
    (p: Partial<BusinessForm>) => setSaved((s) => ({ ...s, business: { ...s.business, ...p } })),
    [],
  );
  const setOffering = useCallback(
    (p: Partial<OfferingBasics>) => setSaved((s) => ({ ...s, offering: { ...s.offering, ...p } })),
    [],
  );

  // ── Persistence ──────────────────────────────────────────────────────────
  useEffect(() => {
    persistSaved(saved);
  }, [saved]);

  // Move focus to the new step so keyboard and screen reader users land on it.
  const stepRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    stepRef.current?.focus();
  }, [phase]);

  // ── Invite code ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const code = (router.query.inviteCode || router.query.code || localStorage.getItem('qmova_invite_code')) as string;
    if (typeof code === 'string' && code.trim()) {
      const trimmed = code.trim().toUpperCase();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInviteCode(trimmed);
      fetchApi(`/auth/invite-preview/${trimmed}`)
        .catch(() => fetchApi(`/workspace/invite-preview/${trimmed}`))
        .then((res: AnyFixMe) => {
          if (res?.valid) {
            setInviteInfo(res);
            setBusiness({ companyName: res.workspaceName });
          }
        })
        .catch(() => {});
    }
    if (router.query.googleAuth === 'success') {
      toast.success('Google account connected successfully!');
      const url = new URL(window.location.href);
      url.searchParams.delete('googleAuth');
      window.history.replaceState({}, '', url.toString());
    }
  }, [router.query, setBusiness]);

  // ── Prefill from the account, and detect the country ─────────────────────
  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved((s) => {
      const b = { ...s.business };
      if (user.fullName && !b.fullName) b.fullName = user.fullName;
      if (user.tenant?.name && !b.companyName) b.companyName = user.tenant.name;
      if (user.phone && !b.phone) b.phone = user.phone;
      return { ...s, business: b };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    let cancelled = false;
    import('../../lib/country-codes')
      .then(({ detectCountryCode }) =>
        detectCountryCode().then((country: AnyFixMe) => {
          if (cancelled || !country) return;
          setSaved((s) =>
            s.business.phone || s.provisioned || s.phase !== 'welcome'
              ? s
              : { ...s, business: { ...s.business, countryIso: country.country, countryCode: country.code } },
          );
        }),
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Redirect if already onboarded ────────────────────────────────────────
  const alreadyDone = Boolean(user?.personalSettings?.onboardingCompleted || user?.isDemo);
  useEffect(() => {
    if (alreadyDone && phase !== 'invite-confirm' && !showConfetti) router.replace('/dashboard');
  }, [alreadyDone, phase, showConfetti, router]);

  // ── Resume from the server if the workspace already has an offering ──────
  const resumeCheck = useQuery<AnyFixMe[] | null>({
    queryKey: ['onboarding-existing-services'],
    queryFn: () => fetchApi('/service'),
    enabled: Boolean(user) && !alreadyDone && !inviteCode && !provisioned,
    staleTime: Infinity,
    retry: false,
  });
  useEffect(() => {
    const first = Array.isArray(resumeCheck.data) ? resumeCheck.data.find((s) => s && !s.isArchived) : undefined;
    if (!first || provisioned) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved((s) => ({
      ...s,
      phase: 'share',
      provisioned: { serviceId: first.id, locationId: first.locationId },
      offering: {
        ...s.offering,
        name: first.name || s.offering.name,
        durationMins: String(first.expectedDuration ?? s.offering.durationMins),
        price: first.basePrice ? String(first.basePrice / 100) : s.offering.price,
        bookableOnline: Boolean(first.allowAppointments),
      },
    }));
  }, [resumeCheck.data, provisioned]);

  // ── Data ─────────────────────────────────────────────────────────────────
  const inBusinessFlow = !inviteCode && (phase === 'business' || phase === 'offering');
  const catalogQuery = useQuery<AnyFixMe[] | null>({
    queryKey: ['business-catalog'],
    queryFn: () => fetchApi('/onboarding/business-catalog'),
    enabled: inBusinessFlow,
  });
  const catalog = useMemo(() => (Array.isArray(catalogQuery.data) ? catalogQuery.data : []), [catalogQuery.data]);

  const derivedSubdomain = useMemo(() => slugifySubdomain(business.companyName), [business.companyName]);
  const [debouncedSubdomain, setDebouncedSubdomain] = useState(derivedSubdomain);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSubdomain(derivedSubdomain), 1000);
    return () => clearTimeout(t);
  }, [derivedSubdomain]);

  const subdomainQuery = useQuery({
    queryKey: ['check-subdomain', debouncedSubdomain],
    queryFn: async () => {
      if (!debouncedSubdomain) return null;
      try {
        const { available } = await fetchApi(
          `/tenant/subdomain-available?subdomain=${encodeURIComponent(debouncedSubdomain)}`,
        );
        return { taken: !available, error: false };
      } catch {
        return { taken: false, error: true };
      }
    },
    enabled: phase === 'business' && !inviteCode && debouncedSubdomain.length > 0,
    retry: false,
  });
  const subdomainStatus = {
    checking: subdomainQuery.isFetching || debouncedSubdomain !== derivedSubdomain,
    taken: Boolean(subdomainQuery.data?.taken),
    error: Boolean(subdomainQuery.data?.error),
  };

  const tenantQuery = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    enabled: phase === 'share',
  });

  const offeringCtx = useOfferingContext(phase === 'offering');
  const currency = currencyForCountry(business.countryIso) ?? offeringCtx.currency;

  const suggestions = useMemo(() => {
    const industry = catalog.find((i) => i.key === business.industryKey);
    const sub = industry?.subTypes?.find((s: AnyFixMe) => s.key === business.subTypeKey);
    return Array.isArray(sub?.services) ? sub.services : [];
  }, [catalog, business.industryKey, business.subTypeKey]);

  // ── Mutations ────────────────────────────────────────────────────────────
  const saveBusiness = useMutation({
    mutationFn: () => {
      const phoneTrimmed = business.phone.trim();
      const formattedPhone = phoneTrimmed.startsWith('+')
        ? phoneTrimmed
        : `${business.countryCode} ${phoneTrimmed.replace(/^0/, '')}`;
      const subdomain = derivedSubdomain || undefined;
      return fetchApi('/auth/personal-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: business.fullName.trim(),
          phone: phoneTrimmed ? formattedPhone : undefined,
          companyName: inviteCode ? inviteInfo?.workspaceName || 'Team Workspace' : business.companyName.trim(),
          timezone: business.timezone,
          // The address cannot change once the workspace exists.
          ...(subdomain && !inviteCode && !provisioned ? { subdomain } : {}),
        }),
      });
    },
    onSuccess: () => setPhase(inviteCode ? 'invite-confirm' : 'offering'),
  });

  const saveOffering = useMutation({
    mutationFn: async () => {
      const price = offering.price.trim() ? Math.round(Number(offering.price) * 100) : null;
      let serviceId = provisioned?.serviceId;
      let locationId = provisioned?.locationId;

      if (!serviceId) {
        const industry = catalog.find((i) => i.key === business.industryKey);
        const sub = industry?.subTypes?.find((s: AnyFixMe) => s.key === business.subTypeKey);
        const isCustomType = business.subTypeKey === 'other' || !sub;
        const businessType = isCustomType
          ? business.customSubType.trim() || business.industryKey || 'general_service'
          : business.subTypeKey;
        const blueprintKey =
          sub?.flowTemplateKey || (business.industryKey && business.industryKey !== 'other' ? business.industryKey : null);

        // Healthcare's template is a long clinical journey: leave it for the owner
        // to pick in Journeys, so a new clinic starts with the simple flow.
        const seedFlow = business.industryKey !== 'healthcare';

        // No planId: the backend starts the free trial automatically.
        const res = await fetchApi('/onboarding/provision-multi', {
          method: 'POST',
          body: JSON.stringify({
            locations: [
              {
                name: business.companyName.trim() || 'Main location',
                businessType,
                blueprintKey,
                timezone: business.timezone,
                operatingMode: 'QUEUE_ONLY',
                enableWaitlist: offering.walkIn,
                services: [
                  {
                    name: offering.name.trim(),
                    expectedDuration: Number(offering.durationMins),
                    allowAppointments: offering.bookableOnline,
                    seedFlow,
                  },
                  ...extraServices(extras).map((s) => ({
                    ...s,
                    allowAppointments: offering.bookableOnline,
                    seedFlow,
                  })),
                ],
              },
            ],
          }),
        });
        const created = res?.locations?.[0];
        serviceId = created?.serviceIds?.[0];
        locationId = created?.locationId;
        if (!serviceId) {
          throw new Error('Your workspace was created but the offering was not returned. Refresh the page to continue.');
        }
        // Remember it now, so a failed follow-up never creates a second workspace.
        setSaved((s) => ({ ...s, provisioned: { serviceId: serviceId as string, locationId } }));

        // Extras share the currency and walk-in switch; a failure here is not fatal.
        await Promise.all(
          (created?.serviceIds?.slice(1) ?? []).map(async (id: string) => {
            const current = await fetchApi(`/service/${id}`).catch(() => null);
            await fetchApi(`/service/${id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                priceCurrency: currency,
                communicationConfig: { ...(current?.communicationConfig || {}), walkInEnabled: offering.walkIn },
              }),
            }).catch(() => null);
          }),
        );
      }

      // Price, currency and the walk-in switch are not part of provisioning.
      const existing = await fetchApi(`/service/${serviceId}`).catch(() => null);
      await fetchApi(`/service/${serviceId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: offering.name.trim(),
          expectedDuration: Number(offering.durationMins),
          allowAppointments: offering.bookableOnline,
          basePrice: price,
          priceCurrency: currency,
          communicationConfig: { ...(existing?.communicationConfig || {}), walkInEnabled: offering.walkIn },
        }),
      });
      return { serviceId: serviceId as string, locationId };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      // Cached from before provisioning: it still holds the placeholder portal address.
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      setSaved((s) => ({ ...s, provisioned: result, phase: 'share' }));
    },
  });

  const finishOnboarding = async () => {
    setFinishError(undefined);
    setFinishing(true);
    try {
      const signupPlan = parseSignupPlan(router.query.plan) ?? storedSignupPlan();
      await fetchApi('/auth/personal-settings', {
        method: 'PATCH',
        body: JSON.stringify(signupPlan ? { onboardingCompleted: true, signupPlan } : { onboardingCompleted: true }),
      });
      // The new trial starts server-side: forget the cached "no plan" answer.
      queryClient.removeQueries({ queryKey: ['billing-subscription'] });
      clearSignupPlan();
      clearSaved();
      setShowConfetti(true);
      setTimeout(() => router.push('/dashboard'), 1800);
    } catch (err: AnyFixMe) {
      setFinishError(err?.message || 'Please try again.');
      setFinishing(false);
    }
  };

  const confirmJoinWorkspace = async () => {
    if (!inviteCode) return;
    setJoiningWorkspace(true);
    setJoinError(undefined);
    try {
      await fetchApi('/auth/join-with-invite', { method: 'POST', body: JSON.stringify({ inviteCode }) });
      await fetchApi('/auth/personal-settings', { method: 'PATCH', body: JSON.stringify({ onboardingCompleted: true }) });
      // The new trial starts server-side: forget the cached "no plan" answer.
      queryClient.removeQueries({ queryKey: ['billing-subscription'] });
      localStorage.removeItem('qmova_invite_code');
      clearSignupPlan(); // joined someone else's workspace: their plan applies
      clearSaved();
      document.cookie = 'qmova_invite_code=; path=/; max-age=0; SameSite=Lax';
      toast.success(`You have successfully joined ${inviteInfo?.workspaceName || 'the workspace'}!`);
      router.push('/dashboard');
    } catch (err: AnyFixMe) {
      setJoinError(err?.message || 'Failed to join the workspace');
    } finally {
      setJoiningWorkspace(false);
    }
  };

  const goToStep = (n: number) => {
    if (n === 1) setPhase('business');
    else if (n === 2) setPhase('offering');
  };

  // ── Loading and redirect states ──────────────────────────────────────────
  if (authLoading) {
    return <WorkspaceLoader label="Opening workspace setup..." />;
  }
  if (alreadyDone && phase !== 'invite-confirm' && !showConfetti) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4 text-on-surface">
        <Head>
          <title>Workspace ready | Qmova</title>
        </Head>
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <CheckCircle2 className="size-10 text-primary" aria-hidden />
            <h1 className="text-xl font-semibold text-on-surface">You are already set up</h1>
            <p className="text-sm text-on-surface-variant">Taking you to your dashboard...</p>
            <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
          </CardContent>
        </Card>
      </div>
    );
  }

  const step = phaseToStep(phase);
  const showStepper = step > 0 && !inviteCode;
  const errorMessage = (e: unknown) => (e as AnyFixMe)?.message || 'Something went wrong. Please try again.';
  const domainBase = process.env.NEXT_PUBLIC_DOMAIN_BASE || 'qmova.com';
  const previewName = business.companyName.trim() || 'Your Business';
  const previewUrl = `${derivedSubdomain || 'your-business'}.${domainBase}`;
  const previewService = offering.name.trim() || 'First service';
  const previewDuration = offering.durationMins || '30';
  const previewPrice = offering.price.trim()
    ? `${currency || 'USD'} ${offering.price.trim()}`
    : 'Free or pay at desk';

  return (
    <div
      className="relative flex min-h-screen flex-col items-center p-4 sm:p-6 text-white"
      style={{
        background:
          'radial-gradient(55% 55% at 85% 10%, rgba(245,166,35,0.12) 0%, transparent 60%), radial-gradient(65% 65% at 15% 90%, rgba(40,92,118,0.28) 0%, transparent 65%), #06141D',
      }}
    >
      <Head>
        <title>Set up your workspace | Qmova</title>
      </Head>

      {showConfetti && (
        <Confetti
          width={typeof window !== 'undefined' ? window.innerWidth : 1000}
          height={typeof window !== 'undefined' ? window.innerHeight : 1000}
          recycle={false}
          numberOfPieces={400}
          gravity={0.15}
          style={{ zIndex: 100 }}
        />
      )}

      <header className="flex w-full max-w-5xl items-center justify-between py-4">
        <Logo forceTheme="dark" width={120} height={20} />
        <p className="hidden sm:inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-white/75">
          <Clock className="size-3.5 text-[#F5A623]" aria-hidden />
          Live in ~2 minutes · 14 days free
        </p>
      </header>

      <main className="w-full max-w-5xl pb-12 pt-2">
        {showStepper && (
          <OnboardingStepper steps={STEP_LABELS} current={step} onSelect={goToStep} className="mb-6 max-w-2xl" />
        )}

        <div className={`grid grid-cols-1 gap-8 items-start ${!inviteCode ? 'lg:grid-cols-[1.18fr_0.82fr]' : 'max-w-2xl'}`}>
          <Card className="border-white/10 bg-white text-on-surface shadow-[0_32px_80px_-32px_rgba(0,0,0,0.75)]">
            <CardContent ref={stepRef} tabIndex={-1} className="p-6 outline-none sm:p-8">
            {phase === 'welcome' && (
              <div className="flex flex-col gap-6">
                <header className="flex flex-col gap-1">
                  <h1 className="text-2xl font-semibold tracking-tight text-on-surface">Welcome to Qmova</h1>
                  <p className="text-sm text-on-surface-variant">
                    Are you setting up a new business, or joining an existing team?
                  </p>
                </header>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPhase('business')}
                    className="flex flex-col items-start gap-3 rounded-2xl border-2 border-border bg-card p-5 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Store className="size-5" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-base font-semibold text-on-surface">Set up my business</span>
                      <span className="mt-0.5 block text-sm text-on-surface-variant">
                        I am the owner or admin of a new workspace.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsJoinTeamModalOpen(true)}
                    className="flex flex-col items-start gap-3 rounded-2xl border-2 border-border bg-card p-5 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <span className="flex size-10 items-center justify-center rounded-xl bg-surface-container text-on-surface-variant">
                      <Users className="size-5" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-base font-semibold text-on-surface">Join a team</span>
                      <span className="mt-0.5 block text-sm text-on-surface-variant">
                        I have an invite code from my manager.
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            )}

            {phase === 'business' && (
              <StepBusiness
                form={business}
                set={setBusiness}
                catalog={catalog}
                catalogLoading={catalogQuery.isLoading}
                catalogError={catalogQuery.isError}
                onRetryCatalog={() => catalogQuery.refetch()}
                inviteMode={Boolean(inviteCode)}
                inviteInfo={inviteInfo}
                derivedSubdomain={derivedSubdomain}
                subdomain={subdomainStatus}
                industryLocked={Boolean(provisioned)}
                saving={saveBusiness.isPending}
                saveError={saveBusiness.isError ? errorMessage(saveBusiness.error) : undefined}
                onBack={() => setPhase('welcome')}
                onSubmit={() => saveBusiness.mutate()}
              />
            )}

            {phase === 'offering' && (
              <StepOffering
                value={offering}
                onChange={setOffering}
                currency={currency}
                extras={extras}
                onExtrasChange={(rows) => setSaved((s) => ({ ...s, extras: rows }))}
                suggestions={suggestions}
                created={Boolean(provisioned)}
                saving={saveOffering.isPending}
                saveError={saveOffering.isError ? errorMessage(saveOffering.error) : undefined}
                onBack={() => setPhase('business')}
                onSubmit={() => saveOffering.mutate()}
              />
            )}

            {phase === 'share' && provisioned && (
              <StepShare
                subdomain={tenantQuery.data?.subdomain}
                tenantId={tenantQuery.data?.id || user?.tenantId}
                industryKey={business.industryKey}
                businessName={business.companyName}
                offeringName={offering.name}
                walkIn={offering.walkIn}
                serviceId={provisioned.serviceId}
                aiDismissed={aiDismissed}
                onDismissAi={() => setSaved((s) => ({ ...s, aiDismissed: true }))}
                finishing={finishing}
                finishError={finishError}
                onBack={() => setPhase('offering')}
                onFinish={finishOnboarding}
              />
            )}

            {phase === 'share' && !provisioned && (
              <Notice
                tone="warning"
                title="Your service is not set up yet"
                action={
                  <Button type="button" size="sm" onClick={() => setPhase('offering')}>
                    Add it now
                  </Button>
                }
              >
                Add your first service to get a booking link.
              </Notice>
            )}

            {phase === 'invite-confirm' && (
              <div className="flex flex-col gap-6">
                <header className="flex flex-col gap-1">
                  <h1 className="text-2xl font-semibold tracking-tight text-on-surface">Confirm and join</h1>
                  <p className="text-sm text-on-surface-variant">
                    You have been invited to join{' '}
                    <strong className="text-on-surface">{inviteInfo?.workspaceName || 'your team workspace'}</strong> as{' '}
                    <strong className="text-on-surface">{inviteInfo?.role || 'STAFF'}</strong>.
                  </p>
                </header>
                <dl className="flex flex-col gap-3 rounded-xl border border-border bg-surface-container-low p-4 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-on-surface-variant">Name</dt>
                    <dd className="font-medium text-on-surface">{business.fullName}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-on-surface-variant">Phone</dt>
                    <dd className="font-medium text-on-surface">
                      {business.phone ? `${business.countryCode} ${business.phone}` : 'Not given'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-on-surface-variant">Workspace</dt>
                    <dd className="font-medium text-on-surface">{inviteInfo?.workspaceName || 'Team'}</dd>
                  </div>
                </dl>
                {joinError && (
                  <Notice tone="danger" title="Could not join">
                    {joinError}
                  </Notice>
                )}
                <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <Button type="button" variant="ghost" onClick={() => setPhase('business')} disabled={joiningWorkspace}>
                    Edit my details
                  </Button>
                  <Button type="button" size="lg" loading={joiningWorkspace} onClick={confirmJoinWorkspace}>
                    Join workspace
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

          {!inviteCode && (
            <aside className="hidden lg:flex flex-col gap-5 sticky top-8" aria-label="Live workspace preview">
              <div className="rounded-[24px] border border-white/14 bg-white/[0.045] p-6 backdrop-blur-md shadow-[0_28px_60px_-34px_rgba(0,0,0,0.8)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F5A623]">
                  Live preview
                </p>
                <p className="mt-2 font-serif text-[30px] leading-[1.1] text-white">
                  {previewName}
                </p>
                <p className="mt-1.5 font-mono text-xs text-white/55 truncate">
                  {previewUrl}
                </p>

                <div className="mt-5 rounded-2xl border border-white/12 bg-[#0A1E2B]/90 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-white/55">
                      Next ticket
                    </span>
                    <span className="rounded-full bg-[#F5A623] px-2.5 py-0.5 text-[11px] font-bold text-[#06141D]">
                      A-101
                    </span>
                  </div>
                  <p className="mt-2 text-base font-semibold text-white truncate">{previewService}</p>
                  <p className="mt-0.5 text-xs text-white/65">
                    {previewDuration} min · {previewPrice}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {offering.bookableOnline && (
                      <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] text-white/85">
                        Online booking
                      </span>
                    )}
                    {offering.walkIn && (
                      <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] text-white/85">
                        Walk-in QR
                      </span>
                    )}
                  </div>
                </div>

                <ul className="mt-5 space-y-2.5 text-xs text-white/75">
                  <li className="flex items-center gap-2">
                    <Sparkles className="size-3.5 shrink-0 text-[#F5A623]" aria-hidden />
                    AI stages, Service Desk &amp; My Desk ready
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="size-3.5 shrink-0 text-[#F5A623]" aria-hidden />
                    No card upfront · cancel anytime
                  </li>
                </ul>
              </div>
            </aside>
          )}
        </div>
      </main>

      <JoinWorkspaceModal
        isOpen={isJoinTeamModalOpen}
        onClose={() => setIsJoinTeamModalOpen(false)}
        title="Join your team"
        description="Enter the 8-character invite code provided by your manager to join their workspace."
        onCustomSubmit={async (cleanCode: string) => {
          try {
            const res = await fetchApi(`/auth/invite-preview/${cleanCode}`).catch(() =>
              fetchApi(`/workspace/invite-preview/${cleanCode}`),
            );
            if (res?.valid) {
              setInviteInfo(res);
              setInviteCode(cleanCode);
              setBusiness({ companyName: res.workspaceName });
              setPhase('business');
              toast.success(`Verified! Joining ${res.workspaceName}`);
              return true;
            }
            toast.error('Invalid or expired invite code');
            return false;
          } catch {
            toast.error('Could not verify the invite code. Please try again.');
            return false;
          }
        }}
      />
    </div>
  );
}
