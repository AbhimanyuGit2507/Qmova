import React, { useEffect, useState } from 'react';
import AuthSplitShell from '../components/auth/AuthSplitShell';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight, Lock, Mail, User, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { TEAM_ROLE_LABELS } from '@yq/shared';
import { fetchApi, AuthStorage, getBackendUrl } from '../lib/api';
import { parseSignupPlan } from '@yq/shared';
import { SIGNUP_PLAN_LABELS, rememberSignupPlan } from '../lib/signup-plan';
import { rememberSignupIndustry } from '../lib/signup-industry';
import TermsModal from '../components/TermsModal';

export default function Register() {
  const router = useRouter();
  // Plan picked on /pricing; carried to onboarding and saved there.
  const signupPlan = parseSignupPlan(router.query.plan);
  const onboardingPath = signupPlan ? `/onboarding?plan=${signupPlan}` : '/onboarding';
  useEffect(() => {
    rememberSignupPlan(router.query.plan);
  }, [router.query.plan]);
  useEffect(() => {
    rememberSignupIndustry(router.query.for);
  }, [router.query.for]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otp, setOtp] = useState('');
  
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [modalType, setModalType] = useState<'terms' | 'privacy' | null>(null);

  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');
  const [invitePreview, setInvitePreview] = useState<null | { workspaceName: string; role: string; code: string }>(null);

  React.useEffect(() => {
    const code = (router.query.inviteCode || router.query.code || (typeof window !== 'undefined' ? localStorage.getItem('qmova_invite_code') : null)) as string;
    if (typeof code === 'string' && code.trim()) {
      const trimmed = code.trim().toUpperCase();
      localStorage.setItem('qmova_invite_code', trimmed);
      document.cookie = `qmova_invite_code=${trimmed}; path=/; max-age=86400; SameSite=Lax`;
      fetchApi(`/auth/invite-preview/${trimmed}`)
        .then((res: AnyFixMe) => {
          if (res?.valid) {
            setInvitePreview({ workspaceName: res.workspaceName, role: res.role, code: res.code });
            if (res.email && !email) {
              setEmail(res.email);
            }
          }
        })
    }

    if (router.query.error) {
      const err = router.query.error as string;
      if (err === 'ALREADY_LINKED_GOOGLE') {
        setError('Account with this email already exists via Google.'); // eslint-disable-line react-hooks/set-state-in-effect
      } else if (err === 'EMAIL_PWD_ACCOUNT') {
        setError('Account with this email already exists.');  
      } else {
        setError(err);  
      }
      
      // Clean up the URL
      const { error: _error, ...restQuery } = router.query;
      router.replace({ pathname: router.pathname, query: restQuery }, undefined, { shallow: true });
    }
  }, [router.query]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    setError('');  

    try {
      const data = await fetchApi('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          password,
          ...(invitePreview?.code ? { inviteCode: invitePreview.code } : {}),
        })
      });

      if (data?.requiresOtp) {
        setStep('otp');
      } else {
        if (data?.access_token) {
          AuthStorage.set(data.access_token);
        }
        router.push(onboardingPath);
      }
    } catch (err: AnyFixMe) {
      setError(err.message || 'Registration failed');  
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setResending(true);
    setError('');  
    setResendSuccess('');
    try {
      await fetchApi('/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'signup' }),
      });
      setResendSuccess('A new verification code has been sent to your email.');
    } catch (err: AnyFixMe) {
      setError(err.message || 'Failed to resend OTP');  
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');  

    try {
      const data = await fetchApi('/auth/verify-signup', {
        method: 'POST',
        body: JSON.stringify({ email, otp })
      });

      if (data?.access_token) {
        AuthStorage.set(data.access_token);
        if (typeof window !== 'undefined') {
          localStorage.setItem('qmova_policies_accepted_v1', 'true');
        }
      }
      router.push(onboardingPath);
    } catch (err: AnyFixMe) {
      setError(err.message || 'Invalid OTP');  
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthSplitShell
        title={invitePreview ? 'Join your team | Qmova' : 'Start a free trial | Qmova'}
        description="Try Qmova free for 14 days: queue, bookings and a waiting-room screen for one location, up to 50 visits a day. No card needed."
        canonicalPath="/register"
        imageSrc="/media/auth/reception-crop.webp"
        imageAlt="Minimalist dusk studio lobby looking onto a starry sky with warm golden lamp"
        {...(invitePreview
          ? {
              eyebrow: 'Team invitation',
              headline: 'Join your team at',
              accentWord: invitePreview.workspaceName,
              subline: 'Create your own sign-in and you will land on the screen made for your job.',
              highlights: [
                'Free for you: the business pays for Qmova',
                'Your own sign-in, so your work is saved under your name',
                'Works on a phone, tablet or computer',
              ],
            }
          : {
              eyebrow: '14 days free',
              headline: 'Try it with one line,',
              accentWord: 'today.',
              subline: 'Start from a ready-made setup for your kind of business. Nothing to buy or install.',
              highlights: [
                '14 days free, up to 50 visits a day',
                'No credit card required to get started',
                'Switch or cancel any time from Billing',
              ],
            })}
      >
          {invitePreview && (
            <div className="mb-5 p-4 rounded-xl bg-[#FFF8DC] border border-[#FFC629]/40 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FFC629]/20 text-[#14245C] flex items-center justify-center font-black shrink-0">
                ★
              </div>
              <div className="text-left">
                <p className="text-[11px] text-[#14245C] uppercase tracking-wider font-bold">Team Invitation Active</p>
                <p className="text-sm text-[var(--ink-soft)]">You are registering to join <strong className="text-[var(--ink)]">{invitePreview.workspaceName}</strong> as <strong className="text-[#14245C]">{TEAM_ROLE_LABELS[invitePreview.role] ?? 'a team member'}</strong>.</p>
              </div>
            </div>
          )}

          <h1
            className="title-face text-[27px] leading-[1.12] text-[var(--ink)] mb-1.5"
          >
            {step === 'details' ? 'Create your account' : 'Verify your email'}
          </h1>
          <p className="text-sm text-[var(--ink-soft)] mb-6">
            {step === 'details'
              ? invitePreview
                ? `Then you can start working at ${invitePreview.workspaceName}.`
                : "Free for 14 days. No card needed. Setting up takes about 2 minutes."
              : "We've sent a 6-digit code to your email. Enter it below to continue."}
          </p>
          {signupPlan && !invitePreview && step === 'details' && (
            <p className="-mt-3 mb-5 inline-flex items-center gap-2 rounded-full border border-[#FFC629]/40 bg-[#FFF8DC] px-3 py-1 text-xs font-semibold text-[#14245C]">
              {SIGNUP_PLAN_LABELS[signupPlan]} plan · 14-day free trial
            </p>
          )}

          {error && (
            <div role="alert" className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {step === 'details' ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="qa-input pl-10 pr-4"
                    placeholder="Alex Morgan"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="qa-input pl-10 pr-4"
                    placeholder="you@business.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="qa-input pl-10 pr-11"
                    placeholder="Create a strong password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center text-[var(--ink-mute)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="qa-input pl-10 pr-11"
                    placeholder="Confirm your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center text-[var(--ink-mute)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-start gap-2.5 text-xs text-[var(--ink-soft)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-[var(--moon-200)] accent-[#FFC629] cursor-pointer"
                  />
                  <span>
                    I accept the{' '}
                    <button type="button" onClick={() => setModalType('terms')} className="text-[#14245C] font-semibold hover:underline cursor-pointer">
                      Terms of Service
                    </button>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-[var(--ink-soft)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyAccepted}
                    onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-[var(--moon-200)] accent-[#FFC629] cursor-pointer"
                  />
                  <span>
                    I accept the{' '}
                    <button type="button" onClick={() => setModalType('privacy')} className="text-[#14245C] font-semibold hover:underline cursor-pointer">
                      Privacy Policy
                    </button>
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading || !termsAccepted || !privacyAccepted}
                className="qa-btn-primary mt-3"
              >
                {loading ? 'Creating Account...' : 'Continue'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">6-Digit Code</label>
                <div className="relative">
                  <CheckCircle2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="qa-input h-12 pl-10 pr-4 text-center tracking-[0.45em] font-mono text-lg"
                    placeholder="000000"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="qa-btn-primary"
              >
                {loading ? 'Verifying...' : 'Verify Email'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>

              {resendSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm text-center">
                  {resendSuccess}
                </div>
              )}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendOtp}
                  className="text-xs text-[#14245C] hover:text-[var(--ink)] disabled:opacity-50 font-semibold cursor-pointer"
                >
                  {resending ? 'Sending...' : 'Resend OTP Code'}
                </button>
                <button
                  type="button"
                  onClick={() => { setStep('details'); setResendSuccess(''); }}
                  className="text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] font-medium cursor-pointer"
                >
                  Back to Details
                </button>
              </div>
            </form>
          )}

          {step === 'details' && (
            <>
              <div className="my-6 relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[var(--moon-200)]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-3 bg-white text-[var(--ink-mute)]">Or sign up with</span>
                </div>
              </div>

              <a
                href={`${getBackendUrl()}/auth/google?intent=signup`}
                className="w-full h-11 flex items-center justify-center gap-2.5 bg-white border border-[var(--moon-200)] rounded-full hover:bg-[var(--moon-50)] transition-colors text-sm font-medium text-[var(--ink)]"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Sign up with Google
              </a>
            </>
          )}

          <p className="mt-6 text-center text-sm text-[var(--ink-soft)]">
            Already have an account?{' '}
            <Link href="/login" className="text-[var(--ink)] hover:text-[#14245C] font-semibold transition-colors">
              Log in
            </Link>
          </p>
      </AuthSplitShell>

      <TermsModal
        isOpen={modalType !== null}
        onClose={() => setModalType(null)}
        type={modalType || 'terms'}
        onAccept={() => {
          if (modalType === 'terms') setTermsAccepted(true);
          if (modalType === 'privacy') setPrivacyAccepted(true);
        }}
      />
    </>
  );
}
