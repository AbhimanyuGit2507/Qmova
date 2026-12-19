import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useAuth } from '../components/AuthContext';
import { fetchApi } from '../lib/api';
import { Loader2, ArrowRight, Check, AlertCircle } from 'lucide-react';
import { Logo } from '../components/Logo';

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
    if (inviteCode) {
      const trimmed = inviteCode;
      localStorage.setItem('qmova_invite_code', trimmed);
      document.cookie = `qmova_invite_code=${trimmed}; path=/; max-age=86400; SameSite=Lax`;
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
        body: JSON.stringify({ onboardingCompleted: true })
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
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-on-surface">
        <div className="flex w-full max-w-[290px] flex-col items-center gap-4 rounded-2xl border border-border bg-card px-7 py-6 text-center shadow-xs">
          <Logo width={126} height={20} href="" />
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-xs font-medium text-on-surface-variant">Checking invitation...</p>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-4 text-on-surface">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-10 text-center shadow-xs">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success">
            <Check className="h-8 w-8" />
          </div>
          <h1 className="mb-3 text-3xl font-bold text-on-surface">Welcome to {workspaceName}!</h1>
          <p className="font-medium text-on-surface-variant">Redirecting to your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-canvas p-4 text-on-surface">
        <Head><title>Join Workspace | Qmova</title></Head>

        <div className="z-10 w-full max-w-md">
          <div className="mb-8 text-center">
            <div className="mb-6 flex justify-center">
              <Logo width={150} height={24} href="/" />
            </div>
            <h1 className="mb-2 text-3xl font-bold text-on-surface">Join Workspace</h1>
            <p className="font-medium text-on-surface-variant">Sign in or create an account to join</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-8 shadow-xs">
            <p className="mb-6 text-center text-sm font-medium text-on-surface-variant">You need an account to join this workspace.</p>
            <div className="space-y-3">
              <button onClick={() => router.push(`/login?inviteCode=${inviteCode}`)} className="h-11 w-full cursor-pointer rounded-lg bg-primary font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                Sign In
              </button>
              <button onClick={() => router.push(`/register?inviteCode=${inviteCode}`)} className="h-11 w-full cursor-pointer rounded-lg border border-border bg-surface-container-low font-medium text-on-surface transition-colors hover:bg-surface-container">
                Create Account
              </button>
            </div>
            {inviteCode && (
              <div className="mt-6 rounded-xl border border-border bg-surface-container-low p-4 text-center">
                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-outline">Invitation Code</p>
                <p className="font-mono text-lg font-bold tracking-widest text-primary">{inviteCode}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-canvas p-4 text-on-surface">
      <Head><title>Join Workspace | Qmova</title></Head>

      <div className="z-10 w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-6 flex justify-center">
            <Logo width={150} height={24} href="/" />
          </div>
          <h1 className="mb-2 text-3xl font-bold text-on-surface">Join Workspace</h1>
          <p className="font-medium text-on-surface-variant">Enter the invitation code to join</p>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft p-4 text-danger">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm">{error}</p>
              <button
                onClick={handleJoin}
                disabled={status === 'joining'}
                className="mt-3 text-sm font-medium underline hover:opacity-80 disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card p-8 shadow-xs">
          <form onSubmit={(e) => { e.preventDefault(); handleJoin(); }} className="space-y-6">
            <div>
              <label className="mb-2 block text-sm font-medium text-on-surface">Invitation Code</label>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                className="h-12 w-full rounded-lg border border-border bg-surface-container-lowest px-4 text-center font-mono text-lg tracking-wider text-on-surface outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                placeholder="ABC123XY"
                maxLength={12}
              />
            </div>
            <button
              type="submit"
              disabled={status === 'joining' || !inviteCode}
              className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {status === 'joining' && <Loader2 className="h-5 w-5 animate-spin" />}
              {status === 'joining' ? 'Joining...' : 'Join Workspace'}
              {status !== 'joining' && <ArrowRight className="h-5 w-5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}