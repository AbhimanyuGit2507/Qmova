import React, { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Lock, Play, Sparkles } from 'lucide-react';
import { LANDING_EASE, LANDING_SPRING } from '@/config/qmova-landing-assets';

export type SandboxIndustryKey = 'clinic' | 'salon' | 'school' | 'restaurant';
type RowStatus = 'Waiting' | 'Checked In' | 'In Progress' | 'NEW JUST NOW';

interface SandboxRow {
  id: string;
  name: string;
  type: string;
  staff: string;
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
  rows: SandboxRow[];
}

const INDUSTRY_PRESETS: Record<SandboxIndustryKey, IndustryPreset> = {
  clinic: {
    tabLabel: 'Doctor / Clinic',
    url: 'book.clearviewclinic.com',
    title: 'ClearView Family Clinic • Live Flow',
    visitLabel: 'Visit Type',
    staffLabel: 'Select Doctor',
    guestLabel: 'Patient Name',
    thType: 'Visit Type',
    thStaff: 'Practitioner',
    defaultName: 'Sarah Jenkins',
    visits: ['Dental Checkup', 'General Consultation', 'Lab Blood Test', 'Pediatric Follow-Up'],
    staff: ['Dr. Priya Nair', 'Dr. David Patel', 'Dr. Elena Rostova'],
    online: 16,
    walkin: 8,
    rows: [
      { id: 'c1', name: 'Sarah Jenkins', type: 'Dental Checkup', staff: 'Dr. Priya Nair', channel: 'Online Booking', status: 'Checked In' },
      { id: 'c2', name: 'David Mokoena', type: 'General Consult', staff: 'Dr. David Patel', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 'c3', name: 'Chloe Dupont', type: 'Consultation', staff: 'Dr. Priya Nair', channel: 'Online Booking', status: 'In Progress' },
      { id: 'c4', name: 'Arjun Mehta', type: 'Lab Blood Test', staff: 'Dr. David Patel', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
  salon: {
    tabLabel: 'Salon / Barber',
    url: 'book.crownandblade.co',
    title: 'Crown & Blade Studio • Chair Flow',
    visitLabel: 'Service & Add-On',
    staffLabel: 'Choose Stylist',
    guestLabel: 'Client Name',
    thType: 'Service',
    thStaff: 'Stylist',
    defaultName: 'Liam Carter',
    visits: ['Haircut + Beard Trim', 'Color & Blowout', 'Skin Fade', 'Keratin Treatment'],
    staff: ['Alex Rivera', 'Maya Lin', 'Devon Brooks'],
    online: 19,
    walkin: 11,
    rows: [
      { id: 's1', name: 'Liam Carter', type: 'Haircut + Beard', staff: 'Alex Rivera', channel: 'Online Booking', status: 'In Progress' },
      { id: 's2', name: 'Zoe Nkosi', type: 'Color & Blowout', staff: 'Maya Lin', channel: 'Online Booking', status: 'Checked In' },
      { id: 's3', name: 'Rohan Verma', type: 'Skin Fade', staff: 'Devon Brooks', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 's4', name: 'Hannah Brooks', type: 'Blowout', staff: 'Maya Lin', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
  school: {
    tabLabel: 'School / Campus',
    url: 'events.oakridgeacademy.edu',
    title: 'Oakridge Academy • Open Day Flow',
    visitLabel: 'Campus Desk',
    staffLabel: 'Department / Advisor',
    guestLabel: 'Parent / Student Name',
    thType: 'Department',
    thStaff: 'Advisor',
    defaultName: 'R. Patel (Parent)',
    visits: ['Admissions Interview', 'Grade 9 Parent-Teacher', 'Bursar & Fees Desk', 'Campus Tour'],
    staff: ['Ms. K. Dlamini', 'Mr. T. Sharma', 'Admissions Desk 2'],
    online: 142,
    walkin: 64,
    rows: [
      { id: 'sc1', name: 'R. Patel (Parent)', type: 'Admissions', staff: 'Ms. K. Dlamini', channel: 'Online Booking', status: 'Checked In' },
      { id: 'sc2', name: 'S. Naidoo', type: 'Bursar & Fees', staff: 'Admissions Desk 2', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 'sc3', name: 'M. Botha', type: 'Parent-Teacher', staff: 'Mr. T. Sharma', channel: 'Online Booking', status: 'In Progress' },
      { id: 'sc4', name: 'L. Mensah', type: 'Campus Tour', staff: 'Ms. K. Dlamini', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
  restaurant: {
    tabLabel: 'Restaurant / Cafe',
    url: 'tables.verandabistro.com',
    title: 'Veranda Bistro • Host Stand Flow',
    visitLabel: 'Party Size & Table',
    staffLabel: 'Seating Preference',
    guestLabel: 'Guest Name',
    thType: 'Party',
    thStaff: 'Seating',
    defaultName: 'Daniel Brooks',
    visits: ['Party of 2', 'Party of 4', 'Party of 6 (Group)', 'Private Patio (8+)'],
    staff: ['Indoor Main', 'Garden Patio', 'Chef Counter'],
    online: 28,
    walkin: 19,
    rows: [
      { id: 'r1', name: 'Daniel Brooks', type: 'Party of 4', staff: 'Garden Patio', channel: 'Online Booking', status: 'Checked In' },
      { id: 'r2', name: 'Priya Singh', type: 'Party of 2', staff: 'Indoor Main', channel: 'QR Walk-In', status: 'Waiting' },
      { id: 'r3', name: 'Marcus Chen', type: 'Party of 6', staff: 'Garden Patio', channel: 'Online Booking', status: 'In Progress' },
      { id: 'r4', name: 'Elena Rossi', type: 'Party of 2', staff: 'Chef Counter', channel: 'QR Walk-In', status: 'Waiting' },
    ],
  },
};

const INDUSTRY_ORDER: SandboxIndustryKey[] = ['clinic', 'salon', 'school', 'restaurant'];
const STATUS_CYCLE: Array<'Waiting' | 'Checked In' | 'In Progress'> = [
  'Waiting',
  'Checked In',
  'In Progress',
];

function statusBadgeClass(status: RowStatus): string {
  if (status === 'NEW JUST NOW') return 'bg-[#059669] text-white shadow-[0_3px_10px_-2px_rgba(5,150,105,0.45)] border-transparent';
  if (status === 'Checked In') return 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';
  if (status === 'In Progress') return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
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
  const [ticketCounter, setTicketCounter] = useState(104);
  const [phoneTicketPass, setPhoneTicketPass] = useState<{ code: string; name: string } | null>(null);
  const [toast, setToast] = useState({
    title: 'WhatsApp & Email Confirmed',
    meta: 'Ticket #QM-104 • 5-min alert active',
    ping: false,
  });
  const [spotlight, setSpotlight] = useState({ x: '50%', y: '20%' });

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
    }, 1200);
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextTicket = ticketCounter + 1;
    setTicketCounter(nextTicket);
    const name = guestName.trim() || currentPreset.defaultName;
    const rowId = `live-${Date.now()}-${nextTicket}`;

    setSandboxState((prev) => ({
      ...prev,
      [activeIndustry]: {
        ...prev[activeIndustry],
        online: prev[activeIndustry].online + 1,
        rows: [
          {
            id: rowId,
            name,
            type: selectedVisit,
            staff: selectedStaff,
            channel: 'Online Booking',
            status: 'NEW JUST NOW',
          },
          ...prev[activeIndustry].rows,
        ],
      },
    }));

    setPhoneTicketPass({ code: `QM-${nextTicket}`, name });
    fireToast(`WhatsApp & Email Sent to ${name}`, `Ticket #QM-${nextTicket} • 5-min alert active`);
  };

  const addWalkIn = (label: string) => {
    const nextTicket = ticketCounter + 1;
    setTicketCounter(nextTicket);
    const rowId = `walkin-${Date.now()}-${nextTicket}`;

    setSandboxState((prev) => ({
      ...prev,
      [activeIndustry]: {
        ...prev[activeIndustry],
        walkin: prev[activeIndustry].walkin + 1,
        rows: [
          {
            id: rowId,
            name: label,
            type: prev[activeIndustry].visits[0],
            staff: prev[activeIndustry].staff[0],
            channel: 'QR Walk-In',
            status: 'NEW JUST NOW',
          },
          ...prev[activeIndustry].rows,
        ],
      },
    }));

    if (phoneMode === 'qr') {
      setPhoneTicketPass({ code: `QM-${nextTicket}`, name: label });
    }
    fireToast('Walk-In Checked In via QR', `Ticket #QM-${nextTicket} • Live queue updated`);
  };

  const cycleRowStatus = (rowId: string) => {
    setSandboxState((prev) => ({
      ...prev,
      [activeIndustry]: {
        ...prev[activeIndustry],
        rows: prev[activeIndustry].rows.map((row) => {
          if (row.id !== rowId) return row;
          const idx = STATUS_CYCLE.indexOf(row.status as 'Waiting' | 'Checked In' | 'In Progress');
          const nextStatus = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
          return { ...row, status: nextStatus };
        }),
      },
    }));
  };

  const handleSandboxMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSpotlight({
      x: `${e.clientX - rect.left}px`,
      y: `${e.clientY - rect.top}px`,
    });
  };

  return (
    <section className="qm-hero-bg relative pt-[56px] md:pt-[76px] pb-[64px] md:pb-[88px] overflow-hidden">
      {/* Subtle Flowing Architectural Silk Light Curves */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-75 z-0"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <motion.path
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 14, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
          d="M-100 540 C 280 390, 620 710, 1080 430 C 1280 310, 1410 380, 1540 320"
          stroke="url(#qmSilk1)"
          strokeWidth="1.5"
          opacity="0.65"
        />
        <motion.path
          animate={{ y: [0, 5, 0] }}
          transition={{ duration: 16, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
          d="M-120 620 C 310 470, 670 770, 1140 500 C 1320 400, 1430 450, 1560 410"
          stroke="url(#qmSilk2)"
          strokeWidth="1.2"
          opacity="0.5"
        />
        <defs>
          <linearGradient id="qmSilk1" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#93C5FD" stopOpacity="0" />
            <stop offset="0.35" stopColor="#60A5FA" stopOpacity="0.6" />
            <stop offset="0.7" stopColor="#818CF8" stopOpacity="0.5" />
            <stop offset="1" stopColor="#93C5FD" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="qmSilk2" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="qm-container relative z-[2]">
        <div className="max-w-[860px] mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-blue-200/90 shadow-[0_2px_10px_-4px_rgba(29,78,216,0.14),inset_0_1px_0_#FFFFFF] text-[13px] font-semibold text-[#334155] mb-6"
          >
            <span className="qm-pulse-dot" />
            <span>Qmova &bull; Enterprise-Grade Booking &amp; Customer Flow</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: LANDING_EASE }}
            className="font-extrabold text-[clamp(36px,5vw,58px)] leading-[1.07] tracking-[-0.035em] text-[#0B1221] mb-5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            One intelligent flow for every
            <br />
            <em className="serif-accent text-[1.06em]">online booking and on-site walk-in</em>.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.16, ease: LANDING_EASE }}
            className="max-w-[650px] mx-auto text-[clamp(16px,1.8vw,18.5px)] leading-[1.62] text-[#475569] mb-[30px]"
          >
            Qmova powers custom white-label booking flows for scheduled appointments and instant QR
            walk-in check-ins &mdash; automated with WhatsApp, Email, and 24/7 AI customer care. No
            apps. No hardware.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.24, ease: LANDING_EASE }}
            className="flex flex-wrap items-center justify-center gap-3 mb-4"
          >
            <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.975 }}>
              <Link href="/register" className="qm-btn qm-btn-primary group">
                <span>Start Free &mdash; Live in 5 Mins</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-[3px]" />
              </Link>
            </motion.div>
            <motion.div whileHover={{ y: -1.5 }} whileTap={{ scale: 0.975 }}>
              <a href="#live-sandbox" className="qm-btn qm-btn-glass">
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-current">
                  <Play className="w-2.5 h-2.5 fill-current ml-[1px]" />
                </span>
                <span>Try the Interactive Demo</span>
              </a>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.32, ease: LANDING_EASE }}
            className="flex flex-wrap items-center justify-center gap-3.5 text-[13px] font-medium text-[#64748B]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#059669] stroke-[2.5]" />
              14-day Pro trial included
            </span>
            <span>&bull;</span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#059669] stroke-[2.5]" />
              Zero hardware required
            </span>
            <span>&bull;</span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#059669] stroke-[2.5]" />
              No credit card required
            </span>
          </motion.div>
        </div>

        {/* INTERACTIVE DUAL-DEVICE HERO SANDBOX */}
        <motion.div
          id="live-sandbox"
          initial={{ opacity: 0, y: 24, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.65, delay: 0.36, ease: LANDING_EASE }}
          className="relative z-[2] mt-[46px]"
        >
          {/* Industry Tabs with Shared layoutId Pill */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-[22px]" role="tablist" aria-label="Preview Qmova by industry">
            {INDUSTRY_ORDER.map((key) => {
              const isActive = activeIndustry === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleIndustryChange(key)}
                  className={`relative px-[18px] py-[9px] rounded-full text-[13.5px] font-semibold cursor-pointer transition-colors border ${
                    isActive
                      ? 'text-[#1D4ED8] border-blue-600/45'
                      : 'text-[#475569] bg-white/70 border-slate-300/80 hover:text-[#0B1221] hover:bg-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="hero-industry-pill"
                      transition={LANDING_SPRING}
                      className="absolute inset-0 rounded-full bg-white shadow-[0_6px_18px_-6px_rgba(29,78,216,0.25),inset_0_1px_0_#FFFFFF] -z-0"
                    />
                  )}
                  <span className="relative z-10">{INDUSTRY_PRESETS[key].tabLabel}</span>
                </button>
              );
            })}
          </div>

          <div
            onMouseMove={handleSandboxMouseMove}
            className="relative bg-white/62 backdrop-blur-[26px] border border-white/95 rounded-[26px] p-[22px] lg:p-[28px] shadow-[0_0_0_1px_rgba(148,163,184,0.28),0_30px_80px_-24px_rgba(15,23,42,0.16),0_12px_32px_-12px_rgba(29,78,216,0.10)] grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-7 items-stretch"
            style={{
              backgroundImage: `radial-gradient(520px circle at ${spotlight.x} ${spotlight.y}, rgba(219, 234, 254, 0.36), transparent 60%)`,
            }}
          >
            {/* LEFT: WHITE-LABEL MOBILE CUSTOMER EXPERIENCE */}
            <div className="relative flex flex-col lg:flex-row items-center justify-center">
              {/* Floating Capability Badges */}
              <div
                className="flex flex-row flex-wrap justify-center gap-2 mb-3.5 lg:mb-0 lg:flex-col lg:absolute lg:-left-4 xl:-left-[26px] lg:top-24 z-12"
                aria-hidden="true"
              >
                <div className="qm-float-pill inline-flex items-center gap-[7px] px-3 py-[7px] rounded-[10px] bg-white/95 backdrop-blur-[14px] border border-slate-300/85 shadow-[0_10px_24px_-8px_rgba(15,23,42,0.16)] text-[11.5px] font-semibold text-[#0F172A] whitespace-nowrap">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="2.2">
                    <rect x="3" y="3" width="18" height="18" rx="4" />
                    <path d="M9 12h6" />
                  </svg>
                  White-Label Branded
                </div>
                <div
                  className="qm-float-pill inline-flex items-center gap-[7px] px-3 py-[7px] rounded-[10px] bg-white/95 backdrop-blur-[14px] border border-slate-300/85 shadow-[0_10px_24px_-8px_rgba(15,23,42,0.16)] text-[11.5px] font-semibold text-[#0F172A] whitespace-nowrap"
                  style={{ animationDelay: '1.4s' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="#22C55E">
                    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Z" />
                  </svg>
                  WhatsApp &amp; Email Sync
                </div>
                <div
                  className="qm-float-pill inline-flex items-center gap-[7px] px-3 py-[7px] rounded-[10px] bg-white/95 backdrop-blur-[14px] border border-slate-300/85 shadow-[0_10px_24px_-8px_rgba(15,23,42,0.16)] text-[11.5px] font-semibold text-[#0F172A] whitespace-nowrap"
                  style={{ animationDelay: '2.8s' }}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#4338CA]" />
                  24/7 AI Care Bot
                </div>
              </div>

              {/* Phone Bezel */}
              <div className="w-full max-w-[300px] bg-[#0F172A] rounded-[38px] p-[10px] shadow-[0_24px_48px_-16px_rgba(15,23,42,0.32),0_0_0_1px_rgba(255,255,255,0.15)_inset] relative">
                <div className="bg-white rounded-[29px] px-4 pt-3.5 pb-[18px] min-h-[416px] flex flex-col relative overflow-hidden">
                  <div className="w-[78px] h-[18px] bg-[#0F172A] rounded-full mx-auto mb-2.5" />

                  <div className="flex items-center justify-center gap-1.5 py-[5px] px-2.5 bg-[#F1F5F9] rounded-full qm-mono text-[10.5px] text-[#475569] mb-3 border border-[#E2E8F0]">
                    <Lock className="w-2.5 h-2.5 text-[#059669]" />
                    <span className="truncate">{currentPreset.url}</span>
                  </div>

                  {/* Phone Mode Toggle */}
                  <div className="grid grid-cols-2 gap-1 bg-[#F1F5F9] p-[3px] rounded-[10px] mb-3.5">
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
                            active ? 'text-[#1D4ED8]' : 'text-[#64748B]'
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
                            {mode === 'online' ? 'Book Online' : 'Scan Walk-In QR'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Phone Interactive Content */}
                  <AnimatePresence mode="wait">
                    {phoneTicketPass ? (
                      <motion.div
                        key="ticket-pass"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className="flex-1 flex flex-col items-center justify-center text-center px-2 py-4 gap-2.5 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0]"
                      >
                        <div className="w-10 h-10 rounded-full bg-[#ECFDF5] text-[#059669] flex items-center justify-center">
                          <Check className="w-5 h-5 stroke-[2.5]" />
                        </div>
                        <div className="qm-mono text-[13px] font-bold text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full border border-[#BFDBFE]">
                          #{phoneTicketPass.code}
                        </div>
                        <div className="text-[13px] font-bold text-[#0F172A]">
                          Added to {currentPreset.tabLabel} Flow
                        </div>
                        <p className="text-[11.5px] text-[#64748B] leading-snug">
                          <strong>{phoneTicketPass.name}</strong> is live on the staff board. WhatsApp pass &amp; 5-min alert active.
                        </p>
                        <button
                          type="button"
                          onClick={() => setPhoneTicketPass(null)}
                          className="mt-1 text-[11.5px] font-semibold text-[#1D4ED8] hover:underline bg-transparent border-0 cursor-pointer"
                        >
                          + Test another booking
                        </button>
                      </motion.div>
                    ) : phoneMode === 'online' ? (
                      <motion.form
                        key="online-form"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        onSubmit={handleBookingSubmit}
                      >
                        <div className="mb-2.5 text-left">
                          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                            {currentPreset.visitLabel}
                          </label>
                          <select
                            value={selectedVisit}
                            onChange={(e) => setSelectedVisit(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[12.5px] text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                          >
                            {currentPreset.visits.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="mb-2.5 text-left">
                          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                            {currentPreset.staffLabel}
                          </label>
                          <select
                            value={selectedStaff}
                            onChange={(e) => setSelectedStaff(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[12.5px] text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                          >
                            {currentPreset.staff.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="mb-2.5 text-left">
                          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                            {currentPreset.guestLabel}
                          </label>
                          <input
                            type="text"
                            value={guestName}
                            onChange={(e) => setGuestName(e.target.value)}
                            required
                            className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[12.5px] text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                          />
                        </div>

                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="submit"
                          className="w-full h-[38px] mt-1.5 border-0 rounded-[9px] text-white text-[13px] font-semibold cursor-pointer shadow-[0_6px_16px_-4px_rgba(29,78,216,0.45)]"
                          style={{ background: 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' }}
                        >
                          Confirm Booking (Try It!)
                        </motion.button>
                      </motion.form>
                    ) : (
                      <motion.div
                        key="qr-view"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center text-center py-2 px-1 gap-2.5"
                      >
                        <div className="p-3 rounded-[14px] bg-[#F8FAFC] border border-dashed border-[#94A3B8]">
                          <svg width="108" height="108" viewBox="0 0 100 100" fill="#0F172A">
                            <rect x="6" y="6" width="26" height="26" rx="4" fill="none" stroke="#0F172A" strokeWidth="6" />
                            <rect x="14" y="14" width="10" height="10" rx="1" />
                            <rect x="68" y="6" width="26" height="26" rx="4" fill="none" stroke="#0F172A" strokeWidth="6" />
                            <rect x="76" y="14" width="10" height="10" rx="1" />
                            <rect x="6" y="68" width="26" height="26" rx="4" fill="none" stroke="#0F172A" strokeWidth="6" />
                            <rect x="14" y="76" width="10" height="10" rx="1" />
                            <rect x="42" y="10" width="8" height="8" />
                            <rect x="54" y="10" width="6" height="16" />
                            <rect x="40" y="34" width="14" height="8" />
                            <rect x="62" y="40" width="12" height="12" />
                            <rect x="12" y="44" width="16" height="8" />
                            <rect x="44" y="54" width="10" height="14" />
                            <rect x="66" y="64" width="24" height="8" />
                            <rect x="44" y="78" width="16" height="12" />
                            <rect x="74" y="78" width="16" height="14" />
                          </svg>
                        </div>
                        <p className="text-[11.5px] text-[#475569] leading-[1.45]">
                          Walk-in customers scan at your front desk and check in online in{' '}
                          <strong>15 seconds</strong> &mdash; zero app download.
                        </p>
                        <motion.button
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={() => addWalkIn('Walk-In Guest (QR)')}
                          className="w-full h-[38px] border-0 rounded-[9px] text-white text-[13px] font-semibold cursor-pointer shadow-[0_6px_16px_-4px_rgba(29,78,216,0.45)]"
                          style={{ background: 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 100%)' }}
                        >
                          Simulate QR Walk-In Now
                        </motion.button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Floating WhatsApp & Email Toast */}
              <motion.div
                animate={
                  toast.ping
                    ? { y: -4, scale: 1.02 }
                    : { y: 0, scale: 1 }
                }
                transition={LANDING_SPRING}
                className={`mt-3.5 lg:mt-0 lg:absolute lg:bottom-[18px] lg:left-4 lg:-right-[34px] z-[15] w-full max-w-[340px] lg:w-auto lg:max-w-none bg-white/95 backdrop-blur-md border rounded-[13px] py-2.5 px-3 flex items-center gap-2.5 transition-shadow ${
                  toast.ping
                    ? 'border-[#22C55E]/60 shadow-[0_18px_40px_-8px_rgba(34,197,94,0.35)]'
                    : 'border-[#22C55E]/35 shadow-[0_16px_36px_-10px_rgba(15,23,42,0.22),0_0_0_1px_rgba(255,255,255,0.9)_inset]'
                }`}
              >
                <div className="w-8 h-8 rounded-[9px] bg-[#22C55E] grid place-items-center shrink-0 text-white">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Zm4.7 13.7c-.2.6-1.1 1.1-1.6 1.2-.4.1-1 .1-1.7-.1-2.5-.8-4.1-2.8-4.3-3-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.9-2 .2-.2.5-.3.7-.3h.5c.2 0 .4.1.5.5l.7 1.7c.1.2.1.4 0 .6l-.4.6c-.1.2-.2.3-.1.6.3.6.9 1.5 2 2.1.3.1.5.1.7-.1l.6-.7c.2-.2.4-.2.6-.1l1.6.8c.2.1.4.2.4.4 0 .2 0 .7-.2 1.3Z" />
                  </svg>
                </div>
                <div className="text-left leading-[1.3]">
                  <strong className="block text-[11.5px] text-[#0B1221]">{toast.title}</strong>
                  <span className="text-[10.5px] text-[#64748B] qm-mono">{toast.meta}</span>
                </div>
              </motion.div>
            </div>

            {/* RIGHT: LIVE STAFF FLOW DASHBOARD */}
            <div className="bg-white/95 border border-slate-300/80 rounded-[18px] py-5 px-[22px] shadow-[0_10px_30px_-12px_rgba(15,23,42,0.08)] flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#EEF2F6] mb-4">
                  <div
                    className="flex items-center gap-[9px] font-bold text-[15.5px] text-[#0B1221]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    <span
                      className="inline-grid place-items-center w-[26px] h-[26px] rounded-[7px]"
                      style={{
                        background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 60%, #3730A3 100%)',
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth="2.5">
                        <circle cx="11.5" cy="11.5" r="7.5" />
                        <path d="M16.5 16.5L21 21" />
                      </svg>
                    </span>
                    <span>{currentPreset.title}</span>
                  </div>
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => addWalkIn('Desk Walk-In Guest')}
                    className="py-[7px] px-[13px] rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold border-0 cursor-pointer transition-colors"
                  >
                    + Add Walk-In
                  </motion.button>
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl py-3 px-3.5 text-left">
                    <span className="block text-[11.5px] text-[#64748B] font-medium mb-0.5">Today</span>
                    <strong
                      className="text-[20px] font-extrabold text-[#0B1221] tabular-nums"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {currentPreset.online + currentPreset.walkin} Visits
                    </strong>
                  </div>
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl py-3 px-3.5 text-left">
                    <span className="block text-[11.5px] text-[#64748B] font-medium mb-0.5">Online Booked</span>
                    <strong
                      className="text-[20px] font-extrabold text-[#0B1221] tabular-nums"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {currentPreset.online}
                    </strong>
                  </div>
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl py-3 px-3.5 text-left">
                    <span className="block text-[11.5px] text-[#64748B] font-medium mb-0.5">Walk-Ins</span>
                    <strong
                      className="text-[20px] font-extrabold text-[#0B1221] tabular-nums"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {currentPreset.walkin}
                    </strong>
                  </div>
                </div>

                {/* Flow Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr>
                        <th className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] py-2 px-2.5 border-b border-[#EEF2F6]">
                          Name
                        </th>
                        <th className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] py-2 px-2.5 border-b border-[#EEF2F6]">
                          {currentPreset.thType}
                        </th>
                        <th className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] py-2 px-2.5 border-b border-[#EEF2F6]">
                          {currentPreset.thStaff}
                        </th>
                        <th className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] py-2 px-2.5 border-b border-[#EEF2F6]">
                          Channel
                        </th>
                        <th className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8] py-2 px-2.5 border-b border-[#EEF2F6]">
                          Status (Click)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence mode="popLayout" initial={false}>
                        {currentPreset.rows.slice(0, 5).map((row) => (
                          <motion.tr
                            key={row.id}
                            layout
                            initial={{ opacity: 0, y: -8, backgroundColor: 'rgba(16, 185, 129, 0.22)' }}
                            animate={{ opacity: 1, y: 0, backgroundColor: 'rgba(16, 185, 129, 0)' }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.45, ease: LANDING_EASE }}
                            className="border-b border-[#F1F5F9] last:border-b-0 text-[#334155]"
                          >
                            <td className="py-[11px] px-2.5 font-semibold text-[#0B1221]">
                              {row.name}
                            </td>
                            <td className="py-[11px] px-2.5">{row.type}</td>
                            <td className="py-[11px] px-2.5">{row.staff}</td>
                            <td className="py-[11px] px-2.5">
                              <span
                                className={`inline-flex items-center py-1 px-[9px] rounded-full text-[11px] font-semibold whitespace-nowrap border ${
                                  row.channel === 'Online Booking'
                                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                                    : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                                }`}
                              >
                                {row.channel}
                              </span>
                            </td>
                            <td className="py-[11px] px-2.5">
                              <button
                                type="button"
                                onClick={() => cycleRowStatus(row.id)}
                                className={`inline-flex items-center py-1 px-[9px] rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-all hover:brightness-95 ${statusBadgeClass(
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

              <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-[#F1F5F9] mt-3 text-[11.5px] text-[#64748B]">
                <span>Live sync active &bull; Click any status badge to update</span>
                <span className="qm-mono text-[#059669] font-semibold">&bull; 99.9% Connected</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
