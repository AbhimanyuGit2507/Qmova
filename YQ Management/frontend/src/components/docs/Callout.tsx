import React from 'react';
import { Info, AlertTriangle, Lightbulb, PenTool, Milestone } from 'lucide-react';

interface CalloutProps {
  type?: 'info' | 'warning' | 'tip' | 'note' | 'roadmap';
  title?: string;
  children: React.ReactNode;
}

export default function Callout({ type = 'info', title, children }: CalloutProps) {
  const styles = {
    info: 'bg-[var(--moon-50)] border-[var(--moon-200)] text-[var(--ink)]',
    warning: 'bg-[#FFF8E8] border-[#F5A623]/40 text-[#7A4B00]',
    tip: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    note: 'bg-[var(--moon-50)] border-[var(--moon-200)] text-[var(--ink-soft)]',
    roadmap: 'bg-[#FFF8E8] border-[#F5A623]/30 text-[var(--ink)]',
  };

  const icons = {
    info: <Info className="w-5 h-5 text-[var(--ink-soft)]" />,
    warning: <AlertTriangle className="w-5 h-5 text-[#C97F06]" />,
    tip: <Lightbulb className="w-5 h-5 text-emerald-700" />,
    note: <PenTool className="w-5 h-5 text-[var(--ink-soft)]" />,
    roadmap: <Milestone className="w-5 h-5 text-[#C97F06]" />,
  };

  return (
    <div className={`my-6 flex gap-3.5 p-4 rounded-2xl border ${styles[type]}`}>
      <div className="shrink-0 mt-0.5">{icons[type]}</div>
      <div className="min-w-0">
        {title && <div className="font-semibold mb-1 text-[var(--ink)]">{title}</div>}
        <div className="text-sm leading-relaxed [&>p]:my-0">{children}</div>
      </div>
    </div>
  );
}
