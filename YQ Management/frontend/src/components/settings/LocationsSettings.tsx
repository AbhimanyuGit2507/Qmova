import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { MapPin, Plus, Pencil, Trash2, Copy } from 'lucide-react';
import { getTenantUrl, slugify } from '../../lib/utils';
import { useAuth } from '../AuthContext';
import { toast } from 'sonner';
import { DeleteLocationModal } from '../modals/DeleteLocationModal';
import { LocationModal } from '../modals/LocationModal';
import { QuotaFreezeGuard } from '../QuotaFreezeGuard';
import { QuotaWarningBanner } from '../QuotaWarningBanner';
import { usePlan } from '../../hooks/usePlan';
import {
  Badge,
  Button,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';

export function LocationsSettings() {
  const router = useRouter();
  const plan = usePlan();
  const { user } = useAuth();
  const tenant = user?.tenant;

  const [selectedLocationForDelete, setSelectedLocationForDelete] = useState<AnyFixMe>(null);

  const { data: locations = [], isLoading: locationsLoading } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });

  const editParam = typeof router.query.edit === 'string' ? router.query.edit : null;
  const isLocationModalOpen = editParam === 'new';

  // old ?edit=<id> links (search, bookmarks) now open the branch page
  useEffect(() => {
    if (editParam && editParam !== 'new') {
      router.replace(`/dashboard/settings/branch?locationId=${encodeURIComponent(editParam)}`);
    }
  }, [editParam, router]);

  const closeLocationModal = () => {
    router.replace('/dashboard/settings/operations?tab=locations', undefined, { shallow: true });
  };

  const handleCreateLocation = () => {
    router.push('/dashboard/settings/operations?tab=locations&edit=new&section=profile');
  };

  const handleEditLocation = (locationId: string) => {
    router.push(`/dashboard/settings/branch?locationId=${encodeURIComponent(locationId)}`);
  };

  const atLimit = plan.limits.maxLocations > 0 && locations.length >= plan.limits.maxLocations;

  return (
    <>
      <SectionCard>
        <SectionCardHeader
          icon={<MapPin strokeWidth={1.75} />}
          title="Branches"
          description="Every place customers come to. Each has its own hours, services and lines."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={atLimit ? 'warning' : 'neutral'} size="sm" className="tabular-nums">
                {locations.length} / {plan.limits.maxLocations > 0 ? plan.limits.maxLocations : '∞'} used
              </Badge>
              <Button
                type="button"
                size="sm"
                onClick={handleCreateLocation}
                disabled={atLimit}
                title={atLimit ? 'Your plan has no room for another branch' : undefined}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                Add branch
              </Button>
            </div>
          }
        />

        <SectionCardBody className="space-y-4">
          <QuotaWarningBanner
            resourceType="locations"
            frozenCount={plan.frozenCounts?.locations || 0}
            limit={plan.limits?.maxLocations}
            full={atLimit}
          />

          {locationsLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : locations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
              <EmptyState
                icon={<MapPin />}
                title="No branches yet"
                description="Add the place your customers come to."
                action={
                  <Button type="button" size="sm" onClick={handleCreateLocation}>
                    <Plus className="size-3.5" />
                    Add branch
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {locations.map((loc: AnyFixMe) => (
                <QuotaFreezeGuard key={loc.id} isFrozen={loc.frozenByQuota} resourceName="location">
                  <div className="flex flex-col gap-3 bg-card p-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-info-soft text-primary">
                        <MapPin className="size-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-on-surface">{loc.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                          <span className="truncate">
                            {[loc.address, loc.city].filter(Boolean).join(', ') || 'No street address'}
                          </span>
                          <span>·</span>
                          <span className="font-mono text-[11px]">{loc.timezone || 'UTC'}</span>
                          {loc.latitude != null && loc.longitude != null && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-[10px] text-success">On the map</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {tenant?.subdomain && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            const locSlug = loc.slug || slugify(loc.name);
                            const url = getTenantUrl(tenant.subdomain!, `/booking/${locSlug}`);
                            navigator.clipboard?.writeText(url);
                            toast.success(`Copied booking link for ${loc.name}`);
                          }}
                        >
                          <Copy className="size-3" />
                          Booking link
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => handleEditLocation(loc.id)}
                      >
                        <Pencil className="size-3" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setSelectedLocationForDelete(loc)}
                        aria-label={`Delete ${loc.name}`}
                        className="text-outline hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </QuotaFreezeGuard>
              ))}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      <LocationModal
        isOpen={isLocationModalOpen}
        onClose={closeLocationModal}
      />

      {selectedLocationForDelete && (
        <DeleteLocationModal
          isOpen={!!selectedLocationForDelete}
          onClose={() => setSelectedLocationForDelete(null)}
          location={selectedLocationForDelete}
        />
      )}
    </>
  );
}
