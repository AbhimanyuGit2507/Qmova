import React, { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Clock,
  Lock,
  Play,
  QrCode,
  ShieldCheck,
  Sparkles,
  Tv,
  Wifi,
} from 'lucide-react';
import { LANDING_EASE, LANDING_HERO_BG, LANDING_SPRING } from '@/config/qmova-landing-assets';

export type SandboxIndustryKey = 'clinic' | 'salon' | 'school' | 'restaurant';
type RowStatus = 'Waiting' | 'Checked In' | 'In Progress' | 'Done' | 'NEW JUST NOW';

interface SandboxRow {
  id: string;
  name: string;
  code: string;
  type: string;
  staff: string;
  eta: string;
  channel: 'Online Booking' | 'QR Walk-In';
  status: RowStatus;
}

interface IndustryPreset {
  tabLabel: string;
  url: string;
  title: string;
  visitLabel: string;
  staffLabel: string;
  guestLabel: string;
  thType: string;
  thStaff: string;
  defaultName: string;
  visits: string[];
  staff: string[];
  online: number;
  walkin: number;
  avgWait: string;
  journeyHint: string;
  rows: SandboxRow[];
}

const INDUSTRY_PRESETS: Record<SandboxIndustryKey, IndustryPreset> = {
  clinic: {
    tabLabel: 'Clinic & Dental',
    url: 'book.clearviewclinic.com',
    title: 'ClearView Clinic',
    visitLabel: 'Visit Type',
    staffLabel: 'Practitioner',
    guestLabel: 'Patient Name',
    thType: 'Visit Type',
    thStaff: 'Practitioner',
    defaultName: 'Sarah Jenkins',
    visits: ['Dental Checkup', 'General Consultation', 'Lab Blood Test', 'Pediatric Follow-Up'],
    staff: ['Dr. Priya Nair', 'Dr. David Patel', 'Dr. Elena Rostova'],
    online: 16,
    walkin: 8,
    avgWait: '7m',
    journeyHint: 'Triage → Doctor → Lab → Pharmacy',
    rows: [
      { id: 'c1', code: 'QM-101', name: 'Sarah Jenkins', type: 'Dental Checkup', staff: 'Dr. Priya Nair', eta: 'Now', channel: 'Online Booking', status: 'Checked In' },
      { id: 'c2', code: 'QM-102', name: 'David Mokoena', type: 'General Consult', staff: 'Dr. David Patel', eta: '6m', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 'c3', code: 'QM-103', name: 'Chloe Dupont', type: 'Consultation', staff: 'Dr. Priya Nair', eta: 'Active', channel: 'Online Booking', status: 'In Progress' },
      { id: 'c4', code: 'QM-104', name: 'Arjun Mehta', type: 'Lab Blood Test', staff: 'Dr. David Patel', eta: '11m', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
  salon: {
    tabLabel: 'Salon & Barber',
    url: 'book.crownandblade.co',
    title: 'Crown & Blade',
    visitLabel: 'Service & Add-On',
    staffLabel: 'Stylist',
    guestLabel: 'Client Name',
    thType: 'Service',
    thStaff: 'Stylist',
    defaultName: 'Liam Carter',
    visits: ['Haircut + Beard Trim', 'Color & Blowout', 'Skin Fade', 'Keratin Treatment'],
    staff: ['Alex Rivera', 'Maya Lin', 'Devon Brooks'],
    online: 19,
    walkin: 11,
    avgWait: '9m',
    journeyHint: 'Check-In → Wash → Chair → Checkout',
    rows: [
      { id: 's1', code: 'CB-201', name: 'Liam Carter', type: 'Haircut + Beard', staff: 'Alex Rivera', eta: 'Active', channel: 'Online Booking', status: 'In Progress' },
      { id: 's2', code: 'CB-202', name: 'Zoe Nkosi', type: 'Color & Blowout', staff: 'Maya Lin', eta: 'Now', channel: 'Online Booking', status: 'Checked In' },
      { id: 's3', code: 'CB-203', name: 'Rohan Verma', type: 'Skin Fade', staff: 'Devon Brooks', eta: '8m', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 's4', code: 'CB-204', name: 'Hannah Brooks', type: 'Blowout', staff: 'Maya Lin', eta: '14m', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
  school: {
    tabLabel: 'School & Campus',
    url: 'events.oakridgeacademy.edu',
    title: 'Oakridge Academy',
    visitLabel: 'Campus Desk',
    staffLabel: 'Department / Advisor',
    guestLabel: 'Parent / Student',
    thType: 'Department',
    thStaff: 'Advisor',
    defaultName: 'R. Patel (Parent)',
    visits: ['Admissions Interview', 'Grade 9 Parent-Teacher', 'Bursar & Fees Desk', 'Campus Tour'],
    staff: ['Ms. K. Dlamini', 'Mr. T. Sharma', 'Admissions Desk 2'],
    online: 142,
    walkin: 64,
    avgWait: '4m',
    journeyHint: 'Gate QR → Admissions → Bursar',
    rows: [
      { id: 'sc1', code: 'OA-401', name: 'R. Patel', type: 'Admissions', staff: 'Ms. K. Dlamini', eta: 'Now', channel: 'Online Booking', status: 'Checked In' },
      { id: 'sc2', code: 'OA-402', name: 'S. Naidoo', type: 'Bursar & Fees', staff: 'Desk 2', eta: '5m', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 'sc3', code: 'OA-403', name: 'M. Botha', type: 'Parent-Teacher', staff: 'Mr. T. Sharma', eta: 'Active', channel: 'Online Booking', status: 'In Progress' },
      { id: 'sc4', code: 'OA-404', name: 'L. Mensah', type: 'Campus Tour', staff: 'Ms. K. Dlamini', eta: '9m', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
  restaurant: {
    tabLabel: 'Restaurant & Cafe',
    url: 'tables.verandabistro.com',
    title: 'Veranda Bistro',
    visitLabel: 'Party Size',
    staffLabel: 'Seating Area',
    guestLabel: 'Guest Name',
    thType: 'Party',
    thStaff: 'Seating',
    defaultName: 'Daniel Brooks',
    visits: ['Party of 2', 'Party of 4', 'Party of 6 (Group)', 'Private Patio (8+)'],
    staff: ['Indoor Main', 'Garden Patio', 'Chef Counter'],
    online: 28,
    walkin: 19,
    avgWait: '12m',
    journeyHint: 'Door QR → Host Stand → Table Ready',
    rows: [
      { id: 'r1', code: 'VB-081', name: 'Daniel Brooks', type: 'Party of 4', staff: 'Garden Patio', eta: 'Now', channel: 'Online Booking', status: 'Checked In' },
      { id: 'r2', code: 'VB-082', name: 'Priya Singh', type: 'Party of 2', staff: 'Indoor Main', eta: '10m', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 'r3', code: 'VB-083', name: 'Marcus Chen', type: 'Party of 6', staff: 'Garden Patio', eta: 'Active', channel: 'Online Booking', status: 'In Progress' },
      { id: 'r4', code: 'VB-084', name: 'Elena Rossi', type: 'Party of 2', staff: 'Chef Counter', eta: '15m', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
};

const INDUSTRY_ORDER: SandboxIndustryKey[] = ['clinic', 'salon', 'school', 'restaurant'];
const STATUS_CYCLE: Array<'Waiting' | 'Checked In' | 'In Progress' | 'Done'> = [
  'Waiting',
  'Checked In',
  'In Progress',
  'Done',
];

function statusBadgeClass(status: RowStatus): string {
  if (status === 'NEW JUST NOW')
    return 'bg-[#059669] text-white border-[#059669] shadow-[0_3px_10px_-2px_rgba(5,150,105,0.45)]';
  if (status === 'Checked In') return 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';
  if (status === 'In Progress') return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
  if (status === 'Done') return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
  return 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';
}

export default function HeroSection({
  defaultIndustry = 'clinic',
}: {
  defaultIndustry?: SandboxIndustryKey;
}) {
  const [activeIndustry, setActiveIndustry] = useState<SandboxIndustryKey>(defaultIndustry);
  const [phoneMode, setPhoneMode] = useState<'online' | 'qr'>('online');
  const [sandboxState, setSandboxState] = useState<Record<SandboxIndustryKey, IndustryPreset>>(() =>
    structuredClone(INDUSTRY_PRESETS)
  );
  const [selectedVisit, setSelectedVisit] = useState(INDUSTRY_PRESETS[defaultIndustry].visits[0]);
  const [selectedStaff, setSelectedStaff] = useState(INDUSTRY_PRESETS[defaultIndustry].staff[0]);
  const [guestName, setGuestName] = useState(INDUSTRY_PRESETS[defaultIndustry].defaultName);
  const [ticketCounter, setTicketCounter] = useState(105);
  const [phoneTicketPass, setPhoneTicketPass] = useState<{
    code: string;
    name: string;
    eta: string;
  } | null>(null);
  const [toast, setToast] = useState({
    title: 'WhatsApp & Email Synced',
    meta: '#QM-104 · 5-min alert active',
    ping: false,
  });
  const sandboxRef = useRef<HTMLDivElement>(null);

  const currentPreset = sandboxState[activeIndustry];

  const handleIndustryChange = (key: SandboxIndustryKey) => {
    setActiveIndustry(key);
    const preset = INDUSTRY_PRESETS[key];
    setSelectedVisit(preset.visits[0]);
    setSelectedStaff(preset.staff[0]);
    setGuestName(preset.defaultName);
    setPhoneTicketPass(null);
  };

  const fireToast = (title: string, meta: string) => {
    setToast({ title, meta, ping: true });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, ping: false }));
    }, 1400);
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextTicket = ticketCounter;
    setTicketCounter((c) => c + 1);
    const name = guestName.trim() || currentPreset.defaultName;
    const code = `QM-${nextTicket}`;
    const rowId = `live-${Date.now()}-${nextTicket}`;

    setSandboxState((prev) => ({
      ...prev,
      [activeIndustry]: {
        ...prev[activeIndustry],
        online: prev[activeIndustry].online + 1,
        rows: [
          {
            id: rowId,
            code,
            name,
            type: selectedVisit,
            staff: selectedStaff,
            eta: '4m',
            channel: 'Online Booking',
            status: 'NEW JUST NOW',
          },
          ...prev[activeIndustry].rows,
        ],
      },
    }));

    setPhoneTicketPass({ code, name, eta: '~4 min wait' });
    fireToast(`Confirmed for ${name}`, `#${code} · WhatsApp pass + TV ready`);
  };

  const addWalkIn = (label: string) => {
    const nextTicket = ticketCounter;
    setTicketCounter((c) => c + 1);
    const code = `QM-${nextTicket}`;
    const rowId = `walkin-${Date.now()}-${nextTicket}`;

    setSandboxState((prev) => ({
      ...prev,
      [activeIndustry]: {
        ...prev[activeIndustry],
        walkin: prev[activeIndustry].walkin + 1,
        rows: [
          {
            id: rowId,
            code,
            name: label,
            type: prev[activeIndustry].visits[0],
            staff: prev[activeIndustry].staff[0],
            eta: '8m',
            channel: 'QR Walk-In',
            status: 'NEW JUST NOW',
          },
          ...prev[activeIndustry].rows,
        ],
      },
    }));

    if (phoneMode === 'qr') {
      setPhoneTicketPass({ code, name: label, eta: '~8 min wait' });
    }
    fireToast('QR Walk-In Added', `#${code} · Live desk & TV updated`);
  };

  const cycleRowStatus = (rowId: string) => {
    setSandboxState((prev) => ({
      ...prev,
      [activeIndustry]: {
        ...prev[activeIndustry],
        rows: prev[activeIndustry].rows.map((row) => {
          if (row.id !== rowId) return row;
          const idx = STATUS_CYCLE.indexOf(row.status as (typeof STATUS_CYCLE)[number]);
          const nextStatus = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
          if (nextStatus === 'In Progress') {
            fireToast(`Calling ${row.code}`, `${row.name} → ${row.staff} (TV voice chime)`);
          }
          return {
            ...row,
            status: nextStatus,
            eta: nextStatus === 'Done' ? '—' : nextStatus === 'In Progress' ? 'Active' : row.eta,
          };
        }),
      },
    }));
  };

  const handleSandboxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = sandboxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--qm-mx', `${((e.clientX - rect.left) / rect.width) * 100}%`);
    el.style.setProperty('--qm-my', `${((e.clientY - rect.top) / rect.height) * 100}%`);
  };

  return (
    <section className="qm-hero-bg relative pt-[52px] md:pt-[76px] pb-[64px] md:pb-[92px] overflow-hidden border-b border-slate-900/[0.06]">
      {/* Bespoke Copyright-Free Architectural Glass Ambient Backdrop */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <Image
          src={LANDING_HERO_BG}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-90"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(58% 48% at 50% 24%, rgba(255,255,255,0.78) 0%, rgba(248,250,252,0.22) 72%, rgba(241,245,249,0.52) 100%)',
          }}
        />
      </div>

      {/* Subtle architectural hairline grid fading downward */}
      <div
        className="qm-grid-pattern absolute inset-0 z-0 pointer-events-none opacity-65"
        style={{
          maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 72%)',
          WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 72%)',
        }}
        aria-hidden="true"
      />

      <div className="qm-container relative z-[2]">
        <div className="max-w-[940px] mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: LANDING_EASE }}
            className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-slate-900/[0.09] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] text-[12.5px] font-medium text-[#334155] mb-6"
          >
            <span className="qm-pulse-dot" />
            <span>AI-Powered Customer Flow OS</span>
            <span className="hidden sm:inline text-slate-300">|</span>
            <Link
              href="/features"
              className="hidden sm:inline-flex items-center gap-1 text-[#1D4ED8] font-semibold hover:underline"
            >
              Copilot + Voice TV
              <ArrowRight className="w-3 h-3" />
            </Link>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: LANDING_EASE }}
            className="font-bold text-[clamp(36px,4.8vw,62px)] leading-[1.04] tracking-[-0.042em] text-[#090D16] mb-5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Every booking, walk-in &amp;{' '}
            <br className="hidden sm:block" />
            <em className="serif-accent text-[1.1em] font-normal tracking-[-0.015em]">
              service journey
            </em>{' '}
            in one flow.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: LANDING_EASE }}
            className="max-w-[650px] mx-auto text-[clamp(16px,1.65vw,18.5px)] leading-[1.6] text-[#475569] mb-8"
          >
            Unite white-label online bookings, geofenced QR walk-ins, multi-stage handoffs,
            bilingual AI voice lobby TVs, and WhatsApp care &mdash; with zero hardware and zero
            commissions.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: LANDING_EASE }}
            className="flex flex-wrap items-center justify-center gap-3 mb-5"
          >
            <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.98 }}>
              <Link href="/register" className="qm-btn qm-btn-primary group">
                <span>Start Free &mdash; 14-Day Trial</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-[3px]" />
              </Link>
            </motion.div>
            <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.98 }}>
              <a href="#live-sandbox" className="qm-btn qm-btn-glass">
                <Play className="w-3.5 h-3.5 fill-current text-[#1D4ED8]" />
                <span>Try Live Sandbox</span>
              </a>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.26, ease: LANDING_EASE }}
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-medium text-[#64748B]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#059669] stroke-[2.6]" />
              Live in 5 minutes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#059669] stroke-[2.6]" />
              No credit card required
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#059669] stroke-[2.6]" />
              Zero hardware or app downloads
            </span>
          </motion.div>
        </div>

        {/* INTERACTIVE DUAL-DEVICE SANDBOX */}
        <motion.div
          id="live-sandbox"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3, ease: LANDING_EASE }}
          className="relative z-[2] mt-12 md:mt-14 scroll-mt-24"
        >
          {/* Industry Switcher */}
          <div
            className="flex flex-wrap items-center justify-center gap-1.5 mb-5"
            role="tablist"
            aria-label="Preview Qmova by industry"
          >
            {INDUSTRY_ORDER.map((key) => {
              const isActive = activeIndustry === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleIndustryChange(key)}
                  className={`relative px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer transition-colors border focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                    isActive
                      ? 'text-[#090D16] border-slate-900/15'
                      : 'text-[#64748B] bg-white/60 border-slate-900/[0.06] hover:text-[#090D16] hover:bg-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="hero-industry-pill"
                      transition={LANDING_SPRING}
                      className="absolute inset-0 rounded-full bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.14)]"
                    />
                  )}
                  <span className="relative z-10">{INDUSTRY_PRESETS[key].tabLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Sandbox Outer Architectural Shell */}
          <div
            ref={sandboxRef}
            onPointerMove={handleSandboxPointerMove}
            className="qm-spot-host relative rounded-[26px] bg-white/75 backdrop-blur-2xl border border-slate-900/10 p-3 sm:p-5 lg:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_32px_90px_-28px_rgba(15,23,42,0.18),0_12px_36px_-18px_rgba(29,78,216,0.14)] overflow-hidden"
          >
            <div className="qm-spot-layer absolute inset-0 rounded-[26px]" aria-hidden="true" />

            {/* Top Live Chrome Bar (replaces colliding floating badges) */}
            <div className="relative z-[2] flex flex-wrap items-center justify-between gap-3 px-2 pb-4 mb-4 border-b border-slate-900/[0.06]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                </span>
                <span className="qm-mono text-[11.5px] font-medium text-[#64748B] ml-1">
                  Interactive preview &bull; {currentPreset.journeyHint}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-[#1D4ED8] text-[11px] font-semibold">
                  <ShieldCheck className="w-3 h-3" /> White-Label
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2FF] border border-[#E0E7FF] text-[#4338CA] text-[11px] font-semibold">
                  <Sparkles className="w-3 h-3" /> AI Copilot
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#D1FAE5] text-[#047857] text-[11px] font-semibold">
                  <Tv className="w-3 h-3" /> Voice TV Ready
                </span>
              </div>
            </div>

            <div className="relative z-[2] grid grid-cols-1 lg:grid-cols-[318px_1fr] gap-5 items-stretch">
              {/* LEFT: CUSTOMER MOBILE PORTAL */}
              <div className="flex flex-col items-center justify-between gap-3">
                <div className="w-full max-w-[310px] bg-[#090D16] rounded-[34px] p-[9px] shadow-[0_24px_50px_-18px_rgba(9,13,22,0.42),inset_0_1px_0_rgba(255,255,255,0.18)]">
                  <div className="bg-white rounded-[26px] px-4 pt-3 pb-4 min-h-[398px] flex flex-col relative overflow-hidden">
                    <div className="w-[68px] h-[16px] bg-[#090D16] rounded-full mx-auto mb-2.5" />

                    <div className="flex items-center justify-center gap-1.5 py-1 px-2.5 bg-[#F1F5F9] rounded-full qm-mono text-[10.5px] text-[#475569] mb-3 border border-slate-200/80">
                      <Lock className="w-2.5 h-2.5 text-[#059669] shrink-0" />
                      <span className="truncate">{currentPreset.url}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-1 bg-[#F1F5F9] p-1 rounded-[10px] mb-3.5">
                      {(['online', 'qr'] as const).map((mode) => {
                        const active = phoneMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setPhoneMode(mode);
                              setPhoneTicketPass(null);
                            }}
                            className={`relative py-1.5 px-2 rounded-[7px] text-[11.5px] font-semibold cursor-pointer border-0 transition-colors ${
                              active ? 'text-[#090D16]' : 'text-[#64748B]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="phone-mode-pill"
                                transition={LANDING_SPRING}
                                className="absolute inset-0 bg-white rounded-[7px] shadow-[0_1px_4px_rgba(15,23,42,0.08)]"
                              />
                            )}
                            <span className="relative z-10">
                              {mode === 'online' ? 'Book Online' : 'Walk-In QR'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <AnimatePresence mode="wait">
                      {phoneTicketPass ? (
                        <motion.div
                          key="ticket-pass"
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ duration: 0.18 }}
                          className="flex-1 flex flex-col items-center justify-center text-center px-3 py-4 gap-2.5 bg-[#F8FAFC] rounded-2xl border border-slate-200/80"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#ECFDF5] text-[#059669] grid place-items-center">
                            <Check className="w-5 h-5 stroke-[2.5]" />
                          </div>
                          <div className="qm-mono text-[13px] font-bold text-[#1D4ED8] bg-[#EFF6FF] px-3 py-0.5 rounded-full border border-[#BFDBFE]">
                            #{phoneTicketPass.code}
                          </div>
                          <div className="text-[13.5px] font-bold text-[#090D16]">
                            Live on the staff board
                          </div>
                          <p className="text-[11.5px] text-[#64748B] leading-snug">
                            <strong className="text-[#090D16]">{phoneTicketPass.name}</strong> &bull;{' '}
                            {phoneTicketPass.eta}. WhatsApp pass &amp; lock-screen alert sent.
                          </p>
                          <button
                            type="button"
                            onClick={() => setPhoneTicketPass(null)}
                            className="mt-1 text-[12px] font-semibold text-[#1D4ED8] hover:underline bg-transparent border-0 cursor-pointer"
                          >
                            + Add another guest
                          </button>
                        </motion.div>
                      ) : phoneMode === 'online' ? (
                        <motion.form
                          key="online-form"
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.16 }}
                          onSubmit={handleBookingSubmit}
                          className="flex flex-col gap-2.5"
                        >
                          <label className="block text-left">
                            <span className="block text-[11px] font-semibold text-[#475569] mb-1">
                              {currentPreset.visitLabel}
                            </span>
                            <select
                              value={selectedVisit}
                              onChange={(e) => setSelectedVisit(e.target.value)}
                              className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-[#F8FAFC] text-[16px] sm:text-[12.5px] text-[#090D16] outline-none focus:border-[#1D4ED8] focus:bg-white transition-colors"
                            >
                              {currentPreset.visits.map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block text-left">
                            <span className="block text-[11px] font-semibold text-[#475569] mb-1">
                              {currentPreset.staffLabel}
                            </span>
                            <select
                              value={selectedStaff}
                              onChange={(e) => setSelectedStaff(e.target.value)}
                              className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-[#F8FAFC] text-[16px] sm:text-[12.5px] text-[#090D16] outline-none focus:border-[#1D4ED8] focus:bg-white transition-colors"
                            >
                              {currentPreset.staff.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block text-left">
                            <span className="block text-[11px] font-semibold text-[#475569] mb-1">
                              {currentPreset.guestLabel}
                            </span>
                            <input
                              type="text"
                              value={guestName}
                              onChange={(e) => setGuestName(e.target.value)}
                              required
                              className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-[#F8FAFC] text-[16px] sm:text-[12.5px] text-[#090D16] outline-none focus:border-[#1D4ED8] focus:bg-white transition-colors"
                            />
                          </label>

                          <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.98 }}
                            type="submit"
                            className="w-full h-10 mt-1 border-0 rounded-[10px] text-white text-[13px] font-semibold cursor-pointer shadow-[0_6px_16px_-4px_rgba(29,78,216,0.5)]"
                            style={{ background: 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' }}
                          >
                            Confirm Booking &rarr;
                          </motion.button>
                        </motion.form>
                      ) : (
                        <motion.div
                          key="qr-view"
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.16 }}
                          className="flex flex-col items-center text-center py-2 px-1 gap-3 flex-1 justify-center"
                        >
                          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-dashed border-slate-300 text-[#090D16]">
                            <QrCode className="w-24 h-24 stroke-[1.5]" />
                          </div>
                          <p className="text-[11.5px] text-[#475569] leading-[1.45]">
                            Geofenced door QR check-in in{' '}
                            <strong className="text-[#090D16]">15 seconds</strong> &mdash; zero app
                            install, instant WhatsApp pass.
                          </p>
                          <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => addWalkIn('Walk-In Guest (QR)')}
                            className="w-full h-10 border-0 rounded-[10px] text-white text-[13px] font-semibold cursor-pointer shadow-[0_6px_16px_-4px_rgba(29,78,216,0.5)]"
                            style={{ background: 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' }}
                          >
                            Simulate QR Check-In
                          </motion.button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Live Alert Toast docked cleanly beneath phone */}
                <motion.div
                  animate={toast.ping ? { y: -2, scale: 1.015 } : { y: 0, scale: 1 }}
                  transition={LANDING_SPRING}
                  className={`w-full max-w-[310px] rounded-xl bg-white border px-3 py-2.5 flex items-center gap-2.5 transition-shadow ${
                    toast.ping
                      ? 'border-[#10B981]/60 shadow-[0_12px_28px_-10px_rgba(16,185,129,0.35)]'
                      : 'border-slate-900/10 shadow-[0_6px_20px_-10px_rgba(15,23,42,0.12)]'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg bg-[#059669] text-white grid place-items-center shrink-0">
                    <Wifi className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-left min-w-0 leading-tight">
                    <strong className="block text-[12px] text-[#090D16] truncate">
                      {toast.title}
                    </strong>
                    <span className="block text-[10.5px] text-[#64748B] qm-mono truncate mt-0.5">
                      {toast.meta}
                    </span>
                  </span>
                </motion.div>
              </div>

              {/* RIGHT: STAFF OPERATIONS BOARD */}
              <div className="bg-white border border-slate-900/[0.08] rounded-[20px] p-4 sm:p-5 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.08)] flex flex-col justify-between min-w-0">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="inline-grid place-items-center w-7 h-7 rounded-lg shrink-0"
                        style={{
                          background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 60%, #3730A3 100%)',
                        }}
                        aria-hidden="true"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth="2.5">
                          <circle cx="11.5" cy="11.5" r="7.5" />
                          <path d="M16.5 16.5L21 21" />
                        </svg>
                      </span>
                      <div className="min-w-0 text-left">
                        <div
                          className="font-bold text-[15px] text-[#090D16] truncate leading-tight"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {currentPreset.title}
                        </div>
                        <div className="text-[11px] text-[#64748B] flex items-center gap-1.5 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                          Live Service Desk &bull; Click any status to advance
                        </div>
                      </div>
                    </div>

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => addWalkIn('Desk Walk-In')}
                      className="h-9 px-3.5 rounded-lg bg-[#090D16] hover:bg-[#1E293B] text-white text-[12.5px] font-semibold border-0 cursor-pointer transition-colors shrink-0"
                    >
                      + Walk-In
                    </motion.button>
                  </div>

                  {/* Compact KPI Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                    <div className="bg-[#F8FAFC] border border-slate-200/70 rounded-xl px-3 py-2.5 text-left">
                      <span className="block text-[11px] text-[#64748B] font-medium">Today</span>
                      <strong className="qm-mono text-[18px] font-bold text-[#090D16]">
                        {currentPreset.online + currentPreset.walkin}
                      </strong>
                    </div>
                    <div className="bg-[#F8FAFC] border border-slate-200/70 rounded-xl px-3 py-2.5 text-left">
                      <span className="block text-[11px] text-[#64748B] font-medium">Online</span>
                      <strong className="qm-mono text-[18px] font-bold text-[#1D4ED8]">
                        {currentPreset.online}
                      </strong>
                    </div>
                    <div className="bg-[#F8FAFC] border border-slate-200/70 rounded-xl px-3 py-2.5 text-left">
                      <span className="block text-[11px] text-[#64748B] font-medium">Walk-Ins</span>
                      <strong className="qm-mono text-[18px] font-bold text-[#090D16]">
                        {currentPreset.walkin}
                      </strong>
                    </div>
                    <div className="bg-[#F8FAFC] border border-slate-200/70 rounded-xl px-3 py-2.5 text-left">
                      <span className="block text-[11px] text-[#64748B] font-medium flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Avg Wait
                      </span>
                      <strong className="qm-mono text-[18px] font-bold text-[#059669]">
                        {currentPreset.avgWait}
                      </strong>
                    </div>
                  </div>

                  {/* Queue Table */}
                  <div className="overflow-x-auto -mx-1 px-1">
                    <table className="w-full border-collapse text-left text-[13px] min-w-[560px]">
                      <thead>
                        <tr>
                          <th className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] py-2 px-2 border-b border-slate-100">
                            Ticket
                          </th>
                          <th className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] py-2 px-2 border-b border-slate-100">
                            Guest
                          </th>
                          <th className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] py-2 px-2 border-b border-slate-100">
                            {currentPreset.thType}
                          </th>
                          <th className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] py-2 px-2 border-b border-slate-100">
                            {currentPreset.thStaff}
                          </th>
                          <th className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] py-2 px-2 border-b border-slate-100">
                            ETA
                          </th>
                          <th className="qm-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] py-2 px-2 border-b border-slate-100">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <AnimatePresence mode="popLayout" initial={false}>
                          {currentPreset.rows.slice(0, 5).map((row) => (
                            <motion.tr
                              key={row.id}
                              layout
                              initial={{ opacity: 0, y: -6, backgroundColor: 'rgba(16, 185, 129, 0.16)' }}
                              animate={{ opacity: 1, y: 0, backgroundColor: 'rgba(16, 185, 129, 0)' }}
                              exit={{ opacity: 0, y: 6 }}
                              transition={{ duration: 0.35, ease: LANDING_EASE }}
                              className="border-b border-slate-100 last:border-b-0 text-[#334155]"
                            >
                              <td className="py-3 px-2 qm-mono text-[11.5px] font-semibold text-[#64748B]">
                                {row.code}
                              </td>
                              <td className="py-3 px-2 font-semibold text-[#090D16] whitespace-nowrap">
                                {row.name}
                              </td>
                              <td className="py-3 px-2 whitespace-nowrap">{row.type}</td>
                              <td className="py-3 px-2 whitespace-nowrap text-[#475569]">{row.staff}</td>
                              <td className="py-3 px-2 qm-mono text-[12px] text-[#475569]">{row.eta}</td>
                              <td className="py-3 px-2">
                                <button
                                  type="button"
                                  onClick={() => cycleRowStatus(row.id)}
                                  className={`inline-flex items-center py-1 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-all hover:brightness-95 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${statusBadgeClass(
                                    row.status
                                  )}`}
                                >
                                  {row.status}
                                </button>
                              </td>
                            </motion.tr>
                          ))}
                        </AnimatePresence>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-100 mt-4 text-[11.5px] text-[#64748B]">
                  <span>Try submitting the phone form or clicking a status badge</span>
                  <span className="qm-mono inline-flex items-center gap-1.5 text-[#059669] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    Socket.io Realtime
                  </span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
