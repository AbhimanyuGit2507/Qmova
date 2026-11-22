import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Save,
  X,
  Layers,
  CreditCard,
  Calendar,
  Clock,
  ShieldAlert,
  ShoppingBag,
  HelpCircle,
  MoreVertical,
  Copy,
  Trash2,
  ExternalLink,
  Sparkles,
  Loader2,
  Check,
  AlertTriangle,
  Upload,
  Bell,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { ScheduleEditor, WeeklySchedule } from '../../common/ScheduleEditor';
import { ServiceCatalogManager } from '../../catalog/ServiceCatalogManager';
import { BookingQuestionsEditor, CustomField } from './BookingQuestionsEditor';
import { ProposedDiff } from './GlobalCopilotSidebar';

interface ServiceInPageEditorProps {
  serviceId?: string; // If undefined, "Create Service" mode
  activeSection?: string;
  onBack: () => void;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
  appliedAiDiff?: ProposedDiff | null;
}

export function ServiceInPageEditor({
  serviceId,
  activeSection = 'overview',
  onBack,
  copilotOpen,
  onToggleCopilot,
  appliedAiDiff,
}: ServiceInPageEditorProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'overview' | 'booking' | 'catalog' | 'questions' | 'comms'>('overview');
  const [isDirty, setIsDirty] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // AI-modified fields tracking (for soft-blue glow and badge count)
  const [aiModifiedFields, setAiModifiedFields] = useState<Record<string, boolean>>({});
  const [aiTabBadges, setAiTabBadges] = useState<Record<string, string>>({});

  // ── Tab 5: Local Communication Policy Override ──
  const [inheritServiceComms, setInheritServiceComms] = useState(true);
  const [svcChannels, setSvcChannels] = useState({
    liveSocket: true,
    webPush: true,
    email: true,
    whatsapp: false,
  });
  const [reminder24h, setReminder24h] = useState(true);
  const [reminder2h, setReminder2h] = useState(true);

  // ── Tab 1: Overview & Identity ──
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedLocId, setSelectedLocId] = useState('');
  const [expectedDuration, setExpectedDuration] = useState('15');
  const [maxOverdueMinutes, setMaxOverdueMinutes] = useState(60);

  // ── Tab 1: Pricing & Checkout ──
  const [basePrice, setBasePrice] = useState('');
  const [priceCurrency, setPriceCurrency] = useState('ZAR');
  const [paymentTiming, setPaymentTiming] = useState('NONE');
  const [checkinPayMode, setCheckinPayMode] = useState('COUNTER_ONLY');
  const [allowOfflinePayment, setAllowOfflinePayment] = useState(true);
  const [allowUnpaidCheckout, setAllowUnpaidCheckout] = useState(false);
  const [autoSendInvoice, setAutoSendInvoice] = useState(false);

  // ── Tab 2: Booking Rules ──
  const [allowAppointments, setAllowAppointments] = useState(true);
  const [allowProviderSelection, setAllowProviderSelection] = useState(false);
  const [requireManualCheckIn, setRequireManualCheckIn] = useState(false);
  const [appointmentGranularityMins, setAppointmentGranularityMins] = useState(15);
  const [dateSelectionType, setDateSelectionType] = useState('calendar');
  const [maxDaysInAdvance, setMaxDaysInAdvance] = useState(30);

  // ── Tab 2: Hours & Overrides ──
  const [useLocationHours, setUseLocationHours] = useState(true);
  const [businessHoursOverride, setBusinessHoursOverride] = useState<AnyFixMe>(null);
  const [exceptionDatesOverride, setExceptionDatesOverride] = useState<string[]>([]);

  // ── Tab 2: Routing & SLA ──
  const [requiredSkills, setRequiredSkills] = useState('');
  const [slaMode, setSlaMode] = useState('Disabled');
  const [warningThresholdMins, setWarningThresholdMins] = useState('15');
  const [breachThresholdMins, setBreachThresholdMins] = useState('30');
  const [escalationPhones, setEscalationPhones] = useState('');

  // ── Tab 3: Catalog ──
  const [enableCatalog, setEnableCatalog] = useState(false);

  // ── Tab 4: Questions ──
  const [formConfig, setFormConfig] = useState<CustomField[]>([]);

  // Fetch Locations
  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });

  // Fetch Tenant
  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
  });

  // Fetch Payment Status
  const { data: paymentStatus } = useQuery({
    queryKey: ['tenant-payment-status'],
    queryFn: () => fetchApi('/tenant-payments/status').catch(() => null),
  });
  const onlinePaymentsActive = Boolean(
    (paymentStatus?.isOnlinePaymentsEnabled ?? true) &&
    (paymentStatus?.chargesEnabled || paymentStatus?.status === 'ENABLED') &&
    (paymentStatus?.stripe?.connected || paymentStatus?.paystack?.connected || paymentStatus?.accountId)
  );

  // Fetch Service Details (if in Edit mode)
  const { data: service, isLoading: serviceLoading } = useQuery({
    queryKey: ['service', serviceId],
    queryFn: () => fetchApi(`/service/${serviceId}`),
    enabled: Boolean(serviceId && serviceId !== 'new'),
  });

  // Fetch Catalog item count for tab badge (shares query cache with ServiceCatalogManager)
  const { data: catalogData } = useQuery({
    queryKey: ['service-catalog', serviceId],
    queryFn: () => fetchApi(`/service-catalog/by-service/${serviceId}`).catch(() => null),
    enabled: Boolean(serviceId && serviceId !== 'new'),
  });
  const catalogItems = catalogData?.items || [];

  // Populate state on load
  useEffect(() => {
    if (service) {
      setName(service.name || '');
      setDescription(service.description || '');
      setSelectedLocId(service.locationId || '');
      setExpectedDuration(service.expectedDuration?.toString() || '15');
      setMaxOverdueMinutes(service.maxOverdueMinutes ?? 60);

      setBasePrice(service.basePrice ? (service.basePrice / 100).toString() : '');
      setPriceCurrency(service.priceCurrency || 'ZAR');
      setAllowOfflinePayment(service.allowOfflinePayment !== false);
      setEnableCatalog(service.enableCatalog || false);

      if (service.serviceFlow) {
        setPaymentTiming(service.serviceFlow.paymentTiming || 'NONE');
        setCheckinPayMode(service.serviceFlow.checkinPayMode || 'COUNTER_ONLY');
        setAllowUnpaidCheckout(service.serviceFlow.allowUnpaidCheckout || false);
        setAutoSendInvoice(service.serviceFlow.autoSendInvoice || false);
      }

      setAllowAppointments(service.allowAppointments || false);
      setAllowProviderSelection(service.allowProviderSelection || false);
      setRequireManualCheckIn(service.requireManualCheckIn || false);
      setAppointmentGranularityMins(service.appointmentGranularityMins || 15);
      setDateSelectionType(service.dateSelectionType || 'calendar');
      setMaxDaysInAdvance(service.maxDaysInAdvance ?? 30);

      if (service.slaPolicy) {
        setSlaMode('Custom');
        setWarningThresholdMins(service.slaPolicy.warningThresholdMins?.toString() || '15');
        setBreachThresholdMins(service.slaPolicy.breachThresholdMins?.toString() || '30');
        setEscalationPhones(service.slaPolicy.escalationPhones?.join(', ') || '');
      } else {
        setSlaMode('Disabled');
      }

      setRequiredSkills(service.requiredSkills?.join(', ') || '');
      setUseLocationHours(service.useLocationHours ?? true);
      setBusinessHoursOverride(service.businessHoursOverride || null);
      setExceptionDatesOverride(service.exceptionDatesOverride || []);

      const extractFields = (raw: any): any[] => {
        if (!raw) return [];
        if (Array.isArray(raw)) return raw;
        if (typeof raw === 'object' && Array.isArray(raw.customFields)) return raw.customFields;
        return [];
      };
      setFormConfig(extractFields(service.formConfig));

      if (service.communicationConfig) {
        setInheritServiceComms(service.communicationConfig.inheritFromParent ?? true);
        if (service.communicationConfig.channelsEnabled) {
          setSvcChannels(service.communicationConfig.channelsEnabled);
        }
        if (service.communicationConfig.reminders) {
          setReminder24h(service.communicationConfig.reminders.reminder24h ?? true);
          setReminder2h(service.communicationConfig.reminders.reminder2h ?? true);
        }
      }

      setIsDirty(false);
    } else if (serviceId === 'new') {
      if (locations.length > 0 && !selectedLocId) {
        setSelectedLocId(locations[0].id);
      }
      setIsDirty(false);
    }
  }, [service, serviceId, locations]);

  // Synchronize with external activeSection query param
  useEffect(() => {
    if (activeSection && ['overview', 'booking', 'catalog', 'questions', 'comms'].includes(activeSection)) {
      setActiveTab(activeSection as any);
    }
  }, [activeSection]);

  // Handle AI Copilot Diff Application
  useEffect(() => {
    if (appliedAiDiff) {
      setIsDirty(true);
      const newModified: Record<string, boolean> = {};
      const newBadges: Record<string, string> = {};

      appliedAiDiff.changes.forEach((c) => {
        newModified[c.field] = true;
        newBadges[c.tab] = 'AI updated';

        if (c.field === 'basePrice') setBasePrice(c.newValue.toString());
        if (c.field === 'maxDaysInAdvance') setMaxDaysInAdvance(Number(c.newValue));
        if (c.field === 'requireManualCheckIn') setRequireManualCheckIn(Boolean(c.newValue));
        if (c.field === 'maxOverdueMinutes') setMaxOverdueMinutes(Number(c.newValue));
        if (c.field === 'bookingQuestion' && c.newValue) {
          setFormConfig((prev) => [...prev, c.newValue]);
        }
        if (c.field === 'catalogItems') {
          setEnableCatalog(true);
        }
      });

      setAiModifiedFields((prev) => ({ ...prev, ...newModified }));
      setAiTabBadges((prev) => ({ ...prev, ...newBadges }));
    }
  }, [appliedAiDiff]);

  // Unsaved changes confirmation guard on back
  const handleSafeBack = () => {
    if (isDirty) {
      if (confirm('You have unsaved changes. Are you sure you want to discard them and return to services?')) {
        onBack();
      }
    } else {
      onBack();
    }
  };

  // Save Mutation
  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (serviceId && serviceId !== 'new') {
        return fetchApi(`/service/${serviceId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        return fetchApi('/service', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service', serviceId] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      toast.success(`Service ${serviceId && serviceId !== 'new' ? 'updated' : 'created'} successfully!`);
      setIsDirty(false);
      setAiModifiedFields({});
      setAiTabBadges({});
      onBack();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save service');
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Service Name is required.');
      setActiveTab('overview');
      return;
    }
    if (!selectedLocId) {
      toast.error('Please assign this service to a Location.');
      setActiveTab('overview');
      return;
    }

    if (paymentTiming !== 'NONE' && checkinPayMode === 'STRIPE_ONLY') {
      const numPrice = parseFloat(basePrice || '0');
      const minReqs: Record<string, number> = { ZAR: 8.0, USD: 0.5, EUR: 0.5, GBP: 0.3 };
      const minVal = minReqs[priceCurrency] || 0.5;
      if (numPrice < minVal) {
        toast.error(
          `Stripe Online requires a minimum base price of ${priceCurrency} ${minVal.toFixed(2)}. Please adjust price.`
        );
        setActiveTab('overview');
        return;
      }
    }

    saveMutation.mutate({
      name,
      description,
      expectedDuration: parseInt(expectedDuration, 10) || 15,
      maxOverdueMinutes: parseInt(maxOverdueMinutes.toString(), 10) || 60,
      locationId: selectedLocId,
      allowAppointments,
      allowProviderSelection,
      requireManualCheckIn,
      appointmentGranularityMins,
      slaMode,
      warningThresholdMins: parseInt(warningThresholdMins, 10) || 15,
      breachThresholdMins: parseInt(breachThresholdMins, 10) || 30,
      escalationPhones: escalationPhones.split(',').map((s) => s.trim()).filter(Boolean),
      requiredSkills: requiredSkills.split(',').map((s) => s.trim()).filter(Boolean),
      dateSelectionType,
      maxDaysInAdvance,
      basePrice: basePrice ? Math.round(parseFloat(basePrice) * 100) : null,
      priceCurrency,
      paymentTiming,
      checkinPayMode: !onlinePaymentsActive || !checkinPayMode ? 'COUNTER_ONLY' : checkinPayMode,
      allowOfflinePayment,
      allowUnpaidCheckout,
      autoSendInvoice,
      enableCatalog,
      formConfig,
      useLocationHours,
      businessHoursOverride: useLocationHours ? null : businessHoursOverride,
      exceptionDatesOverride: useLocationHours ? null : exceptionDatesOverride,
      communicationConfig: {
        inheritFromParent: inheritServiceComms,
        channelsEnabled: svcChannels,
        reminders: {
          reminder24h,
          reminder2h,
        },
      },
    });
  };

  const selectedLocation = locations.find((l: any) => l.id === selectedLocId);
  const publicBookingUrl = tenant?.subdomain
    ? `https://${tenant.subdomain}.qmova.com/booking?service=${serviceId || 'new'}`
    : `/booking?service=${serviceId || 'new'}`;

  if (serviceLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-24">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-3" />
        <p className="text-sm text-on-surface-variant dark:text-zinc-400">Loading service configuration...</p>
      </div>
    );
  }

  return (
    <div className="w-full pb-20">
      {/* ── STICKY EDITOR HEADER (FLUSH EDGE-TO-EDGE WITH ZERO GAPS) ── */}
      <div className="sticky top-14 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-6 sm:px-8 lg:px-10 py-3.5 mb-8 shadow-xs w-full">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleSafeBack}
                className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800/90 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white text-xs font-semibold shadow-2xs transition-all"
                title="Return to Services list"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 group-hover:-translate-x-0.5 transition-transform" />
                <span>Back to Services</span>
              </button>
              <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800 hidden sm:block" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-bold text-lg sm:text-xl text-zinc-900 dark:text-white tracking-tight truncate">
                    {name || (serviceId === 'new' ? 'Create New Service' : 'Edit Service')}
                  </h1>
                  {selectedLocation && (
                    <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      {selectedLocation.name}
                    </span>
                  )}
                  {isDirty && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Unsaved changes
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleSafeBack}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 active:scale-[0.98] text-white text-xs font-bold shadow-md shadow-primary/20 flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>

              {/* More Menu Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className="p-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors"
                  title="More Actions"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {showMoreMenu && (
                  <div className="absolute right-0 mt-2 w-48 rounded-xl bg-surface dark:bg-dark-card border border-zinc-200 dark:border-zinc-800 shadow-xl py-1.5 z-50 text-xs">
                    <a
                      href={publicBookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-3.5 py-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                      <span>View Booking Page</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        toast.info('Created duplicate draft of this service.');
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left"
                    >
                      <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                      <span>Duplicate Service</span>
                    </button>
                    <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        if (confirm('Are you sure you want to delete this service?')) {
                          fetchApi(`/service/${serviceId}`, { method: 'DELETE' }).then(() => {
                            toast.success('Service deleted');
                            onBack();
                          });
                        }
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors text-left font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Service</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── 4 HORIZONTAL EDITOR TABS ── */}
          <div className="flex items-center gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-3 pt-2.5 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'overview'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Overview & Payments</span>
              {aiTabBadges.overview && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-sky-400 text-slate-950 font-extrabold animate-pulse">
                  {aiTabBadges.overview}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('booking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'booking'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Booking, Hours & SLA</span>
              {aiTabBadges.booking && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-sky-400 text-slate-950 font-extrabold animate-pulse">
                  {aiTabBadges.booking}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'catalog'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Item Catalog ({catalogItems.length})</span>
              {aiTabBadges.catalog && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-sky-400 text-slate-950 font-extrabold animate-pulse">
                  {aiTabBadges.catalog}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'questions'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Booking Questions ({formConfig.length})</span>
              {aiTabBadges.questions && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-sky-400 text-slate-950 font-extrabold animate-pulse">
                  {aiTabBadges.questions}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('comms')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'comms'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerts & Comms</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── EDITOR CANVAS CONTAINER (ALIGNED WITH HEADER CONTENT) ── */}
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10">

      {/* ── TAB 1: OVERVIEW & PAYMENTS (BALANCED 2-COLUMN VIEWPORT FIT) ── */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch animate-in fade-in duration-200">
          {/* Left Column (58%): Identity & Timing */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm flex flex-col justify-between flex-1 space-y-5">
              <div>
                <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3 mb-4">
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Service Identity & Timing</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Core customer-facing name, location binding, public booking link, and duration limits.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                      Branch / Location *
                    </label>
                    <select
                      value={selectedLocId}
                      onChange={(e) => {
                        setSelectedLocId(e.target.value);
                        setIsDirty(true);
                      }}
                      className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-primary focus:ring-1 focus:ring-primary font-medium transition-colors"
                    >
                      {locations.map((loc: any) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} {loc.city ? `(${loc.city})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                      Service Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="e.g. All-American Smash Burger & Shake"
                      className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-primary focus:ring-1 focus:ring-primary font-semibold transition-colors"
                    />
                    {/* Live Read-Only Booking URL Preview */}
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-medium text-zinc-600 dark:text-zinc-300">Public link:</span>
                      <a
                        href={publicBookingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline flex items-center gap-1 truncate max-w-md font-mono text-[11px] font-medium"
                      >
                        {publicBookingUrl}
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="Describe this service to customers on your public booking page..."
                      className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none leading-relaxed transition-colors"
                    />
                  </div>
                </div>
              </div>

              {/* Service Timing & Queue Limits */}
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                    Service Timing & Wait-Time Limits
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div
                    className={`p-3 rounded-xl border transition-all ${
                      aiModifiedFields.expectedDuration
                        ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                        Expected Duration
                      </label>
                      <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">Avg mins</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        value={expectedDuration}
                        onChange={(e) => {
                          setExpectedDuration(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-1.5 text-sm text-zinc-900 dark:text-white outline-none focus:border-primary font-bold"
                      />
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 font-semibold shrink-0">mins</span>
                    </div>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1.5 leading-snug">
                      Calibrated automatically via rolling Exponential Moving Average (EMA).
                    </p>
                  </div>

                  <div
                    className={`p-3 rounded-xl border transition-all ${
                      aiModifiedFields.maxOverdueMinutes
                        ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                        Overdue Alert Limit
                      </label>
                      <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">Max mins</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="10"
                        value={maxOverdueMinutes}
                        onChange={(e) => {
                          setMaxOverdueMinutes(Number(e.target.value));
                          setIsDirty(true);
                        }}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-1.5 text-sm text-zinc-900 dark:text-white outline-none focus:border-primary font-bold"
                      />
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 font-semibold shrink-0">mins</span>
                    </div>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1.5 leading-snug">
                      Tickets exceeding this threshold trigger receptionist alerts.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (42%): Pricing & Checkout Rules */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm flex flex-col justify-between flex-1 space-y-4">
              <div>
                <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3 mb-4">
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Pricing & Checkout Rules</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Configure upfront booking fees, currency, and counter payment options.
                  </p>
                </div>

                {/* Price & Currency */}
                <div
                  className={`p-3.5 rounded-xl border transition-all mb-4 ${
                    aiModifiedFields.basePrice
                      ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                      Base Service Price
                    </label>
                    {aiModifiedFields.basePrice && (
                      <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" /> AI Updated
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-4">
                      <select
                        value={priceCurrency}
                        onChange={(e) => {
                          setPriceCurrency(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-2 text-xs font-bold text-zinc-900 dark:text-white outline-none focus:border-primary"
                      >
                        <option value="ZAR">ZAR (R)</option>
                        <option value="USD">USD ($)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="GBP">GBP (£)</option>
                      </select>
                    </div>
                    <div className="col-span-8">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={basePrice}
                        onChange={(e) => {
                          setBasePrice(e.target.value);
                          setIsDirty(true);
                        }}
                        placeholder="0.00 (Free if empty)"
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-sm font-bold text-zinc-900 dark:text-white outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* Formatted Price Preview Pill */}
                  <div className="mt-2.5 pt-2 border-t border-zinc-200/60 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Customer Price:</span>
                    {basePrice && parseFloat(basePrice) > 0 ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                        {priceCurrency === 'ZAR' ? 'R ' : priceCurrency === 'USD' ? '$ ' : priceCurrency === 'EUR' ? '€ ' : '£ '}
                        {parseFloat(basePrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    ) : (
                      <span className="font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md text-[11px]">
                        Free (No Upfront Fee)
                      </span>
                    )}
                  </div>
                </div>

                {/* Payment Timing */}
                <div className="mb-4">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                    When to Collect Payment
                  </label>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      { id: 'NONE', label: 'No Payment' },
                      { id: 'BOOKING', label: 'At Booking' },
                      { id: 'CHECKIN', label: 'At Check-in' },
                      { id: 'CHECKOUT', label: 'At Checkout' },
                    ].map((opt) => {
                      const isSelected = paymentTiming === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPaymentTiming(opt.id);
                            setIsDirty(true);
                          }}
                          className={`p-2.5 rounded-xl text-center transition-all flex items-center justify-center gap-1.5 ${
                            isSelected
                              ? 'border-2 border-primary bg-primary/15 dark:bg-primary/25 text-primary dark:text-sky-400 font-bold ring-1 ring-primary/30 shadow-xs'
                              : 'border border-zinc-200 dark:border-zinc-700/80 bg-zinc-100/70 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 font-semibold shadow-2xs'
                          }`}
                        >
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-primary dark:bg-sky-400 shrink-0" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* How to Collect */}
                {paymentTiming !== 'NONE' && (
                  <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                        How to Collect
                      </label>
                      <select
                        value={checkinPayMode}
                        onChange={(e) => {
                          setCheckinPayMode(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 outline-none font-medium"
                      >
                        <option value="COUNTER_ONLY">Collect at Counter (Cash, POS Card Terminal)</option>
                        <option value="STRIPE_ONLY">Online Card Payment Only (Stripe / Paystack)</option>
                        <option value="CUSTOMER_CHOICE">Customer Choice (Online Card or Counter)</option>
                      </select>
                    </div>

                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2.5 p-2 rounded-xl border border-zinc-200/60 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 transition-colors">
                        <input
                          type="checkbox"
                          checked={allowOfflinePayment}
                          onChange={(e) => {
                            setAllowOfflinePayment(e.target.checked);
                            setIsDirty(true);
                          }}
                          className="rounded text-primary focus:ring-primary w-4 h-4"
                        />
                        <span className="font-medium">Allow Pay-at-Counter fallback if card fails</span>
                      </label>

                      <label className="flex items-center gap-2.5 p-2 rounded-xl border border-zinc-200/60 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 transition-colors">
                        <input
                          type="checkbox"
                          checked={allowUnpaidCheckout}
                          onChange={(e) => {
                            setAllowUnpaidCheckout(e.target.checked);
                            setIsDirty(true);
                          }}
                          className="rounded text-primary focus:ring-primary w-4 h-4"
                        />
                        <span className="font-medium">Allow staff to complete visit with balance due</span>
                      </label>

                      <label className="flex items-center gap-2.5 p-2 rounded-xl border border-zinc-200/60 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 transition-colors">
                        <input
                          type="checkbox"
                          checked={autoSendInvoice}
                          onChange={(e) => {
                            setAutoSendInvoice(e.target.checked);
                            setIsDirty(true);
                          }}
                          className="rounded text-primary focus:ring-primary w-4 h-4"
                        />
                        <span className="font-medium">Automatically email/WhatsApp PDF receipt on checkout</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: BOOKING, HOURS & SLA (2-COLUMN GRID 58% / 42%) ── */}
      {activeTab === 'booking' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
          {/* Left Column (58%): Booking Rules & Schedule */}
          <div className="lg:col-span-7 space-y-6">
            {/* Card 1: Appointment & Check-In Rules */}
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
                <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Appointment & Check-In Rules</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Control slot availability, provider choice, and advance booking windows.
                </p>
              </div>

              {/* Switches */}
              <div className="space-y-3">
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 cursor-pointer transition-colors">
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-white block">
                      Allow Scheduled Appointments
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mt-0.5">
                      Customers can reserve date and time slots in advance.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowAppointments}
                    onChange={(e) => {
                      setAllowAppointments(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-5 h-5 rounded text-primary focus:ring-primary"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 cursor-pointer transition-colors">
                  <div>
                    <span className="text-xs font-bold text-zinc-900 dark:text-white block">
                      Allow Provider / Staff Selection
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mt-0.5">
                      Customers can pick a specific specialist or team member.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowProviderSelection}
                    onChange={(e) => {
                      setAllowProviderSelection(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-5 h-5 rounded text-primary focus:ring-primary"
                  />
                </label>

                <label
                  className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-all ${
                    aiModifiedFields.requireManualCheckIn
                      ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-zinc-900 dark:text-white block">
                        Require Manual Check-In on Arrival
                      </span>
                      {aiModifiedFields.requireManualCheckIn && (
                        <span className="text-[9px] font-bold text-sky-600 dark:text-sky-400 px-1.5 py-0.2 rounded bg-sky-500/10">
                          AI Updated
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mt-0.5">
                      Customer must scan front-door QR before joining live queue.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={requireManualCheckIn}
                    onChange={(e) => {
                      setRequireManualCheckIn(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-5 h-5 rounded text-primary focus:ring-primary"
                  />
                </label>
              </div>

              {/* 3-Column Slot Rules */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                    Slot Size
                  </label>
                  <select
                    value={appointmentGranularityMins}
                    onChange={(e) => {
                      setAppointmentGranularityMins(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white outline-none font-bold"
                  >
                    <option value={10}>10 mins</option>
                    <option value={15}>15 mins</option>
                    <option value={20}>20 mins</option>
                    <option value={30}>30 mins</option>
                    <option value={60}>60 mins</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                    Date Selector UI
                  </label>
                  <select
                    value={dateSelectionType}
                    onChange={(e) => {
                      setDateSelectionType(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white outline-none font-bold"
                  >
                    <option value="calendar">Full Calendar</option>
                    <option value="slider">Day Carousel</option>
                  </select>
                </div>

                <div
                  className={`p-1.5 rounded-lg border transition-all ${
                    aiModifiedFields.maxDaysInAdvance
                      ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                    Max Days Advance
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={maxDaysInAdvance}
                    onChange={(e) => {
                      setMaxDaysInAdvance(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white outline-none font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Card 2: Service Hours */}
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800/80">
                <div>
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Operating Hours & Schedule</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Define whether this service follows branch hours or has custom operational shifts.
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-primary">
                  <input
                    type="checkbox"
                    checked={useLocationHours}
                    onChange={(e) => {
                      setUseLocationHours(e.target.checked);
                      if (e.target.checked) setBusinessHoursOverride(null);
                      setIsDirty(true);
                    }}
                    className="rounded text-primary focus:ring-primary w-4 h-4"
                  />
                  <span>Inherit Branch Hours</span>
                </label>
              </div>

              {useLocationHours ? (
                <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-primary" />
                    <div>
                      <p className="text-xs font-bold text-zinc-900 dark:text-white">
                        Inheriting Schedule from: {selectedLocation?.name || 'Selected Branch'}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Operating Mon–Fri 09:00–17:00. Any changes to the branch automatically apply here.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUseLocationHours(false);
                      setIsDirty(true);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors shrink-0"
                  >
                    Customize for Service
                  </button>
                </div>
              ) : (
                <div className="pt-2">
                  <ScheduleEditor
                    schedule={businessHoursOverride || {}}
                    onChange={(sch) => {
                      setBusinessHoursOverride(sch);
                      setIsDirty(true);
                    }}
                    exceptionDates={exceptionDatesOverride}
                    onChangeExceptions={(dates: string[]) => {
                      setExceptionDatesOverride(dates);
                      setIsDirty(true);
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right Column (42%): Routing & Escalations */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
                <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Intelligent Routing & SLA</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Route tickets to qualified operators and trigger alerts when wait times breach thresholds.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Required Staff Skills / Tags
                </label>
                <input
                  type="text"
                  value={requiredSkills}
                  onChange={(e) => {
                    setRequiredSkills(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Grill Master, Senior Stylist, Certified Nurse"
                  className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-primary font-medium"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Separate tags with commas. Only staff members with these skills can be called.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                  SLA Mode
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {['Disabled', 'Standard', 'Custom'].map((m) => {
                    const isSelected = slaMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setSlaMode(m);
                          setIsDirty(true);
                        }}
                        className={`py-2 rounded-xl border font-bold text-center transition-all ${
                          isSelected
                            ? 'border-2 border-primary bg-primary/15 dark:bg-primary/25 text-primary dark:text-sky-400 ring-1 ring-primary/30 shadow-xs'
                            : 'border border-zinc-200 dark:border-zinc-700/80 bg-zinc-100/70 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 font-semibold'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {slaMode !== 'Disabled' && (
                <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
                        Warning (Mins)
                      </label>
                      <input
                        type="number"
                        min="5"
                        value={warningThresholdMins}
                        onChange={(e) => {
                          setWarningThresholdMins(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-1.5 text-xs text-zinc-900 dark:text-white outline-none font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 mb-1">
                        Breach (Mins)
                      </label>
                      <input
                        type="number"
                        min="10"
                        value={breachThresholdMins}
                        onChange={(e) => {
                          setBreachThresholdMins(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-1.5 text-xs text-zinc-900 dark:text-white outline-none font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                      Escalation WhatsApp / SMS Numbers
                    </label>
                    <input
                      type="text"
                      value={escalationPhones}
                      onChange={(e) => {
                        setEscalationPhones(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="e.g. +27821234567, +27839876543"
                      className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-primary"
                    />
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1">
                      Alerts manager mobile devices instantly if wait times exceed breach thresholds.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: ITEM CATALOG (FULL-WIDTH 100% WORKSPACE) ── */}
      {activeTab === 'catalog' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800/80">
              <div>
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-primary" />
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">
                    Structured Item Catalog
                  </h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold">
                    {catalogItems.length} Products
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Customers can select products, food items, or add-ons when joining the queue or booking online.
                </p>
              </div>

              {/* Master Catalog Switch & Scan Menu Button */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onToggleCopilot}
                  className="px-3.5 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-xs font-bold border border-sky-500/30 flex items-center gap-1.5 transition-all shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                  <span>✨ Scan Menu / Price List</span>
                </button>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-zinc-900 dark:text-white bg-zinc-100/80 dark:bg-zinc-800/80 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700">
                  <input
                    type="checkbox"
                    checked={enableCatalog}
                    onChange={(e) => {
                      setEnableCatalog(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-4 h-4 rounded text-primary focus:ring-primary"
                  />
                  <span>Enable Catalog for Service</span>
                </label>
              </div>
            </div>

            {enableCatalog ? (
              <div className="pt-4">
                <ServiceCatalogManager
                  serviceId={serviceId && serviceId !== 'new' ? serviceId : undefined}
                  currency={priceCurrency}
                />
              </div>
            ) : (
              <div className="p-12 text-center border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl mt-4 bg-zinc-50 dark:bg-zinc-900/40">
                <ShoppingBag className="w-10 h-10 text-zinc-400 dark:text-zinc-600 mx-auto mb-2 opacity-60" />
                <h4 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Item Catalog is Disabled
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mt-1 mb-4">
                  Enable the catalog to attach food menus, retail products, or add-on procedures to this service.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEnableCatalog(true);
                    setIsDirty(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-all shadow-sm"
                >
                  Enable Catalog Now
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: BOOKING QUESTIONS (60% / 40% INTERACTIVE SPLIT) ── */}
      {activeTab === 'questions' && (
        <div className="animate-in fade-in duration-200">
          <BookingQuestionsEditor
            questions={formConfig}
            onChange={(q) => {
              setFormConfig(q);
              setIsDirty(true);
            }}
            serviceName={name}
            locationName={selectedLocation?.name}
            currency={priceCurrency}
            basePrice={basePrice}
            aiUpdatedFieldIds={appliedAiDiff?.changes
              .filter((c) => c.field === 'bookingQuestion')
              .map((c) => c.newValue?.id)
              .filter(Boolean)}
          />
        </div>
      )}

      {/* ── TAB 5: ALERTS & COMMUNICATIONS ── */}
      {activeTab === 'comms' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
              <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">
                Service-Specific Communication Policy Override
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Customize reminder cadences and delivery channels for this specific service line.
              </p>
            </div>

            <label className="flex items-center gap-3 p-3.5 rounded-xl border border-border dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={inheritServiceComms}
                onChange={(e) => {
                  setInheritServiceComms(e.target.checked);
                  setIsDirty(true);
                }}
                className="w-4 h-4 rounded text-primary"
              />
              <div>
                <div className="text-xs font-bold text-on-surface dark:text-white">Inherit from Branch & Global Matrix</div>
                <div className="text-[11px] text-zinc-500">When enabled, this service automatically cascades rules from its location and tenant settings.</div>
              </div>
            </label>

            {!inheritServiceComms && (
              <div className="space-y-6 pt-2">
                <div className="space-y-3">
                  <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                    Automated Appointment Reminders for this Service:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reminder24h}
                        onChange={(e) => {
                          setReminder24h(e.target.checked);
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-zinc-900 dark:text-white">24-Hour Reminder (Email + WhatsApp)</div>
                        <div className="text-[10px] text-zinc-500">Sends appointment confirmation & reschedule link 24 hours prior.</div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reminder2h}
                        onChange={(e) => {
                          setReminder2h(e.target.checked);
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 rounded text-purple-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-zinc-900 dark:text-white">2-Hour Reminder (Web Push)</div>
                        <div className="text-[10px] text-zinc-500">Sends quick ETA and directions 2 hours before start time.</div>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                    Enabled Channels for this Service:
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={svcChannels.liveSocket}
                        onChange={(e) => {
                          setSvcChannels({ ...svcChannels, liveSocket: e.target.checked });
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span className="text-xs font-semibold">Live PWA ($0)</span>
                    </label>

                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={svcChannels.webPush}
                        onChange={(e) => {
                          setSvcChannels({ ...svcChannels, webPush: e.target.checked });
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 rounded text-purple-600"
                      />
                      <span className="text-xs font-semibold">Web Push ($0)</span>
                    </label>

                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={svcChannels.email}
                        onChange={(e) => {
                          setSvcChannels({ ...svcChannels, email: e.target.checked });
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <span className="text-xs font-semibold">Email SES ($0.0001)</span>
                    </label>

                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={svcChannels.whatsapp}
                        onChange={(e) => {
                          setSvcChannels({ ...svcChannels, whatsapp: e.target.checked });
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span className="text-xs font-semibold">WhatsApp ($0.0095)</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
