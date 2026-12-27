import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { Layers, Plus, Pencil, Trash2, Search, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../AuthContext';
import { DeleteServiceModal } from '../modals/DeleteServiceModal';
import { QuotaFreezeGuard } from '../QuotaFreezeGuard';
import { QuotaWarningBanner } from '../QuotaWarningBanner';
import { usePlan } from '../../hooks/usePlan';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  fieldBase,
} from '@/components/ui';
import { cn, getTenantUrl, slugify } from '@/lib/utils';

export interface ServiceFlowSummary {
  id: string;
  isActive?: boolean;
  steps?: { isSystem?: boolean }[];
}

/** `flowsByService` adds each service's visit-flow status to its card. */
export function ServicesSettings({
  flowsByService,
}: { flowsByService?: Record<string, ServiceFlowSummary> } = {}) {
  const router = useRouter();
  const { user } = useAuth();
  const plan = usePlan();

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedServiceForDelete, setSelectedServiceForDelete] = useState<AnyFixMe>(null);
  const [serviceSearchQuery, setServiceSearchQuery] = useState('');
  const [selectedServiceLocationId, setSelectedServiceLocationId] = useState('all');
  const [serviceSort, setServiceSort] = useState('name-asc');

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });

  const { data: services = [], isLoading: servicesLoading } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  const filteredServices = React.useMemo(() => {
    return services
      .filter((s: AnyFixMe) => {
        if (s.isArchived || s.name === 'Archived Services') return false;
        const matchLoc =
          selectedServiceLocationId === 'all' || s.locationId === selectedServiceLocationId;
        const matchSearch =
          !serviceSearchQuery ||
          s.name.toLowerCase().includes(serviceSearchQuery.toLowerCase());
        return matchLoc && matchSearch;
      })
      .sort((a: AnyFixMe, b: AnyFixMe) => {
        if (serviceSort === 'name-asc') return a.name.localeCompare(b.name);
        if (serviceSort === 'name-desc') return b.name.localeCompare(a.name);
        return 0;
      });
  }, [services, selectedServiceLocationId, serviceSearchQuery, serviceSort]);

  // Older links open the editor with ?edit=<id|new>&section=…; send them to the studio.
  const editParam = typeof router.query.edit === 'string' ? router.query.edit : null;
  const sectionParam = typeof router.query.section === 'string' ? router.query.section : 'basics';
  React.useEffect(() => {
    if (editParam) {
      router.replace(`/dashboard/services/${encodeURIComponent(editParam)}?tab=${encodeURIComponent(sectionParam)}`);
    }
  }, [editParam, sectionParam, router]);

  const handleCreateService = () => {
    router.push('/dashboard/services/new');
  };

  const handleEditService = (serviceId: string) => {
    router.push(`/dashboard/services/${serviceId}`);
  };

  const atLimit =
    (plan.limits.maxServices > 0 && plan.usage.services >= plan.limits.maxServices) ||
    locations.length === 0;

  return (
    <>
      <SectionCard>
        <SectionCardHeader
          icon={<Layers strokeWidth={1.75} />}
          title="Services"
          description="What customers can book or queue for, with prices, times and stages."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge
                tone={
                  plan.limits.maxServices > 0 && plan.usage.services >= plan.limits.maxServices
                    ? 'warning'
                    : 'neutral'
                }
                size="sm"
                className="tabular-nums"
              >
                {plan.usage.services} / {plan.limits.maxServices > 0 ? plan.limits.maxServices : '∞'} used
              </Badge>
              <Button
                type="button"
                size="sm"
                onClick={handleCreateService}
                disabled={atLimit}
                title={
                  locations.length === 0
                    ? 'You must create a location first'
                    : plan.limits.maxServices > 0 && plan.usage.services >= plan.limits.maxServices
                      ? 'Service limit reached on current plan'
                      : undefined
                }
              >
                <Plus className="size-3.5" strokeWidth={2} />
                Create Service
              </Button>
            </div>
          }
        />

        <SectionCardBody className="space-y-4">
          <QuotaWarningBanner
            resourceType="services"
            frozenCount={plan.frozenCounts?.services || 0}
            limit={plan.limits?.maxServices}
            full={plan.usage.services >= plan.limits.maxServices}
          />

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" strokeWidth={1.75} />
              <Input
                type="text"
                placeholder="Search services..."
                value={serviceSearchQuery}
                onChange={(e) => setServiceSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedServiceLocationId}
                onChange={(e) => setSelectedServiceLocationId(e.target.value)}
                aria-label="Filter services by location"
                className={cn(fieldBase, 'h-9 w-auto cursor-pointer py-1.5')}
              >
                <option value="all">All Locations</option>
                {locations.map((loc: AnyFixMe) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              <select
                value={serviceSort}
                onChange={(e) => setServiceSort(e.target.value)}
                aria-label="Sort services"
                className={cn(fieldBase, 'h-9 w-auto cursor-pointer py-1.5')}
              >
                <option value="name-asc">A to Z</option>
                <option value="name-desc">Z to A</option>
              </select>
            </div>
          </div>

          {servicesLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
              <EmptyState
                icon={<Layers />}
                title="No services found"
                description={
                  locations.length === 0
                    ? 'Create a branch location first, then add your first service.'
                    : 'No services match your current filters.'
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredServices.map((service: AnyFixMe) => {
                const loc = locations.find((l: AnyFixMe) => l.id === service.locationId);
                return (
                  <QuotaFreezeGuard
                    key={service.id}
                    isFrozen={service.frozenByQuota}
                    resourceName="service"
                  >
                    <div className="flex h-full flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-info-soft text-primary">
                            <Layers className="size-4" strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/dashboard/services/${service.id}`}
                              className="block truncate text-sm font-medium text-on-surface hover:text-primary hover:underline"
                            >
                              {service.name}
                            </Link>
                            {service.description && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-on-surface-variant">
                                {service.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {user?.tenant?.subdomain && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={async () => {
                                const locSlug = loc?.slug || (loc?.name ? slugify(loc.name) : '');
                                const svcSlug = service.slug || slugify(service.name);
                                const path =
                                  locSlug && svcSlug
                                    ? `/booking/${locSlug}/${svcSlug}`
                                    : `/booking?serviceId=${service.id}${loc?.id ? `&locationId=${loc.id}` : ''}`;
                                const url = getTenantUrl(user.tenant!.subdomain, path);
                                try {
                                  await navigator.clipboard.writeText(url);
                                  toast.success(`Booking link for ${service.name} copied`);
                                } catch {
                                  toast.error('Unable to copy link');
                                }
                              }}
                              title="Copy the booking link for this service"
                            >
                              <Copy className="size-3" />
                              Copy link
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => handleEditService(service.id)}
                            aria-label={`Edit ${service.name}`}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => {
                              setSelectedServiceForDelete(service);
                              setIsDeleteModalOpen(true);
                            }}
                            aria-label={`Delete ${service.name}`}
                            className="text-outline hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5">
                        <Badge tone="neutral" size="sm">
                          {loc?.name || 'All Branches'}
                        </Badge>
                        <Badge tone="success" size="sm" className="tabular-nums">
                          {service.basePrice
                            ? `${service.priceCurrency || 'ZAR'} ${(service.basePrice / 100).toFixed(2)}`
                            : 'Free'}
                        </Badge>
                        <Badge tone="info" size="sm" className="tabular-nums">
                          {service.expectedDuration || 15} min
                        </Badge>
                        <Badge tone="neutral" size="sm">
                          {service.allowAppointments ? 'Bookings and walk-ins' : 'Walk-ins only'}
                        </Badge>
                        {service.enableCatalog && (
                          <Badge tone="warning" size="sm">
                            Has a price list
                          </Badge>
                        )}
                        {flowsByService && <FlowStatus flow={flowsByService[service.id]} serviceId={service.id} />}
                      </div>
                    </div>
                  </QuotaFreezeGuard>
                );
              })}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>


      {isDeleteModalOpen && (
        <DeleteServiceModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          service={selectedServiceForDelete}
          services={services.filter((s: AnyFixMe) => !s.isArchived && s.name !== 'Archived Services')}
        />
      )}
    </>
  );
}

function FlowStatus({ flow, serviceId }: { flow?: ServiceFlowSummary; serviceId: string }) {
  if (!flow) {
    return (
      <Badge tone="neutral" size="sm">
        One stop
      </Badge>
    );
  }
  const stages = (flow.steps || []).filter((st) => !st.isSystem).length;
  return (
    <Link href={`/dashboard/services/${serviceId}?tab=flow`} className="rounded-full focus-visible:outline-2 focus-visible:outline-primary">
      <Badge tone={flow.isActive === false ? 'warning' : 'info'} size="sm" className="tabular-nums hover:underline">
        {flow.isActive === false ? 'Stages paused' : `${stages} stage${stages === 1 ? '' : 's'}`}
      </Badge>
    </Link>
  );
}
