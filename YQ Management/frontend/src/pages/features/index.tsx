import React from 'react';
import Link from 'next/link';
import SiteShell from '../../components/landing/SiteShell';
import { useAuth } from '../../components/AuthContext';
import { motion } from 'framer-motion';
import { 
  Activity, 
  CalendarDays, 
  MessageSquare, 
  Bell, 
  Scan, 
  Ticket, 
  Star,
  Clock,
  Zap,
  DollarSign,
  ArrowRight,
  Sparkles
} from 'lucide-react';

export default function FeaturesPage() {
  const { user } = useAuth();
  
  return (
    <SiteShell title="QMova Features | Cloud Queue Management, Virtual Waiting Room & TV Display"
        description="Explore QMova's low-cost, zero-hardware queue features: WhatsApp queue tickets, contactless QR check-in, real-time TV lobby displays, custom booking pages, and multi-counter service desk. 3-minute setup."
        keywords={[
          "queue management software features",
          "virtual waiting room features",
          "whatsapp queue tickets",
          "contactless qr code check in",
          "smart lobby tv display",
          "ai queue voice announcements",
          "appointment scheduling software",
          "walk-in queue management",
          "low cost queue system",
          "zero hardware queue kiosk"
        ]}
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: 'Features', url: '/features' }
        ]}>

      {/* Hero Section */}
      <section className="relative pt-40 pb-32 px-gutter overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-sky-50 blur-[120px] rounded-full z-0 pointer-events-none" />
        
        <div className="max-w-4xl mx-auto text-center z-10 space-y-6 flex flex-col items-center relative">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-wrap items-center justify-center gap-2.5 mb-1"
          >
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
              <Clock className="w-3.5 h-3.5" /> 3-Minute Cloud Setup
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Zap className="w-3.5 h-3.5" /> Zero Hardware Required
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
              <DollarSign className="w-3.5 h-3.5" /> Up to 80% Lower Cost
            </span>
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-5xl md:text-7xl font-headline-lg font-extrabold tracking-tight text-[#0B1221]"
          >
            Powerful features. <br className="hidden md:block"/>
            <span className="bg-gradient-to-r from-sky-400 via-indigo-400 to-sky-400 bg-clip-text text-transparent bg-[length:200%_auto] animate-gradient">Zero hardware required.</span>
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="font-body-lg text-[#475569] max-w-2xl mx-auto leading-relaxed text-lg"
          >
            Everything you need to eliminate wait times and empty your waiting room—without buying expensive kiosks, ticket printers, or paying technician fees. Runs seamlessly on phones, tablets, and smart TVs in under 3 minutes.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="flex flex-col sm:flex-row items-center gap-4 pt-2"
          >
            <Link
              href="/register"
              className="h-12 px-8 rounded-full bg-[#1D4ED8] text-white font-bold hover:bg-[#1E40AF] transition-all shadow-[0_10px_24px_-10px_rgba(29,78,216,0.45)] flex items-center justify-center gap-2 hover:scale-105 active:scale-95"
            >
              Start 14-Day Free Trial <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/pricing"
              className="h-12 px-6 rounded-full bg-white text-[#334155] font-semibold hover:bg-slate-100 hover:text-[#0B1221] transition-all border border-slate-200 flex items-center justify-center gap-2"
            >
              View Affordable Pricing
            </Link>
          </motion.div>
        </div>
      </section>

      {/* 1. Professional Booking Page */}
      <section id="booking" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden bg-white/75">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-16">
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-purple-100 border border-purple-200 flex items-center justify-center text-purple-700">
              <CalendarDays className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">Professional Booking Page for Your Business</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              Launch a beautiful, custom-branded booking page in minutes. Let your clients book appointments online effortlessly, 24/7, without any back-and-forth phone calls.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-purple-500 rounded-full"></div> Easy to set up, your own custom link</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-purple-500 rounded-full"></div> Syncs perfectly with your real-time availability</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-purple-500 rounded-full"></div> Professional look that builds trust with customers</li>
            </ul>
          </div>
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex flex-col items-center justify-center shadow-2xl min-h-[400px]">
            <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-[0_0_40px_rgba(168,85,247,0.15)] relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-purple-500 to-indigo-500"></div>
              <h3 className="text-[#0B1221] font-bold text-xl mb-4">Book an Appointment</h3>
              <div className="grid grid-cols-4 gap-2 mb-6">
                {[12,13,14,15,16,17,18,19].map(d => (
                  <div key={d} className={`text-center p-2 rounded-lg text-xs font-bold ${d === 15 ? 'bg-purple-600 text-white shadow-lg' : 'bg-zinc-100 text-[#64748B] border border-zinc-200'}`}>
                    {d} Oct
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="h-10 w-full rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-xs font-bold text-[#475569]">09:00 AM</div>
                <div className="h-10 w-full rounded-lg bg-purple-100 border-2 border-purple-500 flex items-center justify-center text-xs font-bold text-purple-700">10:00 AM</div>
                <div className="h-10 w-full rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-xs font-bold text-[#475569]">11:00 AM</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. WhatsApp Chatbot */}
      <section id="whatsapp" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden">
        <div className="max-w-7xl mx-auto flex flex-col-reverse lg:flex-row items-center gap-16">
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex items-center justify-center shadow-2xl min-h-[400px]">
             <motion.div 
               whileHover={{ rotateY: 15, rotateX: 10, scale: 1.05 }}
               transition={{ type: "spring", stiffness: 300 }}
               className="w-64 bg-[#0b141a] border border-slate-200 rounded-2xl p-4 shadow-[0_20px_40px_rgba(16,185,129,0.2)] preserve-3d flex flex-col gap-3"
             >
               <div className="bg-[#202c33] p-3 rounded-lg rounded-tl-none border border-emerald-200">
                 <span className="text-xs text-[#0B1221]">Reply with 1 to join queue or 2 to book an appointment.</span>
               </div>
               <div className="bg-emerald-600/40 p-3 rounded-lg rounded-tr-none border border-emerald-200 self-end">
                 <span className="text-xs text-[#0B1221]">1</span>
               </div>
               <div className="bg-[#202c33] p-3 rounded-lg rounded-tl-none border border-emerald-200">
                 <span className="text-xs text-[#0B1221]">You are in the queue. Ticket A-104.</span>
               </div>
               <div className="bg-[#202c33] p-3 rounded-lg rounded-tl-none border border-emerald-200">
                 <span className="text-xs text-[#0B1221]">Your turn is approaching in 5 minutes! Please head to the lobby.</span>
               </div>
             </motion.div>
          </div>
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">WhatsApp Chatbot for Customer Care & Booking</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              Stop forcing customers to download another app. Qmova integrates directly with WhatsApp so your customers can book appointments, join waitlists, and ask questions right from the app they already love.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div> Zero app downloads required</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div> Automated replies for common questions</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div> Seamless appointment booking via chat</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 3. Digital Tickets */}
      <section id="status" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden bg-white/75">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-16">
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
              <Ticket className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">Digital Tickets Sent Directly to Mobile via WhatsApp</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              When a customer joins your queue, they instantly receive a digital ticket directly on their phone. They can track their exact wait time and position in line, giving them the freedom to wait comfortably anywhere.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-amber-500 rounded-full"></div> Instant ticket delivery via WhatsApp</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-amber-500 rounded-full"></div> Live wait time and position tracking</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-amber-500 rounded-full"></div> Automated 5-minute return reminders</li>
            </ul>
          </div>
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex flex-col items-center justify-center shadow-2xl min-h-[400px]">
            <div className="w-64 bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl flex flex-col items-center">
              <h3 className="text-[#0B1221] text-lg font-bold mb-6">Your Status</h3>
              <div className="w-32 h-32 rounded-full bg-slate-100 border-8 border-amber-500 flex flex-col items-center justify-center mb-6 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
                <span className="text-4xl text-amber-700 font-bold">12</span>
                <span className="text-xs text-[#475569] font-bold mt-1">MINS ETA</span>
              </div>
              <div className="w-full bg-slate-100 rounded-lg p-3 text-center">
                <span className="text-[#475569] text-sm">Position: </span>
                <span className="text-[#0B1221] font-bold">3rd</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Smart Wait Time */}
      <section id="routing" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden">
        <div className="max-w-7xl mx-auto flex flex-col-reverse lg:flex-row items-center gap-16">
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex flex-col items-center justify-center shadow-2xl min-h-[400px]">
            <div className="w-full max-w-sm space-y-4">
              <div className="h-16 w-full bg-white border border-slate-200 rounded-xl flex items-center px-4">
                <div className="w-2 h-2 rounded-full bg-zinc-500 mr-2"></div>
                <span className="font-data-mono text-[11px] text-[#475569] uppercase">Appt 09:00</span>
              </div>
              <div className="h-24 w-full bg-sky-50 border-2 border-sky-500/40 rounded-xl flex flex-col justify-center items-center relative overflow-hidden shadow-[0_0_30px_rgba(14,165,233,0.15)]">
                <div className="absolute inset-0 bg-[linear-gradient(45deg,transparent_25%,rgba(14,165,233,0.1)_50%,transparent_75%,transparent_100%)] bg-[length:250%_250%] animate-gradient"></div>
                <span className="font-label-caps text-sky-700 text-[10px] tracking-wider mb-1">WALK-IN OPTIMIZED</span>
                <span className="font-data-mono font-bold text-[#0B1221] text-sm">Gap: +12m</span>
              </div>
              <div className="h-16 w-full bg-white border border-slate-200 rounded-xl flex items-center px-4">
                <div className="w-2 h-2 rounded-full bg-zinc-500 mr-2"></div>
                <span className="font-data-mono text-[11px] text-[#475569] uppercase">Appt 09:30</span>
              </div>
            </div>
          </div>
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700">
              <Activity className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">Smart Wait Time Detection & Booking Optimization</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              Whether it&apos;s a scheduled appointment or a spontaneous walk-in, our smart system calculates the perfect time to slide walk-ins between bookings. We optimize your schedule so no customer is left waiting and your staff stays perfectly busy.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-[#1D4ED8] rounded-full"></div> Automatically handles both walk-ins and appointments</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-[#1D4ED8] rounded-full"></div> Intelligent gap detection maximizes daily revenue</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-[#1D4ED8] rounded-full"></div> Perfectly balances the workload across your team</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 5. Fully Digital */}
      <section id="mobile" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden bg-white/75">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-16">
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700">
              <Scan className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">Fully Digital Solutions, No Offline Setup Required</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              Say goodbye to expensive pagers, bulky hardware, and complicated installations. Qmova is entirely cloud-based, meaning you can manage your entire floor from any browser, iPad, or smartphone you already own.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-[#1D4ED8] rounded-full"></div> Use your existing smartphones, tablets, or computers</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-[#1D4ED8] rounded-full"></div> Built-in QR scanner for instant check-ins</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-[#1D4ED8] rounded-full"></div> Empower your staff to manage the floor from anywhere</li>
            </ul>
          </div>
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex items-center justify-center shadow-2xl min-h-[400px]">
             <div className="w-64 h-[400px] bg-[#F4F7FC] border-4 border-slate-200 rounded-[2rem] shadow-2xl flex flex-col overflow-hidden relative">
               <div className="absolute top-2 inset-x-12 h-4 bg-slate-100 rounded-full z-20"></div>
               <div className="h-20 bg-sky-50 flex flex-col justify-end px-4 pb-2">
                 <span className="text-[#0B1221] font-bold">Service Desk</span>
               </div>
               <div className="flex bg-white border-b border-slate-200 p-1 gap-1">
                 <div className="flex-1 bg-[#1D4ED8] text-white text-center text-xs py-2 rounded-lg font-bold">Pool (4)</div>
                 <div className="flex-1 text-[#475569] text-center text-xs py-2 font-bold">Pipeline</div>
               </div>
               <div className="p-4 space-y-3">
                 {[1,2,3,4].map(i => (
                   <div key={i} className="bg-white p-3 rounded-xl border border-slate-200 flex justify-between items-center">
                     <div className="flex items-center gap-2">
                       <div className="w-6 h-6 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-[10px] font-bold">A{i}</div>
                       <div className="h-2 w-16 bg-slate-200 rounded"></div>
                     </div>
                     <div className="h-6 w-12 bg-slate-100 rounded-md"></div>
                   </div>
                 ))}
               </div>
             </div>
          </div>
        </div>
      </section>
      
      {/* 6. AI Announcements */}
      <section id="ai-voice" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden">
        <div className="max-w-7xl mx-auto flex flex-col-reverse lg:flex-row items-center gap-16">
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex flex-col items-center justify-center shadow-2xl min-h-[400px]">
            <div className="w-full max-w-md bg-[#F4F7FC] rounded-xl border-4 border-slate-200 shadow-2xl overflow-hidden flex flex-col relative">
               <div className="h-4 bg-white border-b border-slate-200"></div>
               <div className="flex-1 p-6 flex items-center justify-between">
                 <div>
                   <span className="text-xs text-[#64748B] font-label-caps block mb-2">NOW SERVING</span>
                   <span className="text-5xl font-data-mono-lg text-[#0B1221] font-bold text-rose-700">C-204</span>
                 </div>
                 <div className="flex flex-col items-end">
                   <div className="flex items-center gap-2 mb-2">
                     <span className="flex h-2 w-2 rounded-full bg-rose-500 animate-pulse"></span>
                     <span className="text-[10px] text-rose-700 font-bold tracking-widest">AUDIO ON</span>
                   </div>
                   <span className="text-2xl font-body-md text-[#334155] font-medium">Room 4</span>
                 </div>
               </div>
               <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-rose-500 to-transparent animate-marquee"></div>
             </div>
          </div>
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700">
              <Bell className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">AI Announcements & Custom Display Page</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              Turn any standard smart TV or monitor into a premium digital lobby display. When a customer&apos;s turn arrives, the system flashes their ticket and uses a friendly, natural AI voice to call them to the correct room.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-rose-500 rounded-full"></div> Premium, automated AI voice announcements</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-rose-500 rounded-full"></div> Multi-language support for diverse customers</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-rose-500 rounded-full"></div> Clear visual cues to direct traffic effortlessly</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 7. Google Business Profile */}
      <section id="google-business" className="py-24 px-gutter border-t border-slate-200 relative overflow-hidden bg-white/75">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-16">
          <div className="flex-1 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700">
              <Star className="w-6 h-6" />
            </div>
            <h2 className="text-4xl font-extrabold text-[#0B1221]">Smart Google Reviews & Business Profile Sync</h2>
            <p className="text-[#475569] text-lg leading-relaxed">
              Turn Google Maps into your best receptionist. Qmova syncs your booking page directly to your Google Business Profile and automatically asks happy, low-wait-time customers to leave a 5-star review.
            </p>
            <ul className="space-y-3 pt-4 text-[#334155]">
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-blue-500 rounded-full"></div> Capture customers exactly when they search for you</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-blue-500 rounded-full"></div> Put your 5-star Google reviews on autopilot</li>
              <li className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-blue-500 rounded-full"></div> Only asks for reviews if they had a short wait time</li>
            </ul>
          </div>
          <div className="flex-1 w-full bg-white rounded-3xl border border-slate-200 p-8 flex flex-col items-center justify-center shadow-2xl min-h-[400px]">
            <div className="w-full max-w-sm bg-white rounded-xl shadow-2xl overflow-hidden">
              <div className="p-4 border-b border-zinc-100 flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold">G</div>
                <div>
                  <h4 className="text-[#0B1221] font-bold text-sm">Your Business Name</h4>
                  <div className="flex text-amber-700 text-xs mt-0.5">
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <Star className="w-3 h-3 fill-current" />
                    <span className="text-[#475569] ml-1">(128)</span>
                  </div>
                </div>
              </div>
              <div className="p-4 space-y-3">
                <div className="w-full h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-xs shadow-md">
                  Book Online
                </div>
                <div className="w-full h-12 bg-emerald-50 rounded-lg border border-emerald-100 flex items-center justify-center">
                   <span className="text-emerald-700 font-bold text-xs">Current Wait Time: 12 Mins</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-gutter border-t border-slate-200 relative bg-white/75 overflow-hidden">
        <div className="absolute inset-0 bg-sky-50 blur-[100px] pointer-events-none" />
        <div className="max-w-4xl mx-auto text-center space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            <Sparkles className="w-3.5 h-3.5" /> 3-Minute Cloud Setup
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold text-[#0B1221] tracking-tight">
            Ready to upgrade your customer flow?
          </h2>
          <p className="text-[#475569] text-lg max-w-2xl mx-auto">
            Join hundreds of clinics, salons, and retail venues saving up to 80% with zero hardware kiosks.
          </p>
          <div className="flex flex-col sm:flex-row justify-center items-center gap-4 pt-2">
            <Link 
              href="/register" 
              className="h-12 px-8 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold transition-all shadow-[0_10px_24px_-10px_rgba(29,78,216,0.45)] flex items-center justify-center gap-2 hover:scale-105 active:scale-95"
            >
              Start 14-Day Free Trial
            </Link>
            <Link 
              href="/pricing" 
              className="h-12 px-6 rounded-full bg-white text-[#334155] font-semibold hover:bg-slate-100 hover:text-[#0B1221] transition-all border border-slate-200 flex items-center justify-center"
            >
              See All Plans & Pricing
            </Link>
          </div>
          <p className="text-xs text-[#64748B]">No credit card required • Instant setup on your own devices • Cancel anytime</p>
        </div>
      </section>

    </SiteShell>
  );
}
