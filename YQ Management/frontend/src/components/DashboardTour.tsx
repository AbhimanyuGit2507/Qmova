import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useRouter } from 'next/router';
import { canAccessPath } from '../lib/navigation';
import { useAuth } from './AuthContext';
import { Button } from './ui';

interface Step {
  elementId: string;
  title: string;
  description: string;
  route: string;
}

const STEPS: Step[] = [
  {
    elementId: 'tour-live-board-nav',
    title: 'Your Service Desk',
    description: 'See who is booked, waiting and being served, and call the next customer.',
    route: '/dashboard/service-desk',
  },
  {
    elementId: 'tour-services-nav',
    title: 'Set up what you offer',
    description: 'Add services with their price, visit flow and booking page in one place.',
    route: '/dashboard/services',
  },
  {
    elementId: 'tour-settings-nav',
    title: 'Connect WhatsApp',
    description:
      'Connect your WhatsApp channel in Settings so customers receive live turn updates.',
    route: '/dashboard/settings/integrations',
  },
];

export function DashboardTour({ canStart = true }: { canStart?: boolean }) {
  const [currentStep, setCurrentStep] = useState(() => {
    if (typeof window === 'undefined') return 0;
    return parseInt(sessionStorage.getItem('yq_tour_step') || '0', 10) || 0;
  });
  const [closed, setClosed] = useState(
    () => typeof window === 'undefined' || Boolean(localStorage.getItem('yq_has_seen_tour')),
  );
  const router = useRouter();
  const { user } = useAuth();
  // Only the parts this person can open, and only from a page the tour is about.
  const steps = STEPS.filter((s) => canAccessPath(user, s.route));
  const onTourPage = steps.some((s) => s.route === router.pathname);
  const isOpen = canStart && !closed && Boolean(user) && onTourPage;

  const targetId = steps[currentStep]?.elementId;
  useEffect(() => {
    if (!isOpen || !targetId) return;

    const timer = setTimeout(() => {
      const element = document.getElementById(targetId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [targetId, isOpen, router.pathname]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      const next = currentStep + 1;
      setCurrentStep(next);
      sessionStorage.setItem('yq_tour_step', next.toString());
      const nextStep = steps[next];
      if (nextStep?.route && router.pathname !== nextStep.route) {
        router.push(nextStep.route);
      }
    } else {
      handleClose();
    }
  };

  const handleClose = () => {
    setClosed(true);
    localStorage.setItem('yq_has_seen_tour', 'true');
    sessionStorage.removeItem('yq_tour_step');
  };

  if (!isOpen) return null;

  const step = steps[currentStep];
  if (!step) return null;

  // Below dialogs, and away from the bottom-right corner where forms keep Save.
  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-end p-2 sm:bottom-5 sm:left-5 sm:right-auto sm:top-auto md:left-[248px]">
      <div className="pointer-events-auto w-full max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-on-surface">{step.title}</h3>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tabular-nums text-on-surface-variant">
              {currentStep + 1}/{steps.length}
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close tour"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-on-surface-variant">{step.description}</p>
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleClose}>
            Skip
          </Button>
          <Button type="button" size="sm" onClick={handleNext}>
            {currentStep < steps.length - 1 ? 'Next' : 'Got it'}
          </Button>
        </div>
      </div>
    </div>
  );
}
