import { toast } from 'sonner';
/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useCallback } from 'react';
import { MapPin, Clock, XCircle, Search, AlertCircle, Phone, Mail, ArrowRight } from 'lucide-react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { format } from 'date-fns';
import { fetchApi } from '../../lib/api';
import { ConfirmModal } from '../../components/modals/ConfirmModal';

export default function CustomerLookup() {
  const [phone, setPhone] = useState('');
  const [visits, setVisits] = useState<AnyFixMe[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [cancelToken, setCancelToken] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const router = useRouter();

  const handleSearch = useCallback(async (contactQuery: string = phone) => {
    if (!contactQuery.trim()) {
      setError('Please enter a valid phone number or email address');
      return;
    }

    setLoading(true);
    setError('');
    
    try {
      const data = await fetchApi(`/public-visit/lookup?contact=${encodeURIComponent(contactQuery.trim())}`);
      if (!data) throw new Error('Failed to find tickets');
      setVisits(Array.isArray(data) ? data : []);
      setSearched(true);
    } catch (err: AnyFixMe) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [phone]);

  // If a phone or email query param is provided in the URL, search immediately
  useEffect(() => {
    const initialContact = (router.query.contact || router.query.email || router.query.phone) as string | undefined;
    if (initialContact && typeof initialContact === 'string') {
      setPhone(initialContact);
      handleSearch(initialContact);
    }
  }, [router.query.contact, router.query.email, router.query.phone, handleSearch]);

  const handleCancel = (accessToken: string) => {
    setCancelToken(accessToken);
  };

  const executeCancelTicket = async () => {
    if (!cancelToken) return;
    setIsCancelling(true);
    try {
      await fetchApi(`/public-visit/${cancelToken}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancelReason: 'Cancelled by customer' }),
      });
      toast.success('Ticket cancelled successfully');
      setCancelToken(null);
      handleSearch();
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to cancel ticket');
    } finally {
      setIsCancelling(false);
    }
  };

  const getStateColor = (state: string) => {
    switch (state) {
      case 'WAITING':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'SERVING':
      case 'IN_SERVICE':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'SCHEDULED':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'CANCELLED':
      case 'MISSED':
      case 'NO_SHOW':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'COMPLETED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const activeStates = ['WAITING', 'CHECKED_IN', 'IN_SERVICE', 'SCHEDULED', 'CREATED'];
  const activeTickets = visits
    .filter(v => activeStates.includes(v.currentState))
    .sort((a, b) => {
      // Prioritize scheduled time coming up soon
      if (a.scheduledTime && b.scheduledTime) {
        return new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime();
      }
      if (a.scheduledTime) return -1;
      if (b.scheduledTime) return 1;
      return 0;
    });

  const pastTickets = visits.filter(v => !activeStates.includes(v.currentState));

  return (
    <div className="min-h-[100dvh] bg-gray-50 dark:bg-zinc-900 py-6 sm:py-12 px-3.5 sm:px-6 lg:px-8 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <Head>
        <title>Find My Tickets | Qmova</title>
      </Head>

      <div className="max-w-3xl mx-auto space-y-6 sm:space-y-8">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">
            Find Your Tickets
          </h1>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto">
            Enter your phone number or email address to view and manage your active queue tickets.
          </p>
        </div>

        <div className="bg-white dark:bg-zinc-800 shadow rounded-xl sm:rounded-2xl p-4 sm:p-6 border border-gray-100 dark:border-zinc-700">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-4">
            <div className="relative flex-grow">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                {phone.includes('@') ? (
                  <Mail className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400" />
                ) : (
                  <Phone className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400" />
                )}
              </div>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                className="block w-full pl-9 sm:pl-10 pr-3 py-2.5 sm:py-3 border border-gray-300 dark:border-zinc-600 rounded-lg leading-5 bg-white dark:bg-zinc-700 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-xs sm:text-sm text-gray-900 dark:text-white"
                placeholder="Enter phone number or email (e.g. +27... or name@email.com)"
              />
            </div>
            <button
              onClick={() => handleSearch()}
              disabled={loading || !phone.trim()}
              className="inline-flex items-center justify-center px-5 sm:px-6 py-2.5 sm:py-3 border border-transparent text-xs sm:text-sm font-semibold rounded-lg shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Searching...' : 'Search'}
              {!loading && <Search className="ml-1.5 sm:ml-2 -mr-1 h-4 w-4 sm:h-5 sm:w-5" />}
            </button>
          </div>
          {error && (
            <div className="mt-3 sm:mt-4 flex items-center text-xs sm:text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-2.5 sm:p-3 rounded-lg border border-red-100 dark:border-red-800/30">
              <AlertCircle className="h-4 w-4 mr-2 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {searched && !loading && (
          <div className="space-y-12">
            
            {/* Active Tickets Section */}
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center justify-between mb-6">
                Active Tickets
                <span className="bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 text-sm py-1 px-3 rounded-full border border-gray-200 dark:border-zinc-700">
                  {activeTickets.length} found
                </span>
              </h2>

              {activeTickets.length === 0 ? (
                <div className="text-center py-16 bg-white dark:bg-zinc-800 rounded-xl border border-gray-100 dark:border-zinc-700 shadow-sm">
                  <div className="mx-auto w-16 h-16 bg-gray-50 dark:bg-zinc-700/50 rounded-full flex items-center justify-center mb-4">
                    <Search className="h-8 w-8 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white">No active tickets</h3>
                  <p className="mt-1 text-gray-500 dark:text-gray-400">We couldn&apos;t find any active tickets for this phone number.</p>
                </div>
              ) : (
                <div className="grid gap-6">
                  {activeTickets.map((visit) => (
                    <TicketCard key={visit.id} visit={visit} getStateColor={getStateColor} handleCancel={handleCancel} />
                  ))}
                </div>
              )}
            </div>

            {/* Past Tickets Section */}
            {pastTickets.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center justify-between mb-6">
                  Past Tickets
                  <span className="bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 text-sm py-1 px-3 rounded-full border border-gray-200 dark:border-zinc-700">
                    {pastTickets.length} found
                  </span>
                </h2>
                <div className="grid gap-6 opacity-75">
                  {pastTickets.map((visit) => (
                    <TicketCard key={visit.id} visit={visit} getStateColor={getStateColor} handleCancel={handleCancel} />
                  ))}
                </div>
              </div>
            )}
            
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!cancelToken}
        onClose={() => setCancelToken(null)}
        onConfirm={executeCancelTicket}
        title="Cancel Ticket"
        description="Are you sure you want to cancel this ticket? This action cannot be undone."
        confirmText="Yes, Cancel Ticket"
        variant="danger"
        isLoading={isCancelling}
      />
    </div>
  );
}

function TicketCard({ visit, getStateColor, handleCancel }: { visit: AnyFixMe, getStateColor: (s: string) => string, handleCancel: (token: string) => void }) {
  const isCancellable = ['WAITING', 'SCHEDULED', 'CREATED'].includes(visit.currentState);
  
  return (
    <div className="bg-white dark:bg-zinc-800 shadow-sm rounded-xl sm:rounded-2xl overflow-hidden border border-gray-100 dark:border-zinc-700 hover:shadow-md transition-shadow">
      <div className="p-4 sm:p-6">
        <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2.5 mb-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <span className={`px-2.5 sm:px-3 py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold uppercase tracking-wider rounded-full border ${getStateColor(visit.currentState)}`}>
              {visit.currentState}
            </span>
            <span className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">
              Token: <strong className="text-gray-900 dark:text-white font-mono">{visit.displayId}</strong>
            </span>
          </div>
          <a 
            href={`/customer/status/${visit.accessToken}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center shrink-0"
          >
            <span>View Live Status</span> <ArrowRight className="ml-1 h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-4 sm:mb-6">
          <div className="flex items-start">
            <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400 mt-0.5 mr-2.5 sm:mr-3 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-gray-900 dark:text-white truncate">{visit.queue?.location?.name || 'Main Location'}</p>
              <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 truncate">{visit.queue?.name}</p>
            </div>
          </div>
          <div className="flex items-start">
            <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400 mt-0.5 mr-2.5 sm:mr-3 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-gray-900 dark:text-white truncate">
                {visit.scheduledTime 
                  ? `Scheduled: ${format(new Date(visit.scheduledTime), 'MMM d, h:mm a')}` 
                  : 'Walk-in'}
              </p>
              {visit.waitingStart && (
                <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 truncate">
                  Joined at {format(new Date(visit.waitingStart), 'h:mm a')}
                </p>
              )}
            </div>
          </div>
        </div>

        {isCancellable && (
          <div className="border-t border-gray-100 dark:border-zinc-700 pt-3 sm:pt-4 flex justify-end">
            <button
              onClick={() => handleCancel(visit.accessToken)}
              className="w-full sm:w-auto inline-flex items-center justify-center px-3.5 sm:px-4 py-2 border border-red-300 dark:border-red-800 shadow-sm text-xs sm:text-sm font-medium rounded-lg text-red-700 dark:text-red-400 bg-white dark:bg-transparent hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 transition-colors"
            >
              <XCircle className="mr-1.5 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span>Cancel Ticket</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
