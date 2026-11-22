import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { Layers, Plus, Loader2, Pencil, Trash2 } from 'lucide-react';
// Legacy drawer modal commented out in favor of full-canvas in-page editor
// import { ServiceModal } from '../modals/ServiceModal';
import { DeleteServiceModal } from '../modals/DeleteServiceModal';
import { QuotaFreezeGuard } from '../QuotaFreezeGuard';
import { QuotaWarningBanner } from '../QuotaWarningBanner';
import { usePlan } from '../../hooks/usePlan';

export function ServicesSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const plan = usePlan();
  
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedServiceForDelete, setSelectedServiceForDelete] = useState<any>(null);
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
    return services.filter((s: any) => {
      if (s.isArchived || s.name === 'Archived Services') return false;
      const matchLoc = selectedServiceLocationId === 'all' || s.locationId === selectedServiceLocationId;
      const matchSearch = !serviceSearchQuery || s.name.toLowerCase().includes(serviceSearchQuery.toLowerCase());
      return matchLoc && matchSearch;
    }).sort((a: any, b: any) => {
      if (serviceSort === 'name-asc') return a.name.localeCompare(b.name);
      if (serviceSort === 'name-desc') return b.name.localeCompare(a.name);
      return 0;
    });
  }, [services, selectedServiceLocationId, serviceSearchQuery, serviceSort]);

  const handleCreateService = () => {
    router.push('/dashboard/settings/operations?tab=services&edit=new&section=overview');
  };

  const handleEditService = (serviceId: string) => {
    router.push(`/dashboard/settings/operations?tab=services&edit=${serviceId}&section=overview`);
  };

  return (
    <>
      <div className="bg-card dark:bg-dark-card rounded-[24px] border border-border dark:border-dark-border shadow-sm p-8 relative overflow-hidden mb-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between mb-6 gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <Layers className="w-5 h-5 text-primary" />
              <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface dark:text-white">Services</h2>
            </div>
            <p className="text-on-surface-variant dark:text-zinc-400 font-body-sm text-body-sm">
              Manage the services your business offers.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end shrink-0 mr-2">
              <span className="text-sm font-semibold text-on-surface dark:text-white mb-1">
                {plan.usage.services} of {plan.limits.maxServices > 0 ? plan.limits.maxServices : 'Unlimited'} Services Used
              </span>
              <div className="w-32 h-2 bg-surface-container-low dark:bg-zinc-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: plan.limits.maxServices > 0 ? `${Math.min((plan.usage.services / plan.limits.maxServices) * 100, 100)}%` : '100%' }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleCreateService}
              disabled={(plan.limits.maxServices > 0 && plan.usage.services >= plan.limits.maxServices) || locations.length === 0}
              className={`px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all shadow-sm ${
                (plan.limits.maxServices > 0 && services.length >= plan.limits.maxServices) || locations.length === 0
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed dark:bg-zinc-800 dark:text-zinc-500'
                  : 'bg-primary hover:bg-primary/90 text-white'
              }`}
              title={
                locations.length === 0 
                  ? 'You must create a location first' 
                  : (plan.limits.maxServices > 0 && services.length >= plan.limits.maxServices ? 'Service limit reached on current plan' : '')
              }
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              Create Service
            </button>
          </div>
        </div>

        <QuotaWarningBanner 
          resourceType="services" 
          frozenCount={plan.frozenCounts?.services || 0} 
          limit={plan.limits?.maxServices}
        />

        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between mb-6">
           <div className="relative flex-1 w-full sm:max-w-xs">
             <input 
               type="text" 
               placeholder="Search services..." 
               value={serviceSearchQuery}
               onChange={(e) => setServiceSearchQuery(e.target.value)}
               className="w-full bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-zinc-800 rounded-lg pl-3 pr-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
             />
           </div>
           <div className="flex items-center gap-2 w-full sm:w-auto">
             <select 
               value={selectedServiceLocationId}
               onChange={(e) => setSelectedServiceLocationId(e.target.value)}
               className="bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-zinc-800 rounded-lg px-3 py-2 text-sm focus:border-primary outline-none"
             >
               <option value="all">All Locations</option>
               {locations.map((loc: any) => (
                 <option key={loc.id} value={loc.id}>{loc.name}</option>
               ))}
             </select>
             <select 
               value={serviceSort}
               onChange={(e) => setServiceSort(e.target.value)}
               className="bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-zinc-800 rounded-lg px-3 py-2 text-sm focus:border-primary outline-none"
             >
               <option value="name-asc">A to Z</option>
               <option value="name-desc">Z to A</option>
             </select>
           </div>
        </div>

        {servicesLoading ? (
          <div className="flex items-center justify-center p-8">
            <Loader2 className="w-6 h-6 text-on-surface-variant animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredServices.length === 0 ? (
              <p className="text-sm text-on-surface-variant dark:text-zinc-500 p-4 bg-surface-container-low dark:bg-white/5 rounded-xl border border-dashed border-border dark:border-zinc-700 col-span-full">
                No services found.
              </p>
            ) : (
              filteredServices.map((service: any) => {
                const loc = locations.find((l: any) => l.id === service.locationId);
                return (
                  <QuotaFreezeGuard key={service.id} isFrozen={service.frozenByQuota} resourceName="service">
                    <div className="flex flex-col justify-between p-4 bg-surface-container-low dark:bg-zinc-900/50 border border-border dark:border-zinc-800 rounded-xl gap-3 hover:border-primary/40 transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0 mt-0.5">
                            <Layers className="w-5 h-5 text-primary" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-sm text-on-surface dark:text-white truncate">{service.name}</p>
                            {service.description && (
                              <p className="text-xs text-on-surface-variant dark:text-zinc-400 line-clamp-1 mt-0.5">{service.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleEditService(service.id)}
                            className="p-2 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                            title="Edit Service in Full-Page Editor"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => { setSelectedServiceForDelete(service); setIsDeleteModalOpen(true); }}
                            className="p-2 text-on-surface-variant hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Quick Status Metrics Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/50 dark:border-zinc-800/80">
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-container-high dark:bg-zinc-800 text-on-surface-variant dark:text-zinc-300 font-medium">
                          {loc?.name || 'All Branches'}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                          {service.basePrice ? `${service.priceCurrency || 'ZAR'} ${(service.basePrice / 100).toFixed(2)}` : 'Free'}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium">
                          {service.expectedDuration || 15}m
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-container-high dark:bg-zinc-800 text-on-surface-variant dark:text-zinc-400">
                          {service.allowAppointments ? 'Appointments On' : 'Queue Only'}
                        </span>
                        {service.enableCatalog && (
                          <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-medium">
                            Catalog Active
                          </span>
                        )}
                      </div>
                    </div>
                  </QuotaFreezeGuard>
                );
              })
            )}
          </div>
        )}
      </div>

      {isDeleteModalOpen && (
        <DeleteServiceModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          service={selectedServiceForDelete}
          services={services.filter((s: any) => !s.isArchived && s.name !== 'Archived Services')}
        />
      )}
    </>
  );
}
