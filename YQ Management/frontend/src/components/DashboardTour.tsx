import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useRouter } from 'next/router';
import { Button } from './ui';

interface Step {
  elementId: string;
  title: string;
  description: string;
  route: string;
}

const STEPS: Step[] = [
  {
    elementId: 'tour-queues-nav',
    title: 'Manage Your Queues',
    description: 'View active queues and create new ones from a unified overview.',
    route: '/dashboard/queues',
  },
  {
    elementId: 'tour-create-queue-btn',
    title: 'Create a Queue',
    description: 'Create a new queue or launch from templates tailored to your business.',
    route: '/dashboard/queues',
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
  const [currentStep, setCurrentStep] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const savedStep = sessionStorage.getItem('yq_tour_step');
    if (savedStep) {
      setCurrentStep(parseInt(savedStep, 10));
    }
  }, []);

  useEffect(() => {
    if (!canStart) return;
    const hasSeenTour = localStorage.getItem('yq_has_seen_tour');
    if (!hasSeenTour) {
      setIsOpen(true);
    }
  }, [canStart]);

  useEffect(() => {
    if (!isOpen) return;
    const step = STEPS[currentStep];
    if (!step) return;

    const timer = setTimeout(() => {
      const element = document.getElementById(step.elementId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [currentStep, isOpen, router.pathname]);

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      const next = currentStep + 1;
      setCurrentStep(next);
      sessionStorage.setItem('yq_tour_step', next.toString());
      const nextStep = STEPS[next];
      if (nextStep?.route && router.pathname !== nextStep.route) {
        router.push(nextStep.route);
      }
    } else {
      handleClose();
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    localStorage.setItem('yq_has_seen_tour', 'true');
    sessionStorage.removeItem('yq_tour_step');
  };

  if (!isOpen) return null;

  const step = STEPS[currentStep];
  if (!step) return null;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[90] flex items-end justify-end p-2">
      <div className="pointer-events-auto w-full max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-on-surface">{step.title}</h3>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tabular-nums text-on-surface-variant">
              {currentStep + 1}/{STEPS.length}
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
            {currentStep < STEPS.length - 1 ? 'Next' : 'Got it'}
          </Button>
        </div>
      </div>
    </div>
  );
}
