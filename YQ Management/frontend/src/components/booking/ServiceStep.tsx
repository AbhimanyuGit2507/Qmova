import React from 'react';
import { motion } from 'framer-motion';
import { Badge, Button, ChoiceCard, EmptyState, Notice } from '@/components/ui';

interface ServiceStepProps {
  services: AnyFixMe[];
  tenant: AnyFixMe;
  selectedLocationId: string | null;
  selectedServiceIds: string[];
  toggleService: (serviceId: string) => void;
  onNext: (e: React.FormEvent) => void;
  errorMsg: string;
  primaryColor: string;
  onViewTickets?: () => void;
}

const getCurrencySymbol = (curr?: string): string => {
  const c = (curr || 'ZAR').toUpperCase();
  if (c === 'ZAR') return 'R';
  if (c === 'EUR') return '€';
  if (c === 'GBP') return '£';
  if (c === 'JPY') return '¥';
  return '$';
};

export const ServiceStep: React.FC<ServiceStepProps> = ({
  services,
  tenant,
  selectedLocationId,
  selectedServiceIds,
  toggleService,
  onNext,
  errorMsg,
  primaryColor,
  onViewTickets,
}) => {
  const filteredServices = services.filter((s: AnyFixMe) => {
    if (s.isArchived || s.name === 'Archived Services' || s.name?.toLowerCase()?.includes('archived services')) {
      return false;
    }
    return !s.locationId || s.locationId === selectedLocationId;
  });

  return (
    <motion.div
      key="step2"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="flex-1 space-y-6"
    >
      <div className="mb-8 text-center">
        <h2 className="mb-2 text-headline-md font-extrabold tracking-tight">What do you need help with?</h2>
        <p className="text-body-lg text-on-surface-variant">Choose one or more services</p>
      </div>

      <form onSubmit={onNext} className="space-y-6">
        <fieldset className="space-y-3">
          <legend className="sr-only">Services</legend>
          {filteredServices.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border">
              <EmptyState
                title="No services available here right now"
                description="Try another location, or check back later."
              />
            </div>
          ) : (
            filteredServices.map((service: AnyFixMe) => {
              const price =
                typeof service.basePrice === 'number'
                  ? service.basePrice
                  : service.basePrice
                    ? parseFloat(service.basePrice)
                    : 0;
              const currency = service.priceCurrency || service.currency || tenant?.currency || 'ZAR';

              return (
                <ChoiceCard
                  key={service.id}
                  type="checkbox"
                  checked={selectedServiceIds.includes(service.id)}
                  onChange={() => toggleService(service.id)}
                  accentColor={primaryColor}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-body-lg font-bold">{service.name}</p>
                      {price > 0 ? (
                        <Badge tone="success" size="sm" className="font-mono">
                          {getCurrencySymbol(currency)}
                          {(price / 100).toFixed(2)}
                        </Badge>
                      ) : (
                        <Badge tone="neutral" size="sm">
                          Free
                        </Badge>
                      )}
                    </div>
                    {service.expectedDuration && (
                      <span className="shrink-0 text-body-sm font-medium text-on-surface-variant">
                        ~{service.expectedDuration} min
                      </span>
                    )}
                  </div>
                  {service.description && service.description !== 'Created during setup' && (
                    <p className="mt-1 line-clamp-2 text-body-md text-on-surface-variant">{service.description}</p>
                  )}
                </ChoiceCard>
              );
            })
          )}
        </fieldset>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <Button
          type="submit"
          size="lg"
          block
          disabled={selectedServiceIds.length === 0}
          style={{ backgroundColor: primaryColor }}
        >
          Continue {selectedServiceIds.length > 0 && `(${selectedServiceIds.length})`}
        </Button>
        {onViewTickets && (
          <Button type="button" variant="secondary" size="lg" block onClick={onViewTickets}>
            Find my tickets
          </Button>
        )}
      </form>
    </motion.div>
  );
};
