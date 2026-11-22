import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { MapPin, Plus, Loader2, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
// Legacy drawer modal commented out in favor of full-canvas in-page editor
// import { LocationModal } from '../modals/LocationModal';
import { DeleteLocationModal } from '../modals/DeleteLocationModal';
import { QuotaFreezeGuard } from '../QuotaFreezeGuard';
import { QuotaWarningBanner } from '../QuotaWarningBanner';
import { usePlan } from '../../hooks/usePlan';

export function LocationsSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const plan = usePlan();
  
  const [selectedLocationForDelete, setSelectedLocationForDelete] = useState<any>(null);

  const { data: locations = [], isLoading: locationsLoading } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });

  const handleCreateLocation = () => {
    router.push('/dashboard/settings/operations?tab=locations&edit=new&section=profile');
  };

  const handleEditLocation = (locationId: string) => {
    router.push(`/dashboard/settings/operations?tab=locations&edit=${locationId}&section=profile`);
  };

  return (
    <>
      <div className="bg-card dark:bg-dark-card rounded-[24px] border border-border dark:border-dark-border shadow-sm p-8 relative overflow-hidden mb-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between mb-6 gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <MapPin className="w-5 h-5 text-primary" />
              <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface dark:text-white">Business Locations</h2>
            </div>
            <p className="text-on-surface-variant dark:text-zinc-400 font-body-sm text-body-sm">
              Add each physical branch your business operates from. Queues and services are linked to a location.
            </p>
          </div>
          <div className="flex flex-col items-end shrink-0">
            <span className="text-sm font-semibold text-on-surface dark:text-white mb-1">
              {locations.length} of {plan.limits.maxLocations > 0 ? plan.limits.maxLocations : 'Unlimited'} Locations Used
            </span>
            <div className="w-32 h-2 bg-surface-container-low dark:bg-zinc-800 rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: plan.limits.maxLocations > 0 ? `${Math.min((locations.length / plan.limits.maxLocations) * 100, 100)}%` : '100%' }}
              />
            </div>
          </div>
        </div>

        <QuotaWarningBanner 
          resourceType="locations" 
          frozenCount={plan.frozenCounts?.locations || 0} 
          limit={plan.limits?.maxLocations}
        />

        {locationsLoading ? (
          <div className="flex items-center justify-center p-8"><Loader2 className="w-6 h-6 animate-spin text-outline" /></div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end mb-4">
              <button
                type="button"
                onClick={handleCreateLocation}
                disabled={plan.limits.maxLocations > 0 && locations.length >= plan.limits.maxLocations}
                className={`px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all shadow-sm ${
                  plan.limits.maxLocations > 0 && locations.length >= plan.limits.maxLocations
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed dark:bg-zinc-800 dark:text-zinc-500'
                    : 'bg-primary hover:bg-primary/90 text-white'
                }`}
                title={plan.limits.maxLocations > 0 && locations.length >= plan.limits.maxLocations ? 'Location limit reached on current plan' : ''}
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                Create Location
              </button>
            </div>
            {locations.length === 0 ? (
              <div className="text-center p-8 border border-dashed border-border dark:border-dark-border rounded-xl">
                <MapPin className="w-8 h-8 text-outline mx-auto mb-2 opacity-50" />
                <p className="text-on-surface-variant text-sm font-medium">No locations added yet</p>
                <p className="text-xs text-outline mt-1">Add your first business location above to complete setup.</p>
              </div>
            ) : (
              locations.map((loc: any) => (
                <QuotaFreezeGuard key={loc.id} isFrozen={loc.frozenByQuota} resourceName="location">
                <div className="flex items-center justify-between p-4 bg-surface-container-low dark:bg-zinc-900/50 border border-border dark:border-zinc-800 rounded-xl gap-3 hover:border-primary/40 transition-colors">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0">
                      <MapPin className="w-5 h-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-on-surface dark:text-white">{loc.name}</p>
                      <div className="flex items-center gap-2 text-xs text-on-surface-variant dark:text-zinc-400 truncate mt-0.5">
                        <span>{[loc.address, loc.city].filter(Boolean).join(', ') || 'No street address'}</span>
                        <span>•</span>
                        <span className="font-mono text-[11px]">{loc.timezone || 'UTC'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleEditLocation(loc.id)}
                      className="px-3 py-1.5 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold"
                      title="Edit Location in Full-Page Editor"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => setSelectedLocationForDelete(loc)}
                      className="p-2 text-on-surface-variant hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                      title="Delete Location"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                </QuotaFreezeGuard>
              ))
            )}
          </div>
        )}
      </div>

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
