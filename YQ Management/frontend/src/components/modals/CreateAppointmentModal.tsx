import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, QrCode, ListOrdered, Info } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { usePlan } from '../../hooks/usePlan';
import { QuotaExhaustedModal } from '../QuotaExhaustedModal';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { detectCountryCode, getInitialCountryIso } from '../../lib/country-codes';

interface CreateAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Pre-fill from a calendar click: local date (yyyy-MM-dd) and time (HH:mm). */
  initialDate?: string;
  initialTime?: string;
  initialLocationId?: string | null;
}

export function CreateAppointmentModal({ isOpen, onClose, initialDate, initialTime, initialLocationId }: CreateAppointmentModalProps) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [accompanyingGuests, setAccompanyingGuests] = useState(0);
  
  const [isBlockMode, setIsBlockMode] = useState(false);
  const [isCustomTime, setIsCustomTime] = useState(false);
  
  const [locationId, setLocationId] = useState('');
  const [queueId, setQueueId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [notes, setNotes] = useState('');
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => getInitialCountryIso());
  
  const queryClient = useQueryClient();
  const plan = usePlan();

  // Apply calendar pre-fill each time the modal opens (adjust state during render).
  const [wasOpen, setWasOpen] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen && initialDate) {
      setScheduledDate(initialDate);
      if (initialTime) {
        setIsCustomTime(true);
        setScheduledTime(initialTime);
      }
      if (initialLocationId && initialLocationId !== 'all') setLocationId(initialLocationId);
    }
  }

  const createCustomerMutation = useMutation({
    mutationFn: (data: AnyFixMe) => fetchApi('/customer', { method: 'POST', body: JSON.stringify(data) })
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isOpen,
  });

  React.useEffect(() => {
    if (isOpen) {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('qmova_scanner_country');
        if (saved) {
          setDefaultCountry(saved);
        } else {
          detectCountryCode().then(country => {
            if (country) setDefaultCountry(country.country);
          });
        }
      }
      
      if (locations.length === 1 && !locationId) {
        setLocationId(locations[0].id);
      }
    }
  }, [isOpen, locations, locationId]);

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const { data: queues = [] } = useQuery({
    queryKey: ['queues'],
    queryFn: () => fetchApi('/queue'),
    enabled: isOpen,
  });

  const { data: availableSlots = [], isLoading: isLoadingSlots } = useQuery({
    queryKey: ['slots', queueId, serviceId, scheduledDate],
    queryFn: () => {
      if (queueId) return fetchApi(`/queue/${queueId}/slots?date=${scheduledDate}`);
      if (serviceId) return fetchApi(`/service/${serviceId}/slots?date=${scheduledDate}`);
      return Promise.resolve([]);
    },
    enabled: (!!queueId || !!serviceId) && !!scheduledDate,
  });

  const createMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/appointments', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      toast.success('Appointment created successfully');
      handleClose();
    },
    onError: () => toast.error('Error creating appointment'),
  });

  const handleClose = () => {
    setName('');
    setAge('');
    setPhone('');
    setEmail('');
    setAccompanyingGuests(0);
    setLocationId('');
    setQueueId('');
    setServiceId('');
    setScheduledDate('');
    setScheduledTime('');
    setNotes('');
    setIsBlockMode(false);
    onClose();
  };

  const selectedService = services.find((s: AnyFixMe) => s.id === serviceId);
  const flowSteps = selectedService?.template?.steps?.sort((a: any, b: any) => a.order - b.order) || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationId || !serviceId || !scheduledDate || !scheduledTime) return;
    if (!isBlockMode && !name) return;
    
    try {
      const service = services.find((s: AnyFixMe) => s.id === serviceId);
      const duration = service?.expectedDuration || 15;
      
      let scheduledStart: Date;
      let scheduledEnd: Date;

      if ((queueId || serviceId) && !isCustomTime) {
        // scheduledTime is a full ISO string from the slots endpoint
        scheduledStart = new Date(scheduledTime);
        scheduledEnd = new Date(scheduledStart.getTime() + duration * 60000);
      } else {
        scheduledStart = new Date(`${scheduledDate}T${scheduledTime}:00`);
        scheduledEnd = new Date(scheduledStart.getTime() + duration * 60000);
      }

      let customerId: string | undefined;

      if (!isBlockMode) {
        // 1. Create or find customer
        const customer = await createCustomerMutation.mutateAsync({
          name,
          phone: phone || undefined,
          email: email || undefined,
        });
        customerId = customer.id;
      }
      
      // 2. Create appointment or block
      await createMutation.mutateAsync({
        customerId,
        locationId,
        ...(queueId ? { queueId } : {}),
        serviceId,
        customerNotes: notes,
        scheduledStart: scheduledStart.toISOString(),
        scheduledEnd: scheduledEnd.toISOString(),
        bookingSource: 'APPOINTMENT',
        status: isBlockMode ? 'BLOCKED' : 'CONFIRMED',
        accompanyingGuests,
        ...(age && !isBlockMode ? { formData: { age } } : {})
      });
    } catch (error) {
      toast.error('Failed to create appointment');
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  if (plan.isAtTokenLimit) {
    return (
      <QuotaExhaustedModal
        type="tokens"
        isOpen={isOpen}
        onClose={onClose}
        usage={plan.usage.tokensToday}
        limit={plan.limits.maxTokens}
        planName={plan.planName}
      />
    );
  }

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 bg-zinc-950/40 dark:bg-black/80 backdrop-blur-md z-[90] flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl my-auto">
            <div className="flex justify-between items-center p-5 sm:p-6 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/20 shrink-0">
              <div className="flex items-center gap-3 sm:gap-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">New Appointment</h2>
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    router.push('/dashboard/scan');
                  }}
                  className="flex items-center gap-2 px-3.5 py-1.5 sm:px-4 sm:py-2 bg-indigo-600 dark:bg-indigo-500 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-all active:scale-[0.98]"
                >
                  <QrCode className="w-4 h-4" /> Scan QR
                </button>
              </div>
              <button 
                type="button"
                onClick={handleClose}
                className="p-2 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-gray-500 dark:text-zinc-400" />
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              
              {!isBlockMode && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">Name <span className="text-red-500">*</span></label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="John Doe"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">Phone</label>
                      <PhoneInput
                        international
                        defaultCountry={defaultCountry}
                        value={phone}
                        onChange={(v: AnyFixMe) => setPhone(v || '')}
                        className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus-within:ring-2 focus-within:ring-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">Email</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="john@example.com"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">Age</label>
                      <input
                        type="number"
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="25"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-1">Accompanying Guests</label>
                      <input
                        type="number"
                        min="0"
                        value={accompanyingGuests}
                        onChange={(e) => setAccompanyingGuests(parseInt(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-2">Location <span className="text-red-500">*</span></label>
                <select 
                  value={locationId}
                  onChange={(e) => {
                    setLocationId(e.target.value);
                    setQueueId('');
                    setServiceId('');
                  }}
                  className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all appearance-none"
                  required
                >
                  <option value="">Select a location</option>
                  {locations.map((l: AnyFixMe) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-2">Service <span className="text-red-500">*</span></label>
                <select 
                  value={serviceId}
                  onChange={(e) => {
                    setServiceId(e.target.value);
                    setQueueId('');
                  }}
                  className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all appearance-none"
                  required
                  disabled={!locationId}
                >
                  <option value="">Select a service</option>
                  {services
                    .filter((s: AnyFixMe) => !s.locationId || s.locationId === locationId)
                    .map((s: AnyFixMe) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.expectedDuration} min)</option>
                  ))}
                </select>

                {/* Service Flow Preview */}
                {serviceId && (
                  <div className="mt-3">
                    {flowSteps.length > 0 ? (
                      <div className="bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 rounded-xl p-3">
                        <div className="flex items-center gap-2 mb-2">
                          <ListOrdered className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                            Service Flow: {flowSteps.length} step{flowSteps.length !== 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {flowSteps.map((step: AnyFixMe, i: number) => (
                            <span
                              key={step.id}
                              className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                                step.isOptional
                                  ? 'bg-indigo-100/80 text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-300'
                                  : 'bg-indigo-200 text-indigo-800 dark:bg-indigo-800/60 dark:text-indigo-200'
                              }`}
                            >
                              {i + 1}. {step.name}{step.isOptional ? ' *' : ''}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-indigo-500 dark:text-indigo-400 mt-1.5">* Optional steps can be skipped by the customer or staff</p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-100 dark:bg-white/5 rounded-xl p-3 border border-gray-200 dark:border-white/10">
                        <Info className="w-4 h-4 shrink-0" />
                        <p>This service does not have a multi-step flow configured.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-2">Queue (Optional)</label>
                <select 
                  value={queueId}
                  onChange={(e) => setQueueId(e.target.value)}
                  className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all appearance-none"
                  disabled={!serviceId}
                >
                  <option value="">No specific queue</option>
                  {(() => {
                    const selectedService = services.find((s: AnyFixMe) => s.id === serviceId);
                    if (!selectedService || !selectedService.queues) return null;
                    return selectedService.queues
                      .filter((q: AnyFixMe) => q.allowAppointments && (!q.locationId || q.locationId === locationId) && q.status === 'ACTIVE')
                      .map((q: AnyFixMe) => (
                      <option key={q.id} value={q.id}>{q.name}</option>
                    ));
                  })()}
                </select>
              </div>

              <div className="flex bg-gray-100 dark:bg-black/30 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setIsBlockMode(false)}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${!isBlockMode ? 'bg-white dark:bg-zinc-800 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}
                >
                  Appointment
                </button>
                <button
                  type="button"
                  onClick={() => setIsBlockMode(true)}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${isBlockMode ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}
                >
                  Block Time
                </button>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-2">Date <span className="text-red-500">*</span></label>
                  <input 
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    required
                  />
                </div>
                <div>
                  
                  <div className="flex justify-between items-center mb-2">
                    <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300">Time <span className="text-red-500">*</span></label>
                    <button
                      type="button"
                      onClick={() => { setIsCustomTime(!isCustomTime); setScheduledTime(''); }}
                      className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                    >
                      {isCustomTime ? 'View Slots' : 'Custom Time'}
                    </button>
                  </div>
                  {(queueId || serviceId) && scheduledDate && !isCustomTime ? (

                    <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                      {isLoadingSlots ? (
                        <p className="col-span-3 text-sm text-center text-gray-500">Loading slots...</p>
                      ) : availableSlots.length === 0 ? (
                        <p className="col-span-3 text-sm text-center text-red-500">No slots available.</p>
                      ) : (
                        availableSlots.map((slot: string) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setScheduledTime(slot)}
                            className={`p-2 rounded-lg text-sm font-bold transition-colors ${scheduledTime === slot ? 'bg-indigo-600 text-white shadow-md border-transparent' : 'bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20 text-gray-900 dark:text-white'}`}
                          >
                            {new Date(slot).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </button>
                        ))
                      )}
                    </div>
                  ) : (
                    <input 
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all h-[46px]"
                      required
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300 mb-2">{isBlockMode ? 'Reason (Internal)' : 'Notes (Optional)'}</label>
                <textarea 
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-white dark:bg-black/50 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all min-h-[80px]"
                  placeholder={isBlockMode ? 'e.g. Lunch break, Maintenance' : 'Optional notes...'}
                />
              </div>
              </div>

              <div className="shrink-0 p-4 sm:p-5 flex justify-end gap-3 border-t border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-black/20">
                <button 
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl font-medium transition-colors text-sm"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={createMutation.isPending || !locationId || !serviceId || (!isBlockMode && !name) || !scheduledDate || !scheduledTime}
                  className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium transition-colors shadow-[0_0_15px_rgba(79,70,229,0.3)] disabled:opacity-50 text-sm"
                >
                  {createMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  {createMutation.isPending ? 'Saving...' : isBlockMode ? 'Confirm Blockout' : 'Create Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
