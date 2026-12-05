import React from 'react';
import { motion } from 'framer-motion';
import { Button, ChoiceCard, Notice } from '@/components/ui';

interface LocationStepProps {
  tenant: AnyFixMe;
  selectedLocationId: string | null;
  setSelectedLocationId: (id: string) => void;
  onNext: (e: React.FormEvent) => void;
  errorMsg: string;
  primaryColor: string;
}

export const LocationStep: React.FC<LocationStepProps> = ({
  tenant,
  selectedLocationId,
  setSelectedLocationId,
  onNext,
  errorMsg,
  primaryColor,
}) => {
  return (
    <motion.div
      key="step1"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="flex-1 space-y-6"
    >
      <div className="mb-8 text-center">
        <h1 className="mb-2 text-headline-md font-extrabold tracking-tight">Welcome to {tenant.name}</h1>
        <p className="text-body-lg text-on-surface-variant">Choose a location</p>
      </div>

      <form onSubmit={onNext} className="space-y-6">
        <fieldset className="space-y-3">
          <legend className="sr-only">Location</legend>
          {tenant?.locations?.map((loc: AnyFixMe) => (
            <ChoiceCard
              key={loc.id}
              type="radio"
              name="location"
              checked={selectedLocationId === loc.id}
              onChange={() => setSelectedLocationId(loc.id)}
              accentColor={primaryColor}
            >
              <p className="text-body-lg font-bold">{loc.name}</p>
              {(loc.address || loc.city) && (
                <p className="mt-0.5 text-body-md text-on-surface-variant">
                  {[loc.address, loc.city].filter(Boolean).join(', ')}
                </p>
              )}
            </ChoiceCard>
          ))}
        </fieldset>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <Button
          type="submit"
          size="lg"
          block
          disabled={!selectedLocationId}
          style={{ backgroundColor: primaryColor }}
        >
          Continue
        </Button>
      </form>
    </motion.div>
  );
};
