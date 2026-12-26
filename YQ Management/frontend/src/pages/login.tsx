import React, { useState } from 'react';
import AuthSplitShell from '../components/auth/AuthSplitShell';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight, Lock, Mail, CheckCircle, Eye, EyeOff } from 'lucide-react';
import { TEAM_ROLE_LABELS } from '@yq/shared';
import { fetchApi, AuthStorage, getBackendUrl } from '../lib/api';

const SSO_MESSAGES: Record<string, string> = {
  GOOGLE_SESSION_EXPIRED: 'Google sign-in took too long or was opened in another tab. Please try again.',
  SSO_REQUIRED: 'Your workspace requires single sign-on. Use "Continue with SSO" below.',
  SSO_NOT_CONFIGURED: 'Single sign-on is not set up for that email domain.',
  SSO_INVALID_STATE: 'The sign-in link expired. Please try again.',
  SSO_PROVIDER_ERROR: 'Your identity provider could not complete the sign-in.',
  SSO_NO_EMAIL: 'Your identity provider did not share an email address.',
  SSO_EMAIL_UNVERIFIED: 'Your email address is not verified with your identity provider.',
  SSO_DOMAIN_NOT_ALLOWED: 'That email domain is not allowed for this workspace.',
  SSO_NOT_PROVISIONED: 'You do not have access to this workspace. Ask an admin to invite you.',
  SSO_ACCOUNT_IN_OTHER_TENANT: 'This email already belongs to another workspace.',
  SSO_SEAT_LIMIT: 'This workspace has reached its member limit.',
  SSO_INVALID_EMAIL: 'The email returned by your identity provider is not valid.',
};

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  
  const [step, setStep] = useState<'credentials' | 'otp' | 'sso'>('credentials');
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
        .catch(() => fetchApi(`/workspace/invite-preview/${trimmed}`))
        .then((res: AnyFixMe) => {
          if (res?.valid) {
            setInvitePreview({ workspaceName: res.workspaceName, role: res.role, code: res.code });
            if (res.email && !email) {
              setEmail(res.email);
            }
          }
        })
        .catch(() => {});
    }

  }, [router.query]);

  // OAuth/SSO failures come back as ?error=CODE; shown until a new attempt sets its own error.
  const queryErrorCode = typeof router.query.error === 'string' ? router.query.error : '';
  const queryError = !queryErrorCode
    ? ''
    : queryErrorCode === 'NO_ACCOUNT'
      ? 'No Google account linked with this email.'
      : queryErrorCode === 'EMAIL_PWD_ACCOUNT'
        ? 'Account linked as email/password login.'
        : queryErrorCode === 'ALREADY_LINKED_GOOGLE'
          ? 'Account with this email already linked via Google.'
          : SSO_MESSAGES[queryErrorCode] || 'Sign-in failed. Please try again.';
  const shownError = error || queryError;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const data = await fetchApi('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      if (data?.requiresOtp) {
        setStep('otp');
      } else {
        if (data?.access_token) {
          AuthStorage.set(data.access_token);
        }
        const isSuper = data?.user?.role === 'SUPER_ADMIN' || (process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL && email.trim().toLowerCase() === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL.toLowerCase());
        const isDemo = Boolean(data?.user?.isDemo);
        const pendingInvite = typeof window !== 'undefined' ? localStorage.getItem('qmova_invite_code') : null;
        if (!isSuper && !isDemo && (!data?.user?.tenantId || !data?.user?.personalSettings?.onboardingCompleted || pendingInvite)) {
          router.push('/onboarding');
        } else {
          router.push(isSuper ? '/super-admin' : '/dashboard');
        }
      }
    } catch (err: AnyFixMe) {
      setError(SSO_MESSAGES[err.message] || err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSsoStart = (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      setError('Enter your work email address.');
      return;
    }
    setError('');
    setLoading(true);
    window.location.href = `${getBackendUrl()}/auth/sso/${encodeURIComponent(value)}/start?login_hint=${encodeURIComponent(value)}`;
  };

  const handleResendOtp = async () => {
    setResending(true);
    setError('');
    setResendSuccess('');
    try {
      await fetchApi('/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'login' }),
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
      const data = await fetchApi('/auth/verify-login', {
        method: 'POST',
        body: JSON.stringify({ email, otp })
      });

      if (data?.access_token) {
        AuthStorage.set(data.access_token);
      }
      const isSuper = data?.user?.role === 'SUPER_ADMIN' || (process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL && email.trim().toLowerCase() === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL.toLowerCase());
      const isDemo = Boolean(data?.user?.isDemo);
      const pendingInvite = typeof window !== 'undefined' ? localStorage.getItem('qmova_invite_code') : null;
      if (!isSuper && !isDemo && (!data?.user?.tenantId || pendingInvite)) {
        router.push('/onboarding');
      } else {
        router.push(isSuper ? '/super-admin' : '/dashboard');
      }
    } catch (err: AnyFixMe) {
      setError(err.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      title="Log in | Qmova"
      description="Log in to your Qmova workspace to run today's queue, bookings and waiting-room screen."
      canonicalPath="/login"
      imageSrc="/media/auth/reception-crop.webp"
      imageAlt="Serene dusk architectural reception atrium with warm amber light"
      eyebrow="Welcome back"
      headline={
        <>
          The end of the
          <br />
        </>
      }
      accentWord="waiting room."
      subline="Log in to see who is waiting, who is booked and what comes next."
      highlights={[
        'Bookings and walk-ins in one list',
        'Works on the phones, tablets and TVs you own',
        'Single sign-on for larger teams',
      ]}
    >
          {invitePreview && (
            <div className="mb-6 p-4 rounded-xl bg-[#FFF8DC] border border-[#FFC629]/40 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FFC629]/20 text-[#14245C] flex items-center justify-center font-black shrink-0">
                ★
              </div>
              <div className="text-left">
                <p className="text-[11px] text-[#14245C] uppercase tracking-wider font-bold">Team Invitation Active</p>
                <p className="text-sm text-[var(--ink-soft)]">You are signing in to accept your invite to <strong className="text-[var(--ink)]">{invitePreview.workspaceName}</strong> as <strong className="text-[#14245C]">{TEAM_ROLE_LABELS[invitePreview.role] ?? 'a team member'}</strong>.</p>
              </div>
            </div>
          )}

          <h1
            className="text-[36px] leading-[1.08] tracking-[-0.02em] text-[var(--ink)] mb-1.5"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            Welcome back
          </h1>
          <p className="text-sm text-[var(--ink-soft)] mb-7">
            {step === 'credentials'
              ? 'Enter your credentials to access your workspace.'
              : step === 'sso'
                ? 'Use your company email to continue with single sign-on.'
                : 'Enter the 6-digit verification code sent to your email.'}
          </p>

          {shownError && (
            <div role="alert" className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {shownError}
            </div>
          )}

          {step === 'sso' ? (
            <form onSubmit={handleSsoStart} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Work Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="qa-input pl-10 pr-4"
                    placeholder="you@company.com"
                  />
                </div>
              </div>
              <button type="submit" disabled={loading} className="qa-btn-primary mt-2">
                {loading ? 'Redirecting...' : 'Continue with SSO'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => { setStep('credentials'); setError(''); }}
                className="w-full text-sm text-[var(--ink-soft)] hover:text-[var(--ink)] font-medium cursor-pointer"
              >
                Back to password sign in
              </button>
            </form>
          ) : step === 'credentials' ? (
            <form onSubmit={handleLogin} className="space-y-4">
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
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[var(--ink)]">Password</label>
                  <button
                    type="button"
                    onClick={() => router.push('/auth/forgot-password')}
                    className="text-xs text-[#14245C] hover:text-[var(--ink)] font-semibold transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="qa-input pl-10 pr-11"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-mute)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={loading} className="qa-btn-primary mt-3">
                {loading ? 'Signing in...' : 'Sign In'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">6-Digit Code</label>
                <div className="relative">
                  <CheckCircle className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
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
              <button type="submit" disabled={loading || otp.length !== 6} className="qa-btn-primary">
                {loading ? 'Verifying...' : 'Verify & Sign In'}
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
                  onClick={() => { setStep('credentials'); setResendSuccess(''); }}
                  className="text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] font-medium cursor-pointer"
                >
                  Back to Password
                </button>
              </div>
            </form>
          )}

          {step === 'credentials' && (
            <>
              <div className="my-6 relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[var(--moon-200)]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-3 bg-white text-[var(--ink-mute)]">Or continue with</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <a
                  href={`${getBackendUrl()}/auth/google?intent=login`}
                  className="w-full h-11 flex items-center justify-center gap-2.5 bg-white border border-[var(--moon-200)] rounded-full hover:bg-[var(--moon-50)] transition-colors text-sm font-medium text-[var(--ink)]"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                  </svg>
                  Sign in with Google
                </a>
                <button
                  type="button"
                  onClick={() => { setStep('sso'); setError(''); }}
                  className="w-full h-11 flex items-center justify-center gap-2.5 bg-white border border-[var(--moon-200)] rounded-full hover:bg-[var(--moon-50)] transition-colors text-sm font-medium text-[var(--ink)] cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-[var(--ink-soft)]" />
                  Continue with SSO
                </button>
              </div>
            </>
          )}

          <p className="mt-6 text-center text-sm text-[var(--ink-soft)]">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="text-[var(--ink)] hover:text-[#14245C] font-semibold transition-colors">
              Start free trial
            </Link>
          </p>
    </AuthSplitShell>
  );
}
