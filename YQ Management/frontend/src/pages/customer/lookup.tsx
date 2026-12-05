import { useState } from 'react';
import { Search, AlertCircle, Phone, Mail, CheckCircle2 } from 'lucide-react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { fetchApi } from '../../lib/api';

/**
 * "Find my bookings".
 *
 * SECURITY: the server never returns bookings for an arbitrary phone/email.
 * It sends the tracking links to that phone (WhatsApp) or email instead, and
 * replies with the same message whether or not anything was found. Viewing
 * and cancelling happen from the link the customer receives.
 */
export default function CustomerLookup() {
  const router = useRouter();
  const initialContact = (router.query.contact || router.query.email || router.query.phone) as string | undefined;
  const [contact, setContact] = useState(typeof initialContact === 'string' ? initialContact : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');

  const handleSubmit = async () => {
    const value = contact.trim();
    if (!value) {
      setError('Please enter a valid phone number or email address');
      return;
    }
    setLoading(true);
    setError('');
    setSentMessage('');
    try {
      const res = await fetchApi('/public-visit/lookup', {
        method: 'POST',
        body: JSON.stringify({ contact: value }),
      });
      setSentMessage(
        res?.message ||
          'If we found active bookings for this contact, we have sent the links to it.',
      );
    } catch (err: AnyFixMe) {
      setError(err?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-gray-50 dark:bg-zinc-900 py-6 sm:py-12 px-3.5 sm:px-6 lg:px-8 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <Head>
        <title>Find My Bookings | Qmova</title>
      </Head>

      <div className="max-w-xl mx-auto space-y-6 sm:space-y-8">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">
            Find your bookings
          </h1>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto">
            Enter the phone number or email you booked with. We&apos;ll send your booking links to it on WhatsApp or by email.
          </p>
        </div>

        <div className="bg-white dark:bg-zinc-800 shadow rounded-xl sm:rounded-2xl p-4 sm:p-6 border border-gray-100 dark:border-zinc-700">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-4">
            <div className="relative flex-grow">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                {contact.includes('@') ? (
                  <Mail className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400" />
                ) : (
                  <Phone className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400" />
                )}
              </div>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                className="block w-full pl-9 sm:pl-10 pr-3 py-2.5 sm:py-3 border border-gray-300 dark:border-zinc-600 rounded-lg leading-5 bg-white dark:bg-zinc-700 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm text-gray-900 dark:text-white"
                placeholder="Phone number or email (e.g. +27... or name@email.com)"
                aria-label="Phone number or email"
              />
            </div>
            <button
              onClick={handleSubmit}
              disabled={loading || !contact.trim()}
              className="inline-flex items-center justify-center px-5 sm:px-6 py-2.5 sm:py-3 border border-transparent text-sm font-semibold rounded-lg shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Sending…' : 'Send my links'}
              {!loading && <Search className="ml-1.5 sm:ml-2 -mr-1 h-4 w-4 sm:h-5 sm:w-5" />}
            </button>
          </div>

          {error && (
            <div className="mt-3 sm:mt-4 flex items-center text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-3 rounded-lg border border-red-100 dark:border-red-800/30">
              <AlertCircle className="h-4 w-4 mr-2 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {sentMessage && (
            <div className="mt-3 sm:mt-4 flex items-start text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 p-3 rounded-lg border border-emerald-100 dark:border-emerald-800/30">
              <CheckCircle2 className="h-4 w-4 mr-2 mt-0.5 shrink-0" />
              <span>{sentMessage}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
