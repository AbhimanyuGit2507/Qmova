import React, { useEffect, useState } from 'react';
import {
  X,
  Zap,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Shield,
  Globe,
  MessageSquare,
  BarChart3,
  Palette,
  Webhook,
  Calendar,
  MapPin,
  Rocket,
} from 'lucide-react';
import Link from 'next/link';
import Confetti from 'react-confetti';
import { usePlan } from '../hooks/usePlan';
import { useAuth } from './AuthContext';

// Maps a PlanFeatures key → display info shown in the welcome modal
const FEATURE_DISPLAY: Record<string, { icon: React.FC<any>; label: string; color: string; bgColor: string; borderColor: string }> = {
  whatsappNotifications: { icon: MessageSquare, label: 'WhatsApp Notifications', color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', borderColor: 'border-emerald-500/30' },
  whatsappChat:          { icon: MessageSquare, label: 'WhatsApp Live Chat',      color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', borderColor: 'border-emerald-500/30' },
  whatsappChatbot:       { icon: Zap,           label: 'AI WhatsApp Chatbot',     color: 'text-violet-400',  bgColor: 'bg-violet-500/10',  borderColor: 'border-violet-500/30' },
  customBranding:        { icon: Palette,       label: 'Custom Branding',         color: 'text-purple-400',  bgColor: 'bg-purple-500/10',  borderColor: 'border-purple-500/30' },
  multiLocation:         { icon: MapPin,        label: 'Multi-Location Hub',      color: 'text-sky-400',     bgColor: 'bg-sky-500/10',     borderColor: 'border-sky-500/30' },
  advancedAnalytics:     { icon: BarChart3,     label: 'Advanced Analytics',      color: 'text-cyan-400',    bgColor: 'bg-cyan-500/10',    borderColor: 'border-cyan-500/30' },
  appointmentsModule:    { icon: Calendar,      label: 'Appointments & Booking',  color: 'text-rose-400',    bgColor: 'bg-rose-500/10',    borderColor: 'border-rose-500/30' },
  apiAccess:             { icon: Webhook,       label: 'API & Webhooks',          color: 'text-amber-400',   bgColor: 'bg-amber-500/10',   borderColor: 'border-amber-500/30' },
  textToSpeech:          { icon: Globe,         label: 'TV Text-to-Speech',       color: 'text-blue-400',    bgColor: 'bg-blue-500/10',    borderColor: 'border-blue-500/30' },
};

const PLAN_EMOJI: Record<string, string> = {
  trial:      '🚀',
  free:       '⚡',
  standard:   '✨',
  pro:        '💎',
  enterprise: '👑',
};

function getWelcomeStorageKey(subscriptionId: string | null | undefined, planName: string | null) {
  return `plan_welcomed_${subscriptionId || 'none'}_${planName || 'free'}`;
}

export function PlanWelcomeModal({ onDismiss }: { onDismiss?: () => void }) {
  const plan = usePlan();
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [storageKey, setStorageKey] = useState('');
  const [windowDimensions, setWindowDimensions] = useState({ width: 1200, height: 800 });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setWindowDimensions({ width: window.innerWidth, height: window.innerHeight });
      const handleResize = () => setWindowDimensions({ width: window.innerWidth, height: window.innerHeight });
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);

  if (user && !['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(user.role)) {
    return null;
  }

  useEffect(() => {
    if (plan.isLoading) return;
    if (!plan.planName && !plan.isTrialActive) {
      if (onDismiss) onDismiss();
      return;
    }

    const key = getWelcomeStorageKey(null, `${plan.planName}_${plan.status}`);
    setStorageKey(key);

    if (typeof window === 'undefined') return;
    const seen = localStorage.getItem(key);
    if (!seen) {
      setVisible(true);
    } else {
      if (onDismiss) onDismiss();
    }
  }, [plan.isLoading, plan.planName, plan.status, plan.isTrialActive]);

  const dismiss = () => {
    if (storageKey) localStorage.setItem(storageKey, '1');
    setVisible(false);
    if (onDismiss) onDismiss();
  };

  if (!visible) return null;

  const tier = plan.planTier || (plan.isTrialActive ? 'trial' : 'free');
  const emoji = PLAN_EMOJI[tier] || '✨';
  const displayPlan = plan.isTrialActive ? 'Free Trial' : (plan.planName || 'Starter');

  // Enabled features to show
  const enabledFeatures = Object.entries(plan.features)
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => key)
    .filter((key) => key in FEATURE_DISPLAY);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-300"
      onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }}
    >
      {/* ── CELEBRATION CONFETTI BURST ── */}
      <Confetti
        width={windowDimensions.width}
        height={windowDimensions.height}
        recycle={false}
        numberOfPieces={300}
        gravity={0.16}
        colors={['#0284C7', '#38BDF8', '#6366F1', '#A855F7', '#10B981', '#F59E0B']}
        style={{ zIndex: 100000, pointerEvents: 'none' }}
      />

      <div className="relative bg-[#111115] text-zinc-100 rounded-3xl shadow-[0_0_80px_-10px_rgba(99,102,241,0.4)] border border-indigo-500/20 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-300">
        
        {/* Close Button */}
        <button
          onClick={dismiss}
          className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all text-zinc-300 hover:text-white z-20 cursor-pointer shadow-md"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>

        {/* ── VIBRANT HERO CELEBRATION HEADER ── */}
        <div className="relative p-7 sm:p-8 pb-6 bg-gradient-to-br from-indigo-950/70 via-[#181824] to-[#111115] border-b border-indigo-500/20 overflow-hidden">
          {/* Ambient Glowing Orbs */}
          <div className="absolute -top-12 -right-12 w-48 h-48 bg-gradient-to-br from-sky-500 via-indigo-600 to-purple-600 rounded-full blur-3xl opacity-35 pointer-events-none" />
          <div className="absolute -bottom-10 left-10 w-36 h-36 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10">
            {/* Celebratory Pill */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-bold uppercase tracking-wider mb-3.5 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
              <span>{plan.isTrialActive ? '14-Day Full Access Active' : 'Subscription Active'}</span>
            </div>

            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 via-sky-500 to-purple-600 p-0.5 shadow-lg shadow-indigo-500/30 shrink-0">
                <div className="w-full h-full rounded-[14px] bg-[#121218] flex items-center justify-center text-3xl">
                  {emoji}
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold text-indigo-400 uppercase tracking-widest mb-0.5">
                  {plan.isTrialActive ? "You're exploring" : 'Welcome to'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white truncate">
                  {displayPlan} Plan
                </h2>
              </div>
            </div>

            <p className="text-zinc-300 text-xs sm:text-sm leading-relaxed mt-3.5">
              {plan.isTrialActive
                ? `You have ${plan.trialDaysLeft} day${plan.trialDaysLeft !== 1 ? 's' : ''} of complimentary full access to all high-throughput capabilities. Here's everything ready to use:`
                : "Your workspace has been elevated! All operational limits, team collaboration, and intelligence tools are unlocked."}
            </p>
          </div>
        </div>

        {/* ── FEATURE SHOWCASE ── */}
        <div className="p-7 sm:p-8 pt-5">
          <div className="flex items-center justify-between mb-3.5">
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
              Included Superpowers
            </p>
            <span className="text-[11px] font-mono text-indigo-400 font-semibold">
              {enabledFeatures.length} unlocked features
            </span>
          </div>
          
          {enabledFeatures.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-6 max-h-[260px] overflow-y-auto pr-1">
              {enabledFeatures.map((key) => {
                const def = FEATURE_DISPLAY[key];
                const Icon = def.icon;
                
                return (
                  <div
                    key={key}
                    className={`flex items-center gap-3 p-3 rounded-2xl bg-[#181820]/80 border ${def.borderColor} hover:bg-[#20202c] transition-all group shadow-sm`}
                  >
                    <div className={`w-8 h-8 rounded-xl ${def.bgColor} flex items-center justify-center shrink-0 border border-white/10 shadow-xs group-hover:scale-105 transition-transform`}>
                      <Icon className={`w-4 h-4 ${def.color}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold text-zinc-200 group-hover:text-white transition-colors block truncate">
                        {def.label}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5" /> Active
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mb-6 p-4 bg-gradient-to-r from-indigo-500/10 to-sky-500/10 rounded-2xl border border-indigo-500/30 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-indigo-200 leading-relaxed">
                Full access active! Explore queues, live appointments, WhatsApp notifications, custom branding, and real-time AI copilot.
              </p>
            </div>
          )}

          {/* Security & Terms reassurance */}
          <div className="flex items-center gap-2 mb-6 text-xs text-zinc-400">
            <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Bank-grade encryption. No disruption to your active customers. Cancel anytime.</span>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              onClick={dismiss}
              className="w-full sm:flex-1 bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 hover:from-sky-400 hover:via-indigo-500 hover:to-purple-500 text-white font-bold py-3.5 px-6 rounded-2xl transition-all shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 group cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
            >
              <Rocket className="w-4 h-4 group-hover:-translate-y-0.5 transition-transform" />
              <span>Get Started</span>
            </button>
            <Link
              href="/dashboard/settings/billing"
              onClick={dismiss}
              className="w-full sm:w-auto bg-[#1a1a24] hover:bg-[#232332] text-zinc-300 hover:text-white font-semibold py-3.5 px-5 rounded-2xl transition-colors flex items-center justify-center gap-2 border border-zinc-700/60 text-xs"
            >
              <span>Manage Plan</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
