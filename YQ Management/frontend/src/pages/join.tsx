import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '../components/AuthContext';
import { fetchApi } from '../lib/api';
import { Loader2, ArrowRight, Check, AlertCircle } from 'lucide-react';
import { QmovaWordmark } from '@/components/landing/Navbar';

type JoinStatus = 'loading' | 'ready' | 'joining' | 'success' | 'error';

export default function JoinPage() {
  const router = useRouter();
  const { user, loading: authLoading, refetch } = useAuth();
  const [status, setStatus] = useState<JoinStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string>('');
  const rawCode = (router.query.code || router.query.inviteCode) as string | undefined;
  const queryCode = rawCode ? rawCode.trim().toUpperCase() : '';
  const [typedCode, setInviteCode] = useState<string | null>(null);
  // A typed code wins; otherwise the link's code (available after hydration).
  const inviteCode = typedCode ?? queryCode;

  useEffect(() => {
    const prev = document.body.dataset.siteSurface;
    document.body.dataset.siteSurface = 'marketing';
    return () => {
      if (prev) {
        document.body.dataset.siteSurface = prev;
      } else {
        delete document.body.dataset.siteSurface;
      }
    };
  }, []);

  useEffect(() => {
    if (inviteCode) {
      localStorage.setItem('qmova_invite_code', inviteCode);
      document.cookie = `qmova_invite_code=${inviteCode}; path=/; max-age=86400; SameSite=Lax`;
    }
  }, [inviteCode]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- auth state decides which screen shows
      setStatus('ready');
      return;
    }

    if (user.tenantId && !inviteCode) {
      router.replace('/dashboard');
      return;
    }

    // Never join on page load: a link must not change someone's team without a click.
    setStatus('ready');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading, inviteCode]);

  async function handleJoin() {
    if (!inviteCode) return;
    setStatus('joining');
    setError(null);

    try {
      const res = await fetchApi('/auth/join-with-invite', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      });
      await fetchApi('/auth/personal-settings', {
        method: 'PATCH',
        body: JSON.stringify({ onboardingCompleted: true }),
      });
      setWorkspaceName(res.workspace?.name || 'the workspace');
      setStatus('success');
      localStorage.removeItem('qmova_invite_code');
      document.cookie = 'qmova_invite_code=; path=/; max-age=0; SameSite=Lax';
      await refetch();
      setTimeout(() => router.push('/dashboard'), 1500);
    } catch (err: AnyFixMe) {
      setStatus('error');
      setError(err.message || 'Invalid or expired invitation code');
    }
  }

  if (status === 'loading' || authLoading) {
    return (
      <div className="qmova-landing flex min-h-dvh items-center justify-center bg-[var(--moon-50)] p-6 text-[var(--ink)]">
        <div className="flex w-full max-w-[300px] flex-col items-center gap-4 rounded-3xl border border-[var(--moon-200)] bg-white px-7 py-7 text-center shadow-[0_20px_50px_-24px_rgba(6,20,29,0.14)]">
          <QmovaWordmark tone="light" />
          <Loader2 className="size-6 animate-spin text-[var(--marigold-600)]" />
          <p className="text-[13px] font-medium text-[var(--ink-soft)]">Checking invitation...</p>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="qmova-landing flex min-h-dvh items-center justify-center bg-[var(--moon-50)] p-4 text-[var(--ink)]">
        <div className="w-full max-w-md rounded-3xl border border-[var(--moon-200)] bg-white p-10 text-center shadow-[0_20px_50px_-24px_rgba(6,20,29,0.14)]">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF8E8] border border-[#F5A623]/35 text-[#9A6000]">
            <Check className="h-8 w-8" />
          </div>
          <h1
            className="mb-3 text-4xl text-[var(--ink)]"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            Welcome to {workspaceName}!
          </h1>
          <p className="text-[15px] text-[var(--ink-soft)]">Redirecting to your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="qmova-landing relative flex min-h-dvh items-center justify-center overflow-x-hidden bg-[var(--moon-50)] p-4 text-[var(--ink)] selection:bg-[#F5A623]/30 selection:text-[#06141D]">
        <Head><title>Join Workspace | Qmova</title></Head>

        <div className="z-10 w-full max-w-[440px]">
          <div className="mb-8 text-center">
            <div className="mb-6 flex justify-center">
              <QmovaWordmark tone="light" />
            </div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-600)] mb-2">
              Team Invitation
            </p>
            <h1
              className="mb-2 text-4xl sm:text-[42px] leading-[1.08] text-[var(--ink)]"
              style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
            >
              Join your workspace
            </h1>
            <p className="text-[15px] text-[var(--ink-soft)]">Sign in or create an account to accept your invite</p>
          </div>
          <div className="rounded-3xl border border-[var(--moon-200)] bg-white p-8 shadow-[0_20px_50px_-24px_rgba(6,20,29,0.14)]">
            <p className="mb-6 text-center text-[14.5px] text-[var(--ink-soft)]">
              You need a Qmova account to join this workspace.
            </p>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => router.push(`/login?inviteCode=${inviteCode}`)}
                className="qa-btn-primary h-11 w-full cursor-pointer rounded-full font-semibold flex items-center justify-center gap-2"
              >
                Sign In
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => router.push(`/register?inviteCode=${inviteCode}`)}
                className="h-11 w-full cursor-pointer rounded-full border border-[var(--moon-200)] bg-[var(--moon-50)] font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--moon-100)]"
              >
                Create Account
              </button>
            </div>
            {inviteCode && (
              <div className="mt-6 rounded-2xl border border-[#F5A623]/30 bg-[#FFF8E8] p-4 text-center">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#9A6000]">
                  Invitation Code
                </p>
                <p className="font-mono text-lg font-bold tracking-[0.2em] text-[var(--night-950)]">
                  {inviteCode}
                </p>
              </div>
            )}
          </div>
          <p className="mt-6 text-center text-xs text-[var(--ink-mute)]">
            <Link href="/privacy" className="hover:text-[var(--ink)] transition-colors">Privacy</Link>
            {' · '}
            <Link href="/terms" className="hover:text-[var(--ink)] transition-colors">Terms</Link>
            {' · '}
            <Link href="/contact" className="hover:text-[var(--ink)] transition-colors">Help</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="qmova-landing relative flex min-h-dvh items-center justify-center overflow-x-hidden bg-[var(--moon-50)] p-4 text-[var(--ink)] selection:bg-[#F5A623]/30 selection:text-[#06141D]">
      <Head><title>Join Workspace | Qmova</title></Head>

      <div className="z-10 w-full max-w-[440px]">
        <div className="mb-8 text-center">
          <div className="mb-6 flex justify-center">
            <QmovaWordmark tone="light" />
          </div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[var(--marigold-600)] mb-2">
            Team Invitation
          </p>
          <h1
            className="mb-2 text-4xl sm:text-[42px] leading-[1.08] text-[var(--ink)]"
            style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
          >
            Join your workspace
          </h1>
          <p className="text-[15px] text-[var(--ink-soft)]">Enter the invitation code to join</p>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm">{error}</p>
              <button
                type="button"
                onClick={handleJoin}
                disabled={status === 'joining'}
                className="mt-2.5 text-sm font-semibold underline hover:opacity-80 disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-[var(--moon-200)] bg-white p-8 shadow-[0_20px_50px_-24px_rgba(6,20,29,0.14)]">
          <form onSubmit={(e) => { e.preventDefault(); handleJoin(); }} className="space-y-6">
            <div>
              <label className="mb-2 block text-[13px] font-semibold text-[var(--ink)]">Invitation Code</label>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                className="qa-input h-12 w-full rounded-xl px-4 text-center font-mono text-lg tracking-[0.18em]"
                placeholder="ABC123XY"
                maxLength={12}
              />
            </div>
            <button
              type="submit"
              disabled={status === 'joining' || !inviteCode}
              className="qa-btn-primary flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full font-semibold disabled:opacity-50"
            >
              {status === 'joining' && <Loader2 className="h-5 w-5 animate-spin" />}
              {status === 'joining' ? 'Joining...' : 'Join Workspace'}
              {status !== 'joining' && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
