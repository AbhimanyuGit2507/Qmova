import React from 'react';
import { motion } from 'framer-motion';
import PhoneInput from 'react-phone-number-input';
import { Minus, Plus } from 'lucide-react';
import { Button, Field, Input, Notice } from '@/components/ui';

interface ContactStepProps {
  name: string;
  setName: (name: string) => void;
  phone: string;
  setPhone: (phone: string) => void;
  email?: string;
  setEmail?: (email: string) => void;
  accompanyingGuests?: number;
  setAccompanyingGuests?: (num: number) => void;
  showGuestCount?: boolean;
  defaultCountry: AnyFixMe;
  errorMsg: string;
  primaryColor: string;
  onNext: (e: React.FormEvent) => void;
  onBack: () => void;
}

export const ContactStep: React.FC<ContactStepProps> = ({
  name,
  setName,
  phone,
  setPhone,
  email,
  setEmail,
  accompanyingGuests,
  setAccompanyingGuests,
  showGuestCount,
  defaultCountry,
  errorMsg,
  primaryColor,
  onNext,
  onBack,
}) => {
  const guests = accompanyingGuests || 0;

  return (
    <motion.div
      key="step35"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="flex-1 space-y-6"
    >
      <div className="mb-8 text-center">
        <h2 className="mb-2 text-headline-md font-extrabold tracking-tight">Your details</h2>
        <p className="text-body-lg text-on-surface-variant">Who is this booking for?</p>
      </div>

      <form onSubmit={onNext} className="space-y-6">
        <div className="space-y-5">
          <Field label="Your name" required>
            <Input
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Smith"
              className="h-12"
            />
          </Field>

          <Field
            label="Email"
            hint="We email your ticket, calendar invite, receipts and turn updates here."
          >
            <Input
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email || ''}
              onChange={(e) => setEmail?.(e.target.value)}
              placeholder="jane@example.com"
              className="h-12"
            />
          </Field>

          <Field
            label="WhatsApp number"
            hint="Give a WhatsApp number, an email, or both, so we can send your ticket and queue alerts."
          >
            <PhoneInput
              international
              defaultCountry={defaultCountry}
              value={phone}
              onChange={(v: AnyFixMe) => setPhone(v)}
              className="PhoneInput"
            />
          </Field>

          {showGuestCount && (
            <div role="group" aria-labelledby="guest-count-label" className="flex flex-col gap-1.5">
              <span id="guest-count-label" className="text-sm font-medium text-on-surface">
                Additional meals / guests
              </span>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-lg"
                  aria-label="One fewer"
                  disabled={guests === 0}
                  onClick={() => setAccompanyingGuests?.(Math.max(0, guests - 1))}
                >
                  <Minus aria-hidden />
                </Button>
                <output aria-live="polite" className="w-12 text-center text-headline-sm font-bold">
                  {guests}
                </output>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-lg"
                  aria-label="One more"
                  onClick={() => setAccompanyingGuests?.(guests + 1)}
                >
                  <Plus aria-hidden />
                </Button>
              </div>
              <p className="text-xs text-on-surface-variant">How many additional people or plates are needed.</p>
            </div>
          )}
        </div>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <div className="flex gap-3">
          <Button type="button" variant="secondary" size="lg" className="w-1/3" onClick={onBack}>
            Back
          </Button>
          <Button type="submit" size="lg" className="flex-1" style={{ backgroundColor: primaryColor }}>
            Continue
          </Button>
        </div>
      </form>
    </motion.div>
  );
};
