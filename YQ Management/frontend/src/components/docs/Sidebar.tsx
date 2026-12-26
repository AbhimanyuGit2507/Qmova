import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { SidebarSection } from '../../lib/docs';

interface SidebarProps {
  sections: SidebarSection[];
}

export default function Sidebar({ sections }: SidebarProps) {
  const router = useRouter();
  const currentSlug = (router.query.slug as string[])?.join('/') || '';

  return (
    <nav className="w-64 shrink-0 h-[calc(100vh-6rem)] sticky top-24 overflow-y-auto hidden md:block border-r border-[var(--moon-200)] pr-6 py-4">
      {sections.map((section, sIdx) => (
        <div key={sIdx} className="mb-7">
          <h4 className="text-[11px] font-semibold text-[var(--ink-mute)] mb-2.5 uppercase tracking-[0.1em]">
            {section.title}
          </h4>

          <Link
            href={`/docs/${section.slug}`}
            className={`block text-sm py-1.5 px-3 -ml-3 rounded-lg transition-colors ${
              currentSlug === section.slug
                ? 'bg-[#FFF8DC] text-[#14245C] font-semibold'
                : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--moon-50)]'
            }`}
          >
            Overview
          </Link>

          <div className="space-y-0.5 mt-0.5">
            {section.items.map((item, iIdx) => {
              const isActive = currentSlug === item.slug;
              return (
                <Link
                  key={iIdx}
                  href={`/docs/${item.slug}`}
                  className={`block text-sm py-1.5 px-3 -ml-3 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-[#FFF8DC] text-[#14245C] font-semibold'
                      : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--moon-50)]'
                  }`}
                >
                  {item.title}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
