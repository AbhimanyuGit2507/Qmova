import React, { useEffect, useState } from 'react';
import {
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
  Crown,
} from 'lucide-react';
import Link from 'next/link';
import Confetti from 'react-confetti';
import { usePlan } from '../hooks/usePlan';
import { planWelcomeStorageKey } from '../lib/onboarding-queue';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Notice,
} from '@/components/ui';

const FEATURE_DISPLAY: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; label: string }
> = {
  whatsappNotifications: { icon: MessageSquare, label: 'WhatsApp Notifications' },
  whatsappChat: { icon: MessageSquare, label: 'WhatsApp Live Chat' },
  whatsappChatbot: { icon: Zap, label: 'AI WhatsApp Chatbot' },
  customBranding: { icon: Palette, label: 'Custom Branding' },
  multiLocation: { icon: MapPin, label: 'Multi-Location Hub' },
  advancedAnalytics: { icon: BarChart3, label: 'Advanced Analytics' },
  appointmentsModule: { icon: Calendar, label: 'Appointments & Booking' },
  apiAccess: { icon: Webhook, label: 'API & Webhooks' },
  textToSpeech: { icon: Globe, label: 'TV Text-to-Speech' },
};

/**
 * Plan welcome dialog mounted by AdminLayout's onboarding queue.
 */
export function PlanWelcomeModal({ onDismiss }: { onDismiss?: () => void }) {
  const plan = usePlan();
  const [windowDimensions, setWindowDimensions] = useState({ width: 1200, height: 800 });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setWindowDimensions({ width: window.innerWidth, height: window.innerHeight });
      const handleResize = () =>
        setWindowDimensions({ width: window.innerWidth, height: window.innerHeight });
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);

  const dismiss = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(planWelcomeStorageKey(plan.planName, plan.status), '1');
    }
    if (onDismiss) onDismiss();
  };

  const displayPlan = plan.isTrialActive ? 'Free Trial' : plan.planName || 'Starter';

  const enabledFeatures = Object.entries(plan.features)
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => key)
    .filter((key) => key in FEATURE_DISPLAY);

  return (
    <>
      <Confetti
        width={windowDimensions.width}
        height={windowDimensions.height}
        recycle={false}
        numberOfPieces={220}
        gravity={0.16}
        colors={['#1571FF', '#10B981', '#F59E0B', '#64748B']}
        style={{ zIndex: 100000, pointerEvents: 'none', position: 'fixed', inset: 0 }}
      />

      <Dialog open onOpenChange={(open) => !open && dismiss()} size="lg" flush>
        <DialogHeader onClose={dismiss}>
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-info-soft text-primary">
              {plan.isTrialActive ? (
                <Rocket className="size-5" />
              ) : (
                <Crown className="size-5 text-warning" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <DialogTitle>{displayPlan} Plan Active</DialogTitle>
                <Badge tone="success" size="sm">
                  {plan.isTrialActive ? '14-Day Trial' : 'Active'}
                </Badge>
              </div>
              <DialogDescription>
                {plan.isTrialActive
                  ? `You have ${plan.trialDaysLeft} day${plan.trialDaysLeft !== 1 ? 's' : ''} of complimentary access to explore Qmova.`
                  : 'Your workspace plan limits and automation features are ready to use.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-wider text-outline">
              Unlocked Capabilities
            </span>
            <span className="font-mono text-on-surface-variant">
              {enabledFeatures.length} enabled
            </span>
          </div>

          {enabledFeatures.length > 0 ? (
            <div className="grid max-h-64 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {enabledFeatures.map((key) => {
                const def = FEATURE_DISPLAY[key];
                const Icon = def.icon;
                return (
                  <div
                    key={key}
                    className="flex items-center gap-3 rounded-xl border border-border bg-surface-container-low/50 p-3"
                  >
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-on-surface">{def.label}</p>
                      <p className="flex items-center gap-1 text-[11px] text-success">
                        <CheckCircle2 className="size-3" /> Active
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Notice tone="info" icon={<Sparkles />}>
              Full access active — explore live queues, appointments, WhatsApp updates, and AI Copilot.
            </Notice>
          )}

          <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
            <Shield className="size-3.5 text-success shrink-0" />
            Encrypted workspace billing with zero interruption to active visitor queues.
          </p>
        </DialogBody>

        <DialogFooter>
          <Link href="/dashboard/settings/billing" onClick={dismiss}>
            <Button type="button" variant="outline" size="sm">
              Manage Plan
              <ArrowRight className="size-3.5" />
            </Button>
          </Link>
          <Button type="button" size="sm" onClick={dismiss}>
            <Rocket className="size-3.5" />
            Get Started
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
