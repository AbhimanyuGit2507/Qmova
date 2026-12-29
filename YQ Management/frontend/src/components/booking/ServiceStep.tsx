import { groupByDepartment } from '@/lib/departments';
import { tr, trn } from '@/lib/i18n';
import { lineNotice } from '@/lib/line-notice';
import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Clock, Search, Calendar, Users } from 'lucide-react';
import { Badge, Button, ChoiceCard, EmptyState, Input, Notice } from '@/components/ui';
import { formatMinorCurrency } from '@/lib/currency';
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
  onViewTickets?: () => void;
  /** The owner's own words, when this is the first screen. */
  welcome?: { welcomeTitle?: string; welcomeMessage?: string } | null;
}

export const ServiceStep: React.FC<ServiceStepProps> = ({
  services,
  tenant,
  selectedLocationId,
  selectedLocationName,
  selectedServiceIds,
  toggleService,
  onNext,
  errorMsg,
  onViewTickets,
  welcome,
}) => {
  const welcomeTitle = welcome?.welcomeTitle?.trim();
  const welcomeMessage = welcome?.welcomeMessage?.trim();
  const prefersReducedMotion = useReducedMotion();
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

  const selectionSummary = useMemo(() => {
    const picked = branchServices.filter((s: AnyFixMe) => selectedServiceIds.includes(s.id));
    const currencies = Array.from(
      new Set(
        picked.map((s: AnyFixMe) =>
          String(s.priceCurrency || s.currency || tenant?.currency || 'ZAR').toUpperCase(),
        ),
      ),
    );
    const totalMinor = picked.reduce(
      (acc: number, s: AnyFixMe) =>
        acc + (typeof s.basePrice === 'number' ? s.basePrice : parseFloat(s.basePrice || '0') || 0),
      0,
    );
    const totalMins = picked.reduce(
      (acc: number, s: AnyFixMe) => acc + (Number(s.expectedDuration) || 0),
      0,
    );
    return {
      count: picked.length,
      mixedCurrencies: currencies.length > 1,
      currency: currencies[0] || tenant?.currency || 'ZAR',
      totalMinor,
      totalMins,
    };
  }, [branchServices, selectedServiceIds, tenant?.currency]);

  return (
    <motion.div
      key="step2"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex-1 space-y-5"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            {welcomeTitle || tr('What do you need help with?')}
          </h1>
          {selectedLocationName && selectedLocationName !== welcomeTitle && (
            <Badge tone="neutral" size="sm">
              {selectedLocationName}
            </Badge>
          )}
        </div>
        {welcomeMessage && <p className="text-base text-on-surface">{welcomeMessage}</p>}
        <p className="text-sm sm:text-base text-on-surface-variant">
          {branchServices.length !== 1
            ? tr('Choose one or more services.')
            : branchServices[0].isOpenNow === false
              ? tr('We are closed now.')
              : tr('Join the line now or book a time.')}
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
            placeholder={tr('Filter services')}
            aria-label={tr('Filter services')}
            className="pl-10 h-11 text-base sm:text-sm"
          />
        </div>
      )}

      <form onSubmit={onNext} className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="sr-only">{tr('Services')}</legend>
          {filteredServices.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border bg-card">
              <EmptyState
                title={tr('No matching services here right now')}
                description={
                  query
                    ? tr('Try clearing your filter or switching branch.')
                    : tr('Try another branch location, or check back later.')
                }
              />
            </div>
          ) : (
            groupByDepartment(filteredServices).map((group, _i, groups) => (
              <div key={group.name ?? ''} role={groups.length > 1 ? 'group' : undefined} aria-label={groups.length > 1 ? (group.name ?? tr('Other services')) : undefined} className="space-y-3">
                {groups.length > 1 && (
                  <h2 className="pt-2 text-sm font-bold text-on-surface">{group.name ?? tr('Other services')}</h2>
                )}
                {group.services.map((service) => {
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
              const joinWait = Math.min(...activeQueues.map((q: AnyFixMe) => Number(q.joinWaitMinutes) || 0));
              const closedBecause =
                walkInEnabled && activeQueues.length === 0 ? lineNotice(service.queues?.[0]?.closedBecause) : null;
              const lineOpen = walkInEnabled && activeQueues.length > 0;
              const canJoinNow = lineOpen && service.isOpenNow !== false;

              return (
                <ChoiceCard
                  key={service.id}
                  type="checkbox"
                  checked={selectedServiceIds.includes(service.id)}
                  onChange={() => toggleService(service.id)}
                  accentColor="var(--brand)"
                  className="min-h-[68px]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-on-surface">{service.name}</p>
                      {price > 0 && (
                        <Badge tone="success" size="sm" className="font-mono">
                          {formatMinorCurrency(price, currency)}
                        </Badge>
                      )}
                    </div>
                    {service.expectedDuration && (
                      <span className="inline-flex items-center gap-1 shrink-0 text-xs font-semibold text-on-surface-variant tabular-nums">
                        <Clock className="size-3.5 opacity-75" aria-hidden="true" />
                        {tr('{m} min', { m: service.expectedDuration })}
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
                    {lineOpen && !canJoinNow && (
                      <span className="text-xs font-medium text-on-surface-variant">{tr('Closed now')}</span>
                    )}
                    {canJoinNow && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
                        <Users className="size-3" aria-hidden="true" />
                        {joinWait > 0 ? tr('{m} min wait', { m: `~${joinWait}` }) : tr('Nobody waiting · Open now')}
                      </span>
                    )}
                    {closedBecause && <span className="text-xs font-medium text-warning">{closedBecause}</span>}
                    {service.allowAppointments && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-container px-2 py-0.5 text-xs font-medium text-on-surface-variant">
                        <Calendar className="size-3" aria-hidden="true" />
                        {canJoinNow ? tr('Or book a time') : walkInEnabled ? tr('Book a time') : tr('By Appointment')}
                      </span>
                    )}
                    {service.enableCatalog && service.catalog?.items?.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
                        {tr('Includes menu items')}
                      </span>
                    )}
                  </div>
                </ChoiceCard>
              );
            })}
              </div>
            ))
          )}
        </fieldset>

        {selectionSummary.mixedCurrencies && (
          <Notice tone="warning">
            {tr('You selected services with different currencies. Consider booking separately if paying online.')}
          </Notice>
        )}

        {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

        <PortalStickyFooter>
          {selectionSummary.count > 1 && (
            <div className="mb-2 flex items-center justify-between text-xs text-on-surface-variant px-0.5">
              <span className="font-semibold text-on-surface">
                {`${trn('1 service', '{count} services', selectionSummary.count)}${selectionSummary.totalMins > 0 ? ` · ~${tr('{m} min', { m: selectionSummary.totalMins })}` : ''}`}
              </span>
              {selectionSummary.totalMinor > 0 && !selectionSummary.mixedCurrencies && (
                <span className="font-mono font-bold text-on-surface">
                  {tr('From {amount}', { amount: formatMinorCurrency(selectionSummary.totalMinor, selectionSummary.currency) })}
                </span>
              )}
            </div>
          )}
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
              {tr('Continue')}
            </Button>
            {onViewTickets && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={onViewTickets}
                className="min-h-11 sm:min-h-12"
              >
                {tr('Find my tickets')}
              </Button>
            )}
          </div>
        </PortalStickyFooter>
      </form>
    </motion.div>
  );
};
