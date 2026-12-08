import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  LayoutDashboard,
  Settings,
  Sparkles,
  UserPlus,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    id: 1,
    title: 'Welcome to Qmova',
    subtitle: 'Set up your workspace and streamline customer flow.',
    icon: Sparkles,
    content: (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-on-surface-variant">
          Your workspace is provisioned and ready to modernize waitlists, bookings, and counter
          operations.
        </p>
        <div className="rounded-xl border border-primary/20 bg-info-soft p-4 text-left">
          <h4 className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-on-surface">
            <Zap className="size-4 text-primary" />
            The Magic of Digital Queues
          </h4>
          <p className="text-xs leading-relaxed text-on-surface-variant">
            Qmova replaces crowded waiting rooms with live digital check-ins. Customers wait from
            anywhere, track their turn on their phones, and get notified when it is their turn.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 2,
    title: 'The Service Desk',
    subtitle: 'Real-time operational queue and ticket orchestration.',
    icon: LayoutDashboard,
    content: (
      <div className="space-y-3 text-left">
        <p className="text-sm leading-relaxed text-on-surface-variant">
          The Service Desk is your daily operations center where front-desk and service staff spend
          most of their day.
        </p>
        <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
            <UserPlus className="size-3.5" />
          </div>
          <div>
            <strong className="block font-semibold text-on-surface">Add Walk-ins</strong>
            <span className="text-on-surface-variant">
              Quickly register walk-in guests directly into active queues.
            </span>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-info-soft text-xs font-semibold text-primary">
            2
          </div>
          <div>
            <strong className="block font-semibold text-on-surface">Call &amp; Serve</strong>
            <span className="text-on-surface-variant">
              Advance tickets cleanly across Waiting → Serving → Completed.
            </span>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 3,
    title: 'Customize Everything',
    subtitle: 'Tailor branding, services, and automations.',
    icon: Settings,
    content: (
      <div className="space-y-3 text-left">
        <p className="text-sm leading-relaxed text-on-surface-variant">
          Configure branches, intake forms, and messaging rules inside Settings.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface-container-low p-3.5">
            <h5 className="mb-1 text-xs font-semibold text-on-surface">Customer Experience</h5>
            <p className="text-xs text-on-surface-variant">
              Upload your logo, pick brand colors, and configure check-in prompts.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-container-low p-3.5">
            <h5 className="mb-1 text-xs font-semibold text-on-surface">Operations</h5>
            <p className="text-xs text-on-surface-variant">
              Manage locations, configure services, and connect queues.
            </p>
          </div>
        </div>
      </div>
    ),
  },
];

export function WelcomeModal({ isOpen, onClose }: WelcomeModalProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const step = STEPS[currentStep];
  const StepIcon = step.icon;

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <StepIcon className="size-5" />
          </div>
          <div>
            <DialogTitle>{step.title}</DialogTitle>
            <DialogDescription>{step.subtitle}</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody>{step.content}</DialogBody>

      <DialogFooter className="items-center justify-between">
        <div className="flex items-center gap-1.5">
          {STEPS.map((s, idx) => (
            <div
              key={s.id}
              className={cn(
                'h-1.5 rounded-full transition-all',
                idx === currentStep ? 'w-6 bg-primary' : 'w-2 bg-surface-container-highest',
              )}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          {currentStep > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={handlePrev}>
              <ArrowLeft className="size-3.5" /> Back
            </Button>
          )}
          <Button type="button" size="sm" onClick={handleNext}>
            {currentStep === STEPS.length - 1 ? 'Get Started' : 'Next'}
            {currentStep < STEPS.length - 1 && <ArrowRight className="size-3.5" />}
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  );
}
