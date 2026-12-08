import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Search, Calendar, Users } from 'lucide-react';
import { Badge, Button, ChoiceCard, EmptyState, Input, Notice } from '@/components/ui';
import { PortalStickyFooter } from '../customer/CustomerPortalShell';

interface ServiceStepProps {
  services: AnyFixMe[];
  tenant: AnyFixMe;
  selectedLocationId: string | null;
  selectedLocationName?: string | null;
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
  if (c === 'INR') return '₹';
  if (c === 'NGN') return '₦';
  if (c === 'KES') return 'KSh ';
  return '$';
};

export const ServiceStep: React.FC<ServiceStepProps> = ({
  services,
  tenant,
  selectedLocationId,
  selectedLocationName,
  selectedServiceIds,
  toggleService,
  onNext,
  errorMsg,
  primaryColor,
  onViewTickets,
}) => {
  const [query, setQuery] = useState('');

  const branchServices = useMemo(
    () =>
      services.filter((s: AnyFixMe) => {
        if (
          s.isArchived ||
          s.name === 'Archived Services' ||
          s.name?.toLowerCase()?.includes('archived services')
        ) {
          return false;
        }
        return !s.locationId || s.locationId === selectedLocationId;
      }),
    [services, selectedLocationId],
  );

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return branchServices;
    return branchServices.filter(
      (s: AnyFixMe) =>
        s.name?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q),
    );
  }, [branchServices, query]);

  return (
    <motion.div
      key="step2"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      className="flex-1 space-y-5"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            What do you need help with?
          </h1>
          {selectedLocationName && (
            <Badge tone="neutral" size="sm">
              {selectedLocationName}
            </Badge>
          )}
        </div>
        <p className="text-sm sm:text-base text-on-surface-variant">
          Select one or more services to see availability and join right away.
        </p>
      </div>

      {branchServices.length > 5 && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter services..."
            aria-label="Filter services"
            className="pl-10 h-11 text-base sm:text-sm"
          />
        </div>
      )}

      <form onSubmit={onNext} className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="sr-only">Services</legend>
          {filteredServices.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border bg-card">
              <EmptyState
                title="No matching services here right now"
                description={
                  query
                    ? 'Try clearing your filter or switching branch.'
                    : 'Try another branch location, or check back later.'
                }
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
              const currency =
                service.priceCurrency ||
                service.currency ||
                tenant?.currency ||
                'ZAR';
              const walkInEnabled = service.communicationConfig?.walkInEnabled !== false;
              const activeQueues = (service.queues || []).filter(
                (q: AnyFixMe) => q.status === 'ACTIVE',
              );

              return (
                <ChoiceCard
                  key={service.id}
                  type="checkbox"
                  checked={selectedServiceIds.includes(service.id)}
                  onChange={() => toggleService(service.id)}
                  accentColor={primaryColor}
                  className="min-h-[68px]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-on-surface">{service.name}</p>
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
                      <span className="inline-flex items-center gap-1 shrink-0 text-xs font-semibold text-on-surface-variant tabular-nums">
                        <Clock className="size-3.5 opacity-75" />
                        ~{service.expectedDuration}m
                      </span>
                    )}
                  </div>

                  {service.description &&
                    service.description !== 'Created during setup' && (
                      <p className="mt-1 line-clamp-2 text-xs sm:text-sm text-on-surface-variant">
                        {service.description}
                      </p>
                    )}

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {walkInEnabled && activeQueues.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                        <Users className="size-3" />
                        Walk-in queue
                      </span>
                    )}
                    {service.allowAppointments && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                        <Calendar className="size-3" />
                        Appointments
                      </span>
                    )}
                    {service.enableCatalog && service.catalog?.items?.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning">
                        Includes menu items
                      </span>
                    )}
                  </div>
                </ChoiceCard>
              );
            })
          )}
        </fieldset>

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <PortalStickyFooter>
          <div className="flex w-full flex-col sm:flex-row gap-2.5">
            <Button
              type="submit"
              size="lg"
              className="flex-1 min-h-12 text-base font-bold"
              disabled={selectedServiceIds.length === 0}
              style={{
                backgroundColor: 'var(--brand)',
                color: 'var(--brand-fg)',
              }}
            >
              Continue {selectedServiceIds.length > 0 ? `(${selectedServiceIds.length})` : ''}
            </Button>
            {onViewTickets && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={onViewTickets}
                className="min-h-11 sm:min-h-12"
              >
                Find my tickets
              </Button>
            )}
          </div>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};
