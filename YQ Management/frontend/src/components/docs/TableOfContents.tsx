import React, { useEffect, useState } from 'react';

interface Heading {
  id: string;
  text: string;
  level: number;
}

export default function TableOfContents() {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [activeId, setActiveId] = useState<string>('');

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll('.qi-legal-prose h2, .qi-legal-prose h3'));
    const parsedHeadings = elements
      .map((el) => ({
        id: el.id,
        text: el.textContent || '',
        level: Number(el.tagName.charAt(1)),
      }))
      .filter((h) => h.id);

    const frame = requestAnimationFrame(() => setHeadings(parsedHeadings));

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActiveId(visible.target.id);
      },
      { rootMargin: '0px 0px -80% 0px' },
    );

    elements.forEach((el) => observer.observe(el));
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  if (headings.length === 0) return null;

  return (
    <div className="w-56 shrink-0 h-[calc(100vh-6rem)] sticky top-24 overflow-y-auto hidden xl:block pl-6 py-4 text-sm">
      <h4 className="font-semibold text-[var(--ink-mute)] mb-3.5 uppercase tracking-[0.1em] text-[11px]">
        On this page
      </h4>
      <div className="space-y-2 border-l border-[var(--moon-200)]">
        {headings.map((heading) => (
          <a
            key={heading.id}
            href={`#${heading.id}`}
            className={`block -ml-px border-l-2 pl-3 py-0.5 transition-colors ${
              heading.level === 3 ? 'ml-2 text-xs' : 'text-[13px]'
            } ${
              activeId === heading.id
                ? 'border-[#FFC629] text-[#14245C] font-semibold'
                : 'border-transparent text-[var(--ink-mute)] hover:text-[var(--ink)]'
            }`}
          >
            {heading.text}
          </a>
        ))}
      </div>
    </div>
  );
}
