import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  QrCode,
  RefreshCw,
  User,
} from 'lucide-react';
import { fetchApi } from '../../lib/api';

interface KioskQueue {
  id: string;
  name: string;
  services?: Array<{ id: string; name: string }>;
}

interface IssuedTicket {
  id: string;
  displayId?: string;
  accessToken: string;
}

export default function Kiosk() {
  const router = useRouter();
  const { tenantId } = router.query as { tenantId?: string };

  const [tenant, setTenant] = useState<any>(null);
  const [queues, setQueues] = useState<KioskQueue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [loadingQueues, setLoadingQueues] = useState<boolean>(true);
  const [resetCountdown, setResetCountdown] = useState<number>(15);

  const [contactMode, setContactMode] = useState<'phone' | 'email'>('phone');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedTicket, setIssuedTicket] = useState<IssuedTicket | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    setLoadingQueues(true);
    Promise.all([
      fetchApi(`/tenant/public/id/${tenantId}`).catch(() => null),
      fetchApi(`/queue/public/tenant/${tenantId}`).catch(() => []),
    ])
      .then(([tenantData, queuesData]) => {
        if (tenantData) setTenant(tenantData);
        const list = Array.isArray(queuesData) ? queuesData : [];
        setQueues(list);
        if (list.length > 0) {
          setSelectedQueueId(list[0].id);
          if (list[0].services?.length === 1) {
            setSelectedServiceId(list[0].services[0].id);
          }
        }
      })
      .finally(() => setLoadingQueues(false));
  }, [tenantId]);

  useEffect(() => {
    if (!issuedTicket) return;
    setResetCountdown(15);
    const interval = setInterval(() => {
      setResetCountdown((c) => {
        if (c <= 1) {
          clearInterval(interval);
          setIssuedTicket(null);
          setCustomerName('');
          setPhone('');
          setEmail('');
          setError('');
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [issuedTicket]);

  const handleKeyPress = (num: string) => {
    if (phone.length < 16) setPhone((prev) => prev + num);
  };

  const handleBackspace = () => {
    setPhone((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedQueueId) {
      setError('No active queue is currently available.');
      return;
    }
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (contactMode === 'phone' && cleanPhone.length < 5) {
      setError('Please enter a valid mobile / WhatsApp number.');
      return;
    }
    if (contactMode === 'email' && (!cleanEmail.includes('@') || !cleanEmail.includes('.'))) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const data = await fetchApi(`/public-visit/queue/${selectedQueueId}/join`, {
        method: 'POST',
        body: JSON.stringify({
          name: customerName.trim() || 'Walk-in Guest',
          ...(selectedServiceId ? { serviceId: selectedServiceId } : {}),
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          ...(cleanEmail ? { email: cleanEmail } : {}),
        }),
      });
      setIssuedTicket(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to join queue. Please check with reception.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const primaryColor = tenant?.branding?.primaryColor || '#4f46e5';

  if (issuedTicket) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const liveStatusUrl = `${origin}/customer/status/${issuedTicket.accessToken || issuedTicket.id}`;

    return (
      <div className="min-h-screen bg-emerald-50 dark:bg-zinc-950 flex items-center justify-center p-6">
        <Head>
          <title>{tenant?.name ? `${tenant.name} — Ticket Issued` : 'Ticket Issued'}</title>
        </Head>
        <div className="bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-zinc-800 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">Your Ticket Number</p>
            <h1 className="text-5xl font-black font-mono text-zinc-900 dark:text-white mt-1">
              {issuedTicket.displayId || issuedTicket.id.slice(0, 6).toUpperCase()}
            </h1>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-zinc-200 inline-block shadow-xs">
            <QRCodeSVG value={liveStatusUrl} size={170} level="M" />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
              Scan with your phone camera for live tracking
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Enable lock-screen push notifications on your phone. A digital confirmation was also sent via{' '}
              {email ? 'Email' : 'WhatsApp'}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setIssuedTicket(null);
              setCustomerName('');
              setPhone('');
              setEmail('');
            }}
            className="w-full py-3.5 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: primaryColor }}
          >
            <RefreshCw className="w-4 h-4" />
            Done — Next Customer ({resetCountdown}s)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-6 select-none">
      <Head>
        <title>{tenant?.name ? `${tenant.name} | Self-Service Kiosk` : 'Self-Service Kiosk'}</title>
      </Head>

      <div className="max-w-lg w-full bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-7 sm:p-8 rounded-3xl shadow-xl space-y-6">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-xs font-bold mb-1">
            <QrCode className="w-3.5 h-3.5" />
            {tenant?.name || 'Self-Service Check-In'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">
            Join the Queue
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400">
            Get your digital ticket via QR scan, Email, or WhatsApp.
          </p>
        </div>

        {loadingQueues ? (
          <div className="py-12 flex flex-col items-center gap-2 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin" />
            <span className="text-xs font-medium">Loading active queues...</span>
          </div>
        ) : queues.length === 0 ? (
          <div className="py-10 text-center text-sm text-zinc-500 bg-zinc-50 dark:bg-zinc-800/60 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-700">
            No open walk-in queues right now. Please ask reception for assistance.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {queues.length > 1 && (
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 uppercase tracking-wider mb-1.5">
                  Select Queue
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {queues.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setSelectedQueueId(q.id)}
                      className={`p-3 rounded-xl border text-left text-xs font-bold transition-all ${
                        selectedQueueId === q.id
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {q.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Customer Name */}
            <div className="relative">
              <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your Name (optional)"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 text-sm text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Channel Mode Toggle */}
            <div className="flex p-1 bg-gray-100 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setContactMode('phone');
                  setError('');
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                  contactMode === 'phone'
                    ? 'bg-white dark:bg-zinc-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-500'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Mobile / WhatsApp
              </button>
              <button
                type="button"
                onClick={() => {
                  setContactMode('email');
                  setError('');
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                  contactMode === 'email'
                    ? 'bg-white dark:bg-zinc-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-500'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Email Address
              </button>
            </div>

            {contactMode === 'phone' ? (
              <>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {['+27', '+1', '+44', '+91', '+234', '+'].map((prefix) => (
                    <button
                      key={prefix}
                      type="button"
                      onClick={() =>
                        setPhone((prev) =>
                          prefix === '+'
                            ? prev.startsWith('+')
                              ? prev
                              : `+${prev}`
                            : prev.startsWith(prefix)
                              ? prev
                              : `${prefix}${prev.replace(/^\+/, '')}`,
                        )
                      }
                      className="min-h-9 px-3 py-1 rounded-lg border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-xs font-mono font-bold text-gray-800 dark:text-zinc-200 cursor-pointer"
                    >
                      {prefix}
                    </button>
                  ))}
                </div>
                <div className="text-2xl sm:text-3xl font-mono bg-gray-100 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 p-4 rounded-xl min-h-[64px] flex items-center justify-center tracking-widest text-gray-900 dark:text-white">
                  {phone ? (
                    phone
                  ) : (
                    <span className="text-gray-400 text-base flex items-center gap-2 font-sans tracking-normal">
                      <Phone className="w-4 h-4" /> Tap digits below
                    </span>
                  )}
                </div>

                {(() => {
                  const selectedQ = queues.find((q) => q.id === selectedQueueId);
                  if (!selectedQ?.services || selectedQ.services.length <= 1) return null;
                  return (
                    <div className="space-y-1.5 text-left">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        Select Service
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedQ.services.map((svc) => (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => setSelectedServiceId(svc.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              selectedServiceId === svc.id
                                ? 'text-white border-transparent'
                                : 'bg-gray-50 dark:bg-zinc-800 border-gray-200 dark:border-zinc-700 text-gray-800 dark:text-zinc-200'
                            }`}
                            style={
                              selectedServiceId === svc.id
                                ? { backgroundColor: primaryColor }
                                : undefined
                            }
                          >
                            {svc.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-3 gap-3">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleKeyPress(num.toString())}
                      className="text-2xl py-4 bg-gray-50 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-900 dark:text-white rounded-xl font-semibold transition-colors"
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="text-base py-4 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 rounded-xl font-bold transition-colors"
                  >
                    DEL
                  </button>
                  <button
                    type="button"
                    onClick={() => handleKeyPress('0')}
                    className="text-2xl py-4 bg-gray-50 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-900 dark:text-white rounded-xl font-semibold transition-colors"
                  >
                    0
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || phone.length < 5}
                    className="text-base py-4 text-white rounded-xl font-bold transition-opacity disabled:opacity-40"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {isSubmitting ? '...' : 'GO'}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-4 py-4 rounded-xl bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 text-base font-medium text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={isSubmitting || !email.includes('@')}
                  className="w-full py-4 text-white rounded-xl font-bold text-base transition-opacity disabled:opacity-40"
                  style={{ backgroundColor: primaryColor }}
                >
                  {isSubmitting ? 'Issuing Ticket...' : 'Get My Digital Ticket →'}
                </button>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400 text-center font-medium bg-red-50 dark:bg-red-950/30 p-2.5 rounded-xl">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
