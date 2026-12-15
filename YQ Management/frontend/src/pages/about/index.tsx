import React from 'react';
import SiteShell from '../../components/landing/SiteShell';
import { useAuth } from '../../components/AuthContext';
import { motion } from 'framer-motion';
import { Eye, Heart, Zap } from 'lucide-react';

export default function AboutPage() {
  const { user } = useAuth();

  return (
    <SiteShell
      title="Qmova | About Us"
      description="Eliminating waiting room anxiety through algorithmic queue management."
    >

      {/* Hero Section */}
      <section className="relative pt-40 pb-20 px-gutter overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-rose-50 blur-[120px] rounded-full z-0 pointer-events-none" />
        
        <div className="max-w-4xl mx-auto text-center z-10 space-y-6 flex flex-col items-center relative">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-5xl md:text-6xl font-headline-lg font-extrabold tracking-tight text-[#0B1221]"
          >
            We are ending <br className="hidden md:block"/>
            <span className="bg-gradient-to-r from-rose-400 via-sky-400 to-rose-400 bg-clip-text text-transparent bg-[length:200%_auto] animate-gradient">Waiting Room Anxiety.</span>
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="font-body-lg text-[#475569] max-w-2xl mx-auto leading-relaxed text-lg"
          >
            Qmova was founded on a simple principle: people&apos;s time is valuable, and waiting in an uncomfortable room without knowing when you&apos;ll be seen is fundamentally broken.
          </motion.p>
        </div>
      </section>

      {/* Story Section */}
      <section className="py-20 px-gutter relative">
        <div className="max-w-4xl mx-auto bg-white/85 p-10 md:p-16 rounded-[2rem] border border-slate-200 space-y-8 text-[#334155] font-body-md leading-relaxed text-lg shadow-2xl relative z-10">
          <h2 className="text-3xl font-bold text-[#0B1221] mb-6">Our Story</h2>
          <p>
            In healthcare clinics, retail stores, and government offices around the world, the &quot;waiting room&quot; has remained largely unchanged for decades. You walk in, take a paper ticket or write your name on a clipboard, and sit.
          </p>
          <p>
            You don&apos;t know how many people are ahead of you. You don&apos;t know if the person who walked in after you is going to be seen first. You can&apos;t leave to get a coffee for fear of missing your name being called.
          </p>
          <p className="text-[#0B1221] font-medium text-xl border-l-4 border-rose-500 pl-4 py-2 my-8 bg-white rounded-r-lg">
            This opacity creates anxiety, frustration, and ultimately, a poor customer experience.
          </p>
          <p>
            At Qmova, we believe that transparency is the antidote to waiting room anxiety. By combining algorithmic queue routing, native WhatsApp integration, and beautiful status pages, we give the power back to the customer. We let them know exactly where they stand, and give businesses the tools to manage chaos gracefully.
          </p>
        </div>
      </section>

      {/* Values Section */}
      <section className="py-24 px-gutter relative border-t border-slate-200 mt-20">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-3xl font-bold text-[#0B1221] text-center mb-16">Our Core Values</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 text-center">
            <div className="space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center mx-auto mb-6">
                <Eye className="size-8" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1221]">Transparency First</h3>
              <p className="text-[#475569]">We believe everyone deserves to know exactly where they stand and how long they have to wait. No black boxes.</p>
            </div>
            <div className="space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-6">
                <Heart className="size-8" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1221]">Reliability</h3>
              <p className="text-[#475569]">Waiting is stressful. We design our software to be calming, accessible, and empathetic to the end-user&apos;s experience.</p>
            </div>
            <div className="space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto mb-6">
                <Zap className="size-8" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1221]">Algorithmic Efficiency</h3>
              <p className="text-[#475569]">We use advanced routing algorithms to ensure businesses operate at peak efficiency without sacrificing human touch.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Team Section */}
      {/*
      <section className="py-24 px-gutter relative border-t border-slate-200">
        <div className="max-w-7xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-[#0B1221] mb-6">Meet the Team</h2>
          <p className="text-[#475569] max-w-2xl mx-auto mb-16">We are a small, dedicated team of engineers and designers passionate about solving real-world operational problems.</p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            
            {[
              { name: 'Alex Rivera', role: 'CEO & Co-Founder', initial: 'A' },
              { name: 'Sarah Chen', role: 'CTO & Co-Founder', initial: 'S' },
              { name: 'Marcus Johnson', role: 'Head of Product', initial: 'M' },
              { name: 'Elena Rodriguez', role: 'Lead Designer', initial: 'E' },
            ].map((member, i) => (
              <div key={i} className="flex flex-col items-center">
                <div className="w-32 h-32 rounded-full bg-gradient-to-br from-zinc-700 to-white border-4 border-[#0f1219] shadow-xl flex items-center justify-center text-4xl font-bold text-[#64748B] mb-4">
                  {member.initial}
                </div>
                <h3 className="text-lg font-semibold text-[#0B1221]">{member.name}</h3>
                <p className="text-sky-700 text-sm font-medium">{member.role}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      */}

    </SiteShell>
  );
}
