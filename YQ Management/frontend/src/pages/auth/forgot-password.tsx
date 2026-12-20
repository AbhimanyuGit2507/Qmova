import React, { useState } from 'react';
import AuthSplitShell from '../../components/auth/AuthSplitShell';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight, Mail, CheckCircle2, Lock, Eye, EyeOff } from 'lucide-react';
import { fetchApi } from '../../lib/api';

export default function ForgotPassword() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'otp' | 'password'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resending, setResending] = useState(false);

  const handleResendOtp = async () => {
    setResending(true);
    setError('');
    setSuccessMsg('');
    try {
      await fetchApi('/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'reset' }),
      });
      setSuccessMsg('A new verification code has been sent to your email.');
    } catch (err: AnyFixMe) {
      setError(err.message || 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      await fetchApi('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      setStep('otp');
    } catch (err: AnyFixMe) {
      setError(err.message || 'Failed to request password reset');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    // Move to password step locally; actual verification happens when submitting new password
    setStep('password');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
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
      await fetchApi('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, otp, password })
      });
      setSuccessMsg('Password reset successfully. Redirecting to login...');
      setTimeout(() => router.push('/login'), 2000);
    } catch (err: AnyFixMe) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      title="Forgot Password | Qmova"
      imageSrc="/media/auth/reception-crop.webp"
      imageAlt="Serene dusk architectural reception atrium with warm amber light"
      eyebrow="Account Recovery"
      headline="Regain access"
      accentWord="securely."
      subline="Verify your email with a one-time code, set a fresh password, and return straight to your Service Desk."
    >
      <h1
        className="text-[34px] leading-[1.08] tracking-[-0.02em] text-[var(--ink)] mb-1.5"
        style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
      >
        Reset password
      </h1>
      <p className="text-sm text-[var(--ink-soft)] mb-6">
        {step === 'email' && 'Enter your email address to receive a 6-digit verification code.'}
        {step === 'otp' && "We've sent a 6-digit code to your email. Enter it below."}
        {step === 'password' && 'Create a new, strong password for your account.'}
      </p>

      {error && (
        <div role="alert" className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex flex-col gap-1.5">
          <p>{error}</p>
          {error.includes('No account found') && (
            <Link href="/register" className="text-[#9A6000] font-semibold hover:underline">
              Create a new account instead?
            </Link>
          )}
        </div>
      )}

      {successMsg && (
        <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {successMsg}
        </div>
      )}

      {step === 'email' && (
        <form onSubmit={handleRequestReset} className="space-y-4">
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
          <button type="submit" disabled={loading} className="qa-btn-primary mt-3">
            {loading ? 'Sending...' : 'Send Verification Code'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      )}

      {step === 'otp' && (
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
          <button type="submit" disabled={loading || otp.length !== 6} className="qa-btn-primary">
            Continue
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={resending}
              onClick={handleResendOtp}
              className="text-xs text-[#9A6000] hover:text-[var(--ink)] disabled:opacity-50 font-semibold cursor-pointer"
            >
              {resending ? 'Sending...' : 'Resend OTP Code'}
            </button>
            <button
              type="button"
              onClick={() => { setStep('email'); setSuccessMsg(''); }}
              className="text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] font-medium cursor-pointer"
            >
              Change Email
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">New Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="qa-input pl-10 pr-11"
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-mute)] hover:text-[var(--ink)] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">Confirm New Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ink-mute)]" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="qa-input pl-10 pr-11"
                placeholder="Confirm your new password"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-mute)] hover:text-[var(--ink)] cursor-pointer"
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading || password.length < 8} className="qa-btn-primary mt-3">
            {loading ? 'Resetting...' : 'Reset Password'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setStep('otp')}
            className="w-full text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] font-medium cursor-pointer"
          >
            Back to OTP
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-[var(--ink-soft)]">
        Remember your password?{' '}
        <Link href="/login" className="text-[var(--ink)] hover:text-[#9A6000] font-semibold">
          Log in
        </Link>
      </p>
    </AuthSplitShell>
  );
}
