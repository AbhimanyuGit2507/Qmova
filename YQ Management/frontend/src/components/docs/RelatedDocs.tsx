import React from 'react';
import Link from 'next/link';

interface RelatedDocsProps {
  docs: { title: string; href: string; description?: string }[];
}

export default function RelatedDocs({ docs }: RelatedDocsProps) {
  if (!docs || docs.length === 0) return null;

  return (
    <div className="my-8 not-prose">
      <h3 className="text-lg font-semibold text-[var(--ink)] mb-4">Related Documents</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {docs.map((doc, idx) => (
          <Link
            key={idx}
            href={doc.href}
            className="block p-4 rounded-xl border border-[var(--moon-200)] bg-[var(--moon-50)] hover:bg-white hover:border-[var(--marigold-500)]/55 transition-all"
          >
            <div className="font-semibold text-[#9A6000] mb-1">{doc.title}</div>
            {doc.description && (
              <div className="text-sm text-[var(--ink-soft)]">{doc.description}</div>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
