import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight, Lock, Mail, CheckCircle, Eye, EyeOff } from 'lucide-react';
import { fetchApi, AuthStorage, getBackendUrl } from '../lib/api';
import { QmovaWordmark } from '../components/landing/Navbar';

const SSO_MESSAGES: Record<string, string> = {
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
    <div className="qmova-landing min-h-screen bg-[#F4F7FC] text-[#0B1221] flex relative overflow-x-hidden">
      <Head>
        <title>Login | Qmova</title>
      </Head>
      

      {/* Left Panel - Visual */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-[#F4F7FC] items-center justify-center border-r border-slate-200 z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-sky-200/40 via-transparent to-transparent opacity-60"></div>
        <div className="absolute top-1/4 -left-20 w-96 h-96 bg-[#1D4ED8] rounded-full filter blur-[120px] opacity-20 animate-blob"></div>
        <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-indigo-600 rounded-full filter blur-[120px] opacity-20 animate-blob animation-delay-2000"></div>

        <div className="relative z-10 max-w-md p-8 lg:p-12">
          <div className="mb-8 lg:mb-12">
            <QmovaWordmark />
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight mb-6 leading-tight text-[#0B1221]">
            The End of the <br />
            <span className="serif-accent">Waiting Room.</span>
          </h2>
          <p className="text-lg text-[#475569] font-medium">
            Log in to manage your queues, configure digital signage, and orchestrate your customer flow.
          </p>
        </div>
      </div>

      {/* Right Panel - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-4 sm:p-8 relative z-10">
        <div className="w-full max-w-md qm-glass-card bg-white/90 p-6 sm:p-8 rounded-2xl relative">
          <div className="lg:hidden mb-6 flex justify-center">
             <QmovaWordmark />
          </div>
          
          {invitePreview && (
            <div className="mb-6 p-4 rounded-xl bg-sky-50 border border-sky-200 flex items-center gap-3 animate-in fade-in duration-300">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-black shrink-0">
                ★
              </div>
              <div className="text-left">
                <p className="text-xs text-sky-700 uppercase tracking-wider font-bold">Team Invitation Active</p>
                <p className="text-sm text-[#334155]">You are signing in to accept your invite to <strong className="text-[#0B1221]">{invitePreview.workspaceName}</strong> as <strong className="text-sky-700 uppercase">{invitePreview.role}</strong>.</p>
              </div>
            </div>
          )}

          <h1 className="text-3xl font-bold mb-2">Welcome Back</h1>
          <p className="text-[#475569] mb-8 font-medium">
            {step === 'credentials' ? 'Enter your credentials to access your dashboard.' : 'Enter the 6-digit verification code sent to your email.'}
          </p>

          {shownError && (
            <div role="alert" className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {shownError}
            </div>
          )}

          {step === 'sso' ? (
            <form onSubmit={handleSsoStart} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#334155] mb-2">Work Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#64748B]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 text-base sm:text-sm bg-white border border-slate-200 rounded-lg px-4 pl-10 text-[#0B1221] focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all font-medium"
                    placeholder="you@company.com"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-medium rounded-lg transition-colors disabled:opacity-70"
              >
                {loading ? 'Redirecting...' : 'Continue with SSO'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => { setStep('credentials'); setError(''); }}
                className="w-full text-sm text-[#475569] hover:text-[#0B1221] font-medium"
              >
                Back to password sign in
              </button>
            </form>
          ) : step === 'credentials' ? (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#334155] mb-2">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#64748B]" />
                  <input 
                    type="email" 
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 text-base sm:text-sm bg-white border border-slate-200 rounded-lg px-4 pl-10 text-[#0B1221] focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all font-medium"
                    placeholder="example@email.com"
                  />
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-[#334155] mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#64748B]" />
                  <input 
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 text-base sm:text-sm bg-white border border-slate-200 rounded-lg px-4 pl-10 pr-12 text-[#0B1221] focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all font-medium"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#334155] transition-colors focus:outline-none"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button type="button" onClick={() => router.push('/auth/forgot-password')} className="text-sm text-sky-700 hover:text-sky-700 font-medium">
                  Forgot password?
                </button>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full h-11 flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-medium rounded-lg transition-colors shadow-[0_0_20px_rgba(2,132,199,0.3)] disabled:opacity-70 mt-4"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-500">
              <div>
                <label className="block text-sm font-medium text-[#334155] mb-2">6-Digit Code</label>
                <div className="relative">
                  <CheckCircle className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#64748B]" />
                  <input 
                    type="text" 
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="w-full h-12 bg-white border border-slate-200 rounded-lg px-4 pl-10 text-[#0B1221] focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all text-center tracking-[0.5em] font-mono text-xl"
                    placeholder="000000"
                  />
                </div>
              </div>
              <button 
                type="submit" 
                disabled={loading || otp.length !== 6}
                className="w-full h-11 flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-medium rounded-lg transition-colors shadow-[0_0_20px_rgba(2,132,199,0.3)] disabled:opacity-70"
              >
                {loading ? 'Verifying...' : 'Verify & Log In'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
              
              {resendSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm text-center">
                  {resendSuccess}
                </div>
              )}
              <div className="flex items-center justify-between mt-4">
                <button 
                  type="button" 
                  disabled={resending}
                  onClick={handleResendOtp}
                  className="text-sm text-sky-700 hover:text-sky-700 disabled:opacity-50 font-medium"
                >
                  {resending ? 'Sending...' : 'Resend OTP Code'}
                </button>
                <button 
                  type="button" 
                  onClick={() => { setStep('credentials'); setResendSuccess(''); }}
                  className="text-sm text-[#475569] hover:text-[#0B1221] font-medium"
                >
                  Back to Password
                </button>
              </div>
            </form>
          )}

          {step === 'credentials' && (
            <>
              <div className="mt-8 relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-white text-[#64748B]">Or continue with</span>
                </div>
              </div>

              <div className="mt-8">
                <a 
                  href={`${getBackendUrl()}/auth/google?intent=login`}
                  className="w-full h-11 flex items-center justify-center gap-3 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors font-medium text-[#334155]"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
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
                  className="mt-3 w-full h-11 flex items-center justify-center gap-3 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors font-medium text-[#334155]"
                >
                  <Lock className="w-5 h-5" />
                  Continue with SSO
                </button>
              </div>
            </>
          )}

          <p className="mt-8 text-center text-sm text-[#475569]">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="text-[#0B1221] hover:text-sky-700 hover:underline font-medium transition-colors">
              Start free trial
            </Link>
          </p>
          <p className="mt-4 text-center text-xs text-[#64748B]">
            <Link href="/privacy" className="hover:text-[#0B1221]">Privacy</Link>
            {' · '}
            <Link href="/terms" className="hover:text-[#0B1221]">Terms</Link>
            {' · '}
            <Link href="/contact" className="hover:text-[#0B1221]">Help</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
