import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Confetti from 'react-confetti';
import { ArrowRight, CheckCircle2, Loader2, Store, Users } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { useAuth } from '../../components/AuthContext';
import { Logo } from '../../components/Logo';
import { JoinWorkspaceModal } from '../../components/modals/JoinWorkspaceModal';
import { Button, Card, CardContent, Notice, WorkspaceLoader } from '@/components/ui';
import { OnboardingStepper } from '@/components/onboarding/OnboardingStepper';
import { StepBusiness } from '@/components/onboarding/StepBusiness';
import { StepLocation } from '@/components/onboarding/StepLocation';
import { StepSetup } from '@/components/onboarding/setup/StepSetup';
import { StepPlan } from '@/components/onboarding/StepPlan';
import { StepShare } from '@/components/onboarding/StepShare';
import { parseSignupPlan, resolvePlanTier } from '@yq/shared';
import { clearSignupPlan, storedSignupPlan } from '@/lib/signup-plan';
import { clearSignupIndustry, storedSignupIndustry } from '../../lib/signup-industry';
import {
  STEP_LABELS,
  clearSaved,
  currencyForCountry,
  loadSaved,
  persistSaved,
  phaseToStep,
  slugifySubdomain,
  type BusinessForm,
  hoursFor,
  type LocationForm,
  type OnboardingPhase,
  type OnboardingSaved,
  type Provisioned,
  type SetupDraft,
} from '@/components/onboarding/onboarding-state';

/** First-run set-up: business, services, place, plan, launch. Everything is created at the end of the plan step. */
export default function Onboarding() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [saved, setSaved] = useState<OnboardingSaved>(() => loadSaved());
  const {
    phase: storedPhase,
    business,
    location,
    setup,
    selectedPlanKey,
    provisioned,
  } = saved;

  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<AnyFixMe>(null);
  const [isJoinTeamModalOpen, setIsJoinTeamModalOpen] = useState(false);
  const [joiningWorkspace, setJoiningWorkspace] = useState(false);
  const [joinError, setJoinError] = useState<string | undefined>();
  const [showConfetti, setShowConfetti] = useState(false);
  const [finishError, setFinishError] = useState<string | undefined>();
  const [finishing, setFinishing] = useState(false);

  const phase: OnboardingPhase = !inviteCode
    ? storedPhase
    : ['setup', 'location', 'plan', 'share'].includes(storedPhase)
      ? 'invite-confirm'
      : storedPhase === 'welcome'
        ? 'business'
        : storedPhase;

  const setPhase = useCallback((p: OnboardingPhase) => setSaved((s) => ({ ...s, phase: p })), []);
  const setBusiness = useCallback(
    (p: Partial<BusinessForm>) => setSaved((s) => ({ ...s, business: { ...s.business, ...p } })),
    [],
  );
  const setLocation = useCallback(
    (p: Partial<LocationForm>) => setSaved((s) => ({ ...s, location: { ...s.location, ...p } })),
    [],
  );
  const setSetup = useCallback(
    (p: Partial<SetupDraft>) => setSaved((s) => ({ ...s, setup: { ...s.setup, ...p } })),
    [],
  );

  useEffect(() => {
    persistSaved(saved);
  }, [saved]);

  // Keep marketing surface active so CookieConsent uses the crisp navy and yellow card
  useEffect(() => {
    const prev = document.body.dataset.siteSurface;
    document.body.dataset.siteSurface = 'marketing';
    return () => {
      if (prev) document.body.dataset.siteSurface = prev;
      else delete document.body.dataset.siteSurface;
    };
  }, []);

  const stepRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    stepRef.current?.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  // ── Prefill from account + country detection ─────────────────────────────
  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved((s) => {
      const b = { ...s.business };
      const accountName = user.fullName || user.name;
      if (accountName && !b.fullName) b.fullName = accountName;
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

  const alreadyDone = Boolean(user?.personalSettings?.onboardingCompleted || user?.isDemo);
  useEffect(() => {
    if (alreadyDone && phase !== 'invite-confirm' && !showConfetti) router.replace('/dashboard');
  }, [alreadyDone, phase, showConfetti, router]);

  // Resume from server if workspace already provisioned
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
    }));
  }, [resumeCheck.data, provisioned]);

  // ── Catalog & subdomain checks ───────────────────────────────────────────
  const inBusinessFlow = !inviteCode && (phase === 'business' || phase === 'setup');
  const catalogQuery = useQuery<AnyFixMe[] | null>({
    queryKey: ['business-catalog'],
    queryFn: () => fetchApi('/onboarding/business-catalog'),
    enabled: inBusinessFlow,
  });
  const catalog = useMemo(() => (Array.isArray(catalogQuery.data) ? catalogQuery.data : []), [catalogQuery.data]);

  // They came from the page about their kind of business: it is already chosen.
  useEffect(() => {
    const industryKey = storedSignupIndustry();
    if (!industryKey || !catalog.some((i) => i.key === industryKey)) return;
    clearSignupIndustry();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved((s) => (s.business.industryKey || s.provisioned ? s : { ...s, business: { ...s.business, industryKey } }));
  }, [catalog]);

  const derivedSubdomain = useMemo(() => slugifySubdomain(business.companyName), [business.companyName]);
  const [debouncedSubdomain, setDebouncedSubdomain] = useState(derivedSubdomain);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSubdomain(derivedSubdomain), 650);
    return () => clearTimeout(t);
  }, [derivedSubdomain]);

  const subdomainQuery = useQuery({
    queryKey: ['check-subdomain', debouncedSubdomain],
    queryFn: async () => {
      if (!debouncedSubdomain) return null;
      try {
        const { available, suggestion } = await fetchApi(
          `/tenant/subdomain-available?subdomain=${encodeURIComponent(debouncedSubdomain)}`,
        );
        return { taken: !available, suggestion: (suggestion as string | null) ?? null, error: false };
      } catch {
        return { taken: false, suggestion: null, error: true };
      }
    },
    enabled: phase === 'business' && !inviteCode && debouncedSubdomain.length > 0,
    retry: false,
  });
  const subdomainStatus = {
    checking: subdomainQuery.isFetching || debouncedSubdomain !== derivedSubdomain,
    taken: Boolean(subdomainQuery.data?.taken),
    suggestion: subdomainQuery.data?.suggestion ?? null,
    error: Boolean(subdomainQuery.data?.error),
  };

  const tenantQuery = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    enabled: phase === 'share',
  });

  const currency = currencyForCountry(business.countryIso) ?? 'ZAR';

  // ── Mutations ────────────────────────────────────────────────────────────
  const saveBusiness = useMutation({
    mutationFn: () => {
      const phoneTrimmed = business.phone.trim();
      const formattedPhone = phoneTrimmed.startsWith('+')
        ? phoneTrimmed
        : `${business.countryCode} ${phoneTrimmed.replace(/^0/, '')}`;
      const subdomain = (subdomainStatus.taken && subdomainStatus.suggestion) || derivedSubdomain || undefined;
      return fetchApi('/auth/personal-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: business.fullName.trim(),
          phone: phoneTrimmed ? formattedPhone : undefined,
          companyName: inviteCode ? inviteInfo?.workspaceName || 'Team Workspace' : business.companyName.trim(),
          timezone: business.timezone,
          ...(subdomain && !inviteCode && !provisioned ? { subdomain } : {}),
        }),
      });
    },
    // Somebody else may have taken the address a moment ago: look for the next one.
    onError: () => void subdomainQuery.refetch(),
    onSuccess: () => {
      if (inviteCode) {
        setPhase('invite-confirm');
        return;
      }
      setSaved((s) => ({
        ...s,
        phase: s.provisioned ? 'plan' : 'setup',
        location: {
          ...s.location,
          name: s.location.name.trim() || s.business.companyName.trim(),
          timezone: s.business.timezone,
        },
      }));
    },
  });

  const createWorkspace = useMutation({
    mutationFn: async (): Promise<Provisioned> => {
      if (provisioned) return provisioned;
      const res = await fetchApi('/onboarding/setup/apply', {
        method: 'POST',
        body: JSON.stringify({
          plan: setup.plan,
          placeName: location.name.trim() || business.companyName.trim() || 'Main location',
          address: location.address.trim() || undefined,
          timezone: location.timezone || business.timezone,
          hours: hoursFor(location, setup, business),
          currency,
        }),
      });
      const serviceId = res?.serviceIds?.[0];
      if (!serviceId) throw new Error('Your workspace was created, but this page did not get the answer. Refresh to continue.');
      return { serviceId, locationId: res.locationId, seating: res.seating, missing: res.missing };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      setSaved((s) => ({ ...s, provisioned: result, phase: 'share' }));
    },
  });

  /** Closes sign-up, then opens the dashboard or the screen that was picked. */
  const finishOnboarding = async (path?: string) => {
    setFinishError(undefined);
    setFinishing(true);
    try {
      // The picked card names a plan as the price list does ("GROWTH", "STANDARD").
      const picked = selectedPlanKey && parseSignupPlan(resolvePlanTier(selectedPlanKey, selectedPlanKey));
      const signupPlan = picked || parseSignupPlan(router.query.plan) || storedSignupPlan();
      await fetchApi('/auth/personal-settings', {
        method: 'PATCH',
        body: JSON.stringify(signupPlan ? { onboardingCompleted: true, signupPlan } : { onboardingCompleted: true }),
      });
      queryClient.removeQueries({ queryKey: ['billing-subscription'] });
      clearSignupPlan();
      clearSaved();
      if (typeof window !== 'undefined') {
        localStorage.setItem('hasSeenIntro', 'true');
        localStorage.setItem('qmova_welcome_seen', 'true');
      }
      if (path) {
        router.push(path);
        return;
      }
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
      queryClient.removeQueries({ queryKey: ['billing-subscription'] });
      localStorage.removeItem('qmova_invite_code');
      clearSignupPlan();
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
    const phases: OnboardingPhase[] = ['business', 'setup', 'location', 'plan'];
    if (phases[n - 1]) setPhase(phases[n - 1]);
  };

  if (authLoading) {
    return <WorkspaceLoader label="Opening workspace setup..." />;
  }
  if (alreadyDone && phase !== 'invite-confirm' && !showConfetti) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FC] p-4 text-[#0E1733]">
        <Head>
          <title>Workspace ready | Qmova</title>
        </Head>
        <Card className="w-full max-w-md border-[#D5DCEC] bg-white">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <CheckCircle2 className="size-10 text-[#14245C]" aria-hidden />
            <h1 className="text-xl font-semibold text-[#0E1733]">You are already set up</h1>
            <p className="text-sm text-[#45506E]">Taking you to your dashboard...</p>
            <Loader2 className="size-6 animate-spin text-[#14245C]" aria-hidden />
          </CardContent>
        </Card>
      </div>
    );
  }

  const step = phaseToStep(phase);
  /** The services stand next to the phone; every other step is one column. */
  const wide = phase === 'setup' && setup.plan ? 'max-w-[1080px]' : 'max-w-[760px]';
  const showStepper = step > 0 && !inviteCode;
  const errorMessage = (e: unknown) => (e as AnyFixMe)?.message || 'Something went wrong. Please try again.';

  return (
    <div className="qmova-landing flex min-h-dvh flex-col items-center bg-[#F6F8FC] px-4 py-6 sm:px-6 text-[#0E1733] selection:bg-[#FFC629]/30 selection:text-[#090E20]">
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

      <header className={cn('flex w-full items-center justify-between pb-8 pt-1', wide)}>
        <Logo forceTheme="light" height={32} />
        <p className="hidden text-[15px] text-[#45506E] sm:block">Free for 14 days, no card needed</p>
      </header>

      <main className={cn('onb w-full flex-1 pb-16', wide)}>
        {showStepper && (
          <OnboardingStepper steps={STEP_LABELS} current={step} onSelect={provisioned ? undefined : goToStep} className="mb-8" />
        )}

        <div>
          <div ref={stepRef} tabIndex={-1} className="outline-none">
            {phase === 'welcome' && (
              <div className="flex flex-col gap-7">
                <header className="flex flex-col gap-3">
                  <h1 className="title-face text-[34px] leading-[1.08] text-[#0E1733] sm:text-[46px]">Let&apos;s open your line</h1>
                  <p className="max-w-xl text-[17px] leading-relaxed text-[#45506E]">
                    Tell us how a visit works at your business and Copilot sets it up with you. It takes a few minutes.
                  </p>
                </header>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPhase('business')}
                    className="group flex cursor-pointer flex-col items-start gap-4 rounded-2xl border border-[#D5DCEC] bg-white p-6 text-left transition-all hover:border-[#090E20] hover:bg-[#FFF7DC] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]/40"
                  >
                    <span className="flex size-11 items-center justify-center rounded-xl bg-[#090E20] text-[#FFC629]">
                      <Store className="size-5" aria-hidden />
                    </span>
                    <div className="flex-1">
                      <span className="flex items-center gap-1.5 text-[19px] font-bold text-[#0E1733]">
                        Set up my business
                        <ArrowRight className="size-4 text-[#14245C] transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                      <span className="mt-1 block text-[16px] leading-relaxed text-[#45506E]">
                        I own or run it, and want to get started.
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsJoinTeamModalOpen(true)}
                    className="group flex cursor-pointer flex-col items-start gap-4 rounded-2xl border border-[#D5DCEC] bg-white p-6 text-left transition-all hover:border-[#090E20] hover:bg-[#F6F8FC]/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#FFC629]/40"
                  >
                    <span className="flex size-11 items-center justify-center rounded-xl bg-[#F6F8FC] text-[#0E1733]">
                      <Users className="size-5" aria-hidden />
                    </span>
                    <div className="flex-1">
                      <span className="flex items-center gap-1.5 text-[19px] font-bold text-[#0E1733]">
                        Join a team
                        <ArrowRight className="size-4 text-[#5F6B8C] transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                      <span className="mt-1 block text-[16px] leading-relaxed text-[#45506E]">
                        My manager gave me a code or a link.
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {phase === 'business' && (
              <StepBusiness
                form={business}
                set={setBusiness}
                inviteMode={Boolean(inviteCode)}
                inviteInfo={inviteInfo}
                derivedSubdomain={derivedSubdomain}
                subdomain={subdomainStatus}
                saving={saveBusiness.isPending}
                saveError={saveBusiness.isError ? errorMessage(saveBusiness.error) : undefined}
                onBack={() => setPhase('welcome')}
                onSubmit={() => saveBusiness.mutate()}
              />
            )}

            {phase === 'location' && (
              <StepLocation
                value={location}
                hours={hoursFor(location, setup, business)}
                onChange={setLocation}
                businessName={business.companyName}
                branchCount={business.branchCount}
                onBranchCount={(branchCount) => setBusiness({ branchCount })}
                locked={Boolean(provisioned)}
                onBack={() => setPhase('setup')}
                onSubmit={() => setPhase('plan')}
              />
            )}

            {phase === 'setup' && (
              <StepSetup
                value={setup}
                onChange={setSetup}
                businessName={business.companyName}
                currency={currency}
                catalog={catalog}
                catalogLoading={catalogQuery.isLoading}
                industryKey={business.industryKey}
                onBack={() => setPhase('business')}
                onDone={() => setPhase('location')}
              />
            )}

            {phase === 'plan' && (
              <StepPlan
                locationsCount={business.branchCount}
                servicesCount={setup.plan?.services.length ?? 1}
                currency={currency}
                selectedPlanKey={selectedPlanKey}
                onSelectPlanKey={(key) => setSaved((s) => ({ ...s, selectedPlanKey: key }))}
                created={Boolean(provisioned)}
                saving={createWorkspace.isPending}
                saveError={createWorkspace.isError ? errorMessage(createWorkspace.error) : undefined}
                onBack={provisioned ? undefined : () => setPhase('location')}
                onSubmit={() => createWorkspace.mutate()}
              />
            )}

            {phase === 'share' && provisioned && (
              <StepShare
                subdomain={tenantQuery.data?.subdomain}
                tenantId={tenantQuery.data?.id || user?.tenantId}
                businessName={business.companyName}
                serviceNames={setup.plan?.services.map((service) => service.name) ?? []}
                canBook={setup.plan?.services.some((service) => service.book) ?? true}
                walkIn={setup.plan?.services.some((service) => service.walkIn) ?? true}
                made={provisioned}
                finishing={finishing}
                finishError={finishError}
                onBack={() => setPhase('plan')}
                onFinish={finishOnboarding}
              />
            )}

            {phase === 'share' && !provisioned && (
              <Notice
                tone="warning"
                title="Your workspace is not set up yet"
                action={
                  <Button type="button" size="sm" onClick={() => setPhase('plan')}>
                    Finish setup
                  </Button>
                }
              >
                Complete the plan step to launch your booking link.
              </Notice>
            )}

            {phase === 'invite-confirm' && (
              <div className="flex flex-col gap-6">
                <header className="flex flex-col gap-1.5">
                  <h1
                    className="title-face text-[30px] leading-[1.1] text-[#0E1733] sm:text-[38px]"
                  >
                    Confirm and join
                  </h1>
                  <p className="text-[17px] text-[#45506E]">
                    You&apos;ve been invited to{' '}
                    <strong className="text-[#0E1733]">{inviteInfo?.workspaceName || 'your team workspace'}</strong> as{' '}
                    <strong className="text-[#0E1733]">{inviteInfo?.role || 'STAFF'}</strong>.
                  </p>
                </header>
                <dl className="flex flex-col gap-3 rounded-2xl border border-[#D5DCEC] bg-white p-5 text-[16px]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#5F6B8C]">Name</dt>
                    <dd className="font-semibold text-[#0E1733]">{business.fullName}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#5F6B8C]">Phone</dt>
                    <dd className="font-semibold text-[#0E1733]">
                      {business.phone ? `${business.countryCode} ${business.phone}` : 'Not given'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#5F6B8C]">Workspace</dt>
                    <dd className="font-semibold text-[#0E1733]">{inviteInfo?.workspaceName || 'Team'}</dd>
                  </div>
                </dl>
                {joinError && (
                  <Notice tone="danger" title="Could not join">
                    {joinError}
                  </Notice>
                )}
                <div className="flex flex-col-reverse items-stretch gap-3 border-t border-[#E9EEF9] pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <Button type="button" variant="ghost" onClick={() => setPhase('business')} disabled={joiningWorkspace}>
                    Edit my details
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    loading={joiningWorkspace}
                    onClick={confirmJoinWorkspace}
                    className="rounded-full bg-[#FFC629] px-7 font-semibold text-[#090E20] hover:bg-[#FFD65C] border-0"
                  >
                    Join workspace
                  </Button>
                </div>
              </div>
            )}
          </div>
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
