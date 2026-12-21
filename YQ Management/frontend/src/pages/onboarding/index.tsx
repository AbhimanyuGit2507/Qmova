import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Confetti from 'react-confetti';
import { ArrowRight, CheckCircle2, Clock, Loader2, Store, Users } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { useAuth } from '../../components/AuthContext';
import { Logo } from '../../components/Logo';
import { JoinWorkspaceModal } from '../../components/modals/JoinWorkspaceModal';
import { Button, Card, CardContent, Notice, WorkspaceLoader } from '@/components/ui';
import { useOfferingContext } from '@/components/offering/use-offering-context';
import { OnboardingStepper } from '@/components/onboarding/OnboardingStepper';
import { StepBusiness } from '@/components/onboarding/StepBusiness';
import { StepLocation } from '@/components/onboarding/StepLocation';
import { StepOffering } from '@/components/onboarding/StepOffering';
import { StepPlan } from '@/components/onboarding/StepPlan';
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
  type LocationForm,
  type OnboardingPhase,
  type OnboardingSaved,
} from '@/components/onboarding/onboarding-state';
import type { OfferingBasics } from '@/components/offering/offering-model';
import { extraServices } from '@/components/onboarding/extra-offerings';

/**
 * First-run onboarding (light editorial mode, single centered card):
 * Business → First Branch → First Service → Plan Fit → Invite Team & Launch.
 * The workspace is created atomically at the end of Step 4 on the 14-day trial.
 */
export default function Onboarding() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [saved, setSaved] = useState<OnboardingSaved>(() => loadSaved());
  const {
    phase: storedPhase,
    business,
    location,
    offering,
    extras,
    selectedPlanKey,
    provisioned,
    aiDismissed,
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
    : ['location', 'offering', 'plan', 'share'].includes(storedPhase)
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
  const setOffering = useCallback(
    (p: Partial<OfferingBasics>) => setSaved((s) => ({ ...s, offering: { ...s.offering, ...p } })),
    [],
  );

  useEffect(() => {
    persistSaved(saved);
  }, [saved]);

  // Keep marketing surface active so CookieConsent uses the crisp dark/marigold card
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
      offering: {
        ...s.offering,
        name: first.name || s.offering.name,
        durationMins: String(first.expectedDuration ?? s.offering.durationMins),
        price: first.basePrice ? String(first.basePrice / 100) : s.offering.price,
        bookableOnline: Boolean(first.allowAppointments),
      },
    }));
  }, [resumeCheck.data, provisioned]);

  // ── Catalog & subdomain checks ───────────────────────────────────────────
  const inBusinessFlow = !inviteCode && (phase === 'business' || phase === 'offering' || phase === 'plan');
  const catalogQuery = useQuery<AnyFixMe[] | null>({
    queryKey: ['business-catalog'],
    queryFn: () => fetchApi('/onboarding/business-catalog'),
    enabled: inBusinessFlow,
  });
  const catalog = useMemo(() => (Array.isArray(catalogQuery.data) ? catalogQuery.data : []), [catalogQuery.data]);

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

  const namedExtraBranches = useMemo(
    () => location.extraBranches.map((n) => n.trim()).filter(Boolean),
    [location.extraBranches],
  );
  const totalServicesCount = 1 + extraServices(extras).length;
  const checkPlanLocationsCount = Math.max(business.branchCount, 1 + namedExtraBranches.length);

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
          ...(subdomain && !inviteCode && !provisioned ? { subdomain } : {}),
        }),
      });
    },
    onSuccess: () => {
      if (inviteCode) {
        setPhase('invite-confirm');
        return;
      }
      setSaved((s) => ({
        ...s,
        phase: 'location',
        location: {
          ...s.location,
          name: s.location.name.trim()
            ? s.location.name
            : s.business.branchCount > 1
              ? `${s.business.companyName.trim()} — Main`
              : s.business.companyName.trim(),
          timezone: s.location.timezone || s.business.timezone,
        },
      }));
    },
  });

  const advanceFromLocation = () => {
    const walkIn = location.checkInStyle !== 'online';
    const bookableOnline = location.checkInStyle !== 'walkin';
    setSaved((s) => ({
      ...s,
      phase: 'offering',
      offering: { ...s.offering, walkIn, bookableOnline },
    }));
  };

  const provisionWorkspace = useMutation({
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
        const seedFlow = business.industryKey !== 'healthcare';

        const servicePayload = [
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
        ];

        const baseLoc = {
          businessType,
          blueprintKey,
          timezone: location.timezone || business.timezone,
          operatingMode: 'QUEUE_ONLY',
          enableWaitlist: offering.walkIn,
        };

        const primaryLocationPayload = {
          ...baseLoc,
          name: location.name.trim() || business.companyName.trim() || 'Main location',
          ...(location.address.trim() ? { address: location.address.trim() } : {}),
          services: servicePayload,
        };

        // Include named extra branches only when trial supports them; fallback gracefully to 1st branch
        let res: AnyFixMe;
        const extraLocPayloads = namedExtraBranches.map((name) => ({
          ...baseLoc,
          name,
          services: servicePayload.map((svc) => ({ ...svc })),
        }));

        try {
          res = await fetchApi('/onboarding/provision-multi', {
            method: 'POST',
            body: JSON.stringify({ locations: [primaryLocationPayload, ...extraLocPayloads] }),
          });
        } catch (err: AnyFixMe) {
          if (extraLocPayloads.length > 0 && /maximum of/i.test(String(err?.message || ''))) {
            toast.info('Your 14-day trial starts with your main branch — add the rest anytime from Billing & Locations.');
            res = await fetchApi('/onboarding/provision-multi', {
              method: 'POST',
              body: JSON.stringify({ locations: [primaryLocationPayload] }),
            });
          } else {
            throw err;
          }
        }

        const created = res?.locations?.[0];
        serviceId = created?.serviceIds?.[0];
        locationId = created?.locationId;
        if (!serviceId) {
          throw new Error('Your workspace was created but the service was not returned. Refresh to continue.');
        }
        setSaved((s) => ({ ...s, provisioned: { serviceId: serviceId as string, locationId } }));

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
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      setSaved((s) => ({ ...s, provisioned: result, phase: 'share' }));
    },
  });

  const finishOnboarding = async () => {
    setFinishError(undefined);
    setFinishing(true);
    try {
      const signupPlan = selectedPlanKey || parseSignupPlan(router.query.plan) || storedSignupPlan();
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
    if (n === 1) setPhase('business');
    else if (n === 2) setPhase('location');
    else if (n === 3) setPhase('offering');
    else if (n === 4) setPhase('plan');
  };

  if (authLoading) {
    return <WorkspaceLoader label="Opening workspace setup..." />;
  }
  if (alreadyDone && phase !== 'invite-confirm' && !showConfetti) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F3F6F8] p-4 text-[#0A1E2B]">
        <Head>
          <title>Workspace ready | Qmova</title>
        </Head>
        <Card className="w-full max-w-md border-[#D3DDE4] bg-white">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <CheckCircle2 className="size-10 text-[#C97F06]" aria-hidden />
            <h1 className="text-xl font-semibold text-[#0A1E2B]">You are already set up</h1>
            <p className="text-sm text-[#46596A]">Taking you to your dashboard...</p>
            <Loader2 className="size-6 animate-spin text-[#C97F06]" aria-hidden />
          </CardContent>
        </Card>
      </div>
    );
  }

  const step = phaseToStep(phase);
  const showStepper = step > 0 && !inviteCode;
  const errorMessage = (e: unknown) => (e as AnyFixMe)?.message || 'Something went wrong. Please try again.';

  return (
    <div className="qmova-landing flex min-h-dvh flex-col items-center bg-[#F3F6F8] px-4 py-6 sm:px-6 text-[#0A1E2B] selection:bg-[#F5A623]/30 selection:text-[#06141D]">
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

      {/* Minimal light header */}
      <header className="flex w-full max-w-[740px] items-center justify-between pb-6 pt-1">
        <Logo forceTheme="light" width={126} height={20} />
        <p className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[#D3DDE4] bg-white px-3.5 py-1.5 text-xs font-medium text-[#46596A]">
          <Clock className="size-3.5 text-[#C97F06]" aria-hidden />
          About 2 minutes · 14 days free
        </p>
      </header>

      <main className="w-full max-w-[740px] flex-1 pb-16">
        {showStepper && (
          <OnboardingStepper steps={STEP_LABELS} current={step} onSelect={goToStep} className="mb-7" />
        )}

        <div className="rounded-3xl border border-[#D3DDE4] bg-white p-6 shadow-[0_20px_50px_-28px_rgba(6,20,29,0.12)] sm:p-10">
          <div ref={stepRef} tabIndex={-1} className="outline-none">
            {phase === 'welcome' && (
              <div className="flex flex-col gap-7">
                <header className="flex flex-col gap-2 text-center sm:text-left">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#C97F06]">
                    Welcome to Qmova
                  </p>
                  <h1
                    className="text-4xl sm:text-[44px] leading-[1.05] tracking-[-0.02em] text-[#0A1E2B]"
                    style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
                  >
                    How are you getting started?
                  </h1>
                  <p className="text-[15px] text-[#46596A]">
                    Launch a brand-new workspace for your business, or join an existing team with an invite code.
                  </p>
                </header>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPhase('business')}
                    className="group flex cursor-pointer flex-col items-start gap-4 rounded-2xl border border-[#D3DDE4] bg-white p-6 text-left transition-all hover:border-[#06141D] hover:bg-[#FFFBF2] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#F5A623]/40"
                  >
                    <span className="flex size-11 items-center justify-center rounded-xl bg-[#06141D] text-[#F5A623]">
                      <Store className="size-5" aria-hidden />
                    </span>
                    <div className="flex-1">
                      <span className="flex items-center gap-1.5 text-[16px] font-bold text-[#0A1E2B]">
                        Set up my business
                        <ArrowRight className="size-4 text-[#C97F06] transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                      <span className="mt-1 block text-[13.5px] leading-[1.55] text-[#46596A]">
                        I&apos;m the owner or admin setting up locations, services, and queues.
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsJoinTeamModalOpen(true)}
                    className="group flex cursor-pointer flex-col items-start gap-4 rounded-2xl border border-[#D3DDE4] bg-white p-6 text-left transition-all hover:border-[#06141D] hover:bg-[#F3F6F8]/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#F5A623]/40"
                  >
                    <span className="flex size-11 items-center justify-center rounded-xl bg-[#F3F6F8] text-[#0A1E2B]">
                      <Users className="size-5" aria-hidden />
                    </span>
                    <div className="flex-1">
                      <span className="flex items-center gap-1.5 text-[16px] font-bold text-[#0A1E2B]">
                        Join a team
                        <ArrowRight className="size-4 text-[#6F8494] transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                      <span className="mt-1 block text-[13.5px] leading-[1.55] text-[#46596A]">
                        I have an invite code or link from my manager or workspace owner.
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

            {phase === 'location' && (
              <StepLocation
                value={location}
                onChange={setLocation}
                businessName={business.companyName}
                branchCount={business.branchCount}
                locked={Boolean(provisioned)}
                onBack={() => setPhase('business')}
                onSubmit={advanceFromLocation}
              />
            )}

            {phase === 'offering' && (
              <StepOffering
                value={offering}
                onChange={setOffering}
                currency={currency}
                branchName={location.name || business.companyName}
                extras={extras}
                onExtrasChange={(rows) => setSaved((s) => ({ ...s, extras: rows }))}
                suggestions={suggestions}
                created={Boolean(provisioned)}
                onBack={() => setPhase('location')}
                onSubmit={() => setPhase('plan')}
              />
            )}

            {phase === 'plan' && (
              <StepPlan
                locationsCount={checkPlanLocationsCount}
                servicesCount={totalServicesCount}
                currency={currency}
                selectedPlanKey={selectedPlanKey}
                onSelectPlanKey={(key) => setSaved((s) => ({ ...s, selectedPlanKey: key }))}
                created={Boolean(provisioned)}
                saving={provisionWorkspace.isPending}
                saveError={provisionWorkspace.isError ? errorMessage(provisionWorkspace.error) : undefined}
                onBack={() => setPhase('offering')}
                onSubmit={() => provisionWorkspace.mutate()}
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
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#C97F06]">
                    Team Invitation
                  </p>
                  <h1
                    className="text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] text-[#0A1E2B]"
                    style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
                  >
                    Confirm and join
                  </h1>
                  <p className="text-[14.5px] text-[#46596A]">
                    You&apos;ve been invited to{' '}
                    <strong className="text-[#0A1E2B]">{inviteInfo?.workspaceName || 'your team workspace'}</strong> as{' '}
                    <strong className="text-[#0A1E2B]">{inviteInfo?.role || 'STAFF'}</strong>.
                  </p>
                </header>
                <dl className="flex flex-col gap-3 rounded-2xl border border-[#D3DDE4] bg-[#F3F6F8]/60 p-5 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6F8494]">Name</dt>
                    <dd className="font-semibold text-[#0A1E2B]">{business.fullName}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6F8494]">Phone</dt>
                    <dd className="font-semibold text-[#0A1E2B]">
                      {business.phone ? `${business.countryCode} ${business.phone}` : 'Not given'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6F8494]">Workspace</dt>
                    <dd className="font-semibold text-[#0A1E2B]">{inviteInfo?.workspaceName || 'Team'}</dd>
                  </div>
                </dl>
                {joinError && (
                  <Notice tone="danger" title="Could not join">
                    {joinError}
                  </Notice>
                )}
                <div className="flex flex-col-reverse items-stretch gap-3 border-t border-[#E6ECF0] pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <Button type="button" variant="ghost" onClick={() => setPhase('business')} disabled={joiningWorkspace}>
                    Edit my details
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    loading={joiningWorkspace}
                    onClick={confirmJoinWorkspace}
                    className="rounded-full bg-[#F5A623] px-7 font-semibold text-[#06141D] hover:bg-[#FFC046] border-0"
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
