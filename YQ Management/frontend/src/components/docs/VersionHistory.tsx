import React from 'react';

interface VersionUpdate {
  version: string;
  date: string;
  description: string;
}

interface VersionHistoryProps {
  updates?: VersionUpdate[];
}

export default function VersionHistory({ updates = [] }: VersionHistoryProps) {
  const list = Array.isArray(updates) ? updates : [];
  if (list.length === 0) return null;

  return (
    <div className="my-8 not-prose">
      <h3 className="text-lg font-semibold text-[var(--ink)] mb-4">Version History</h3>
      <div className="space-y-4 border-l border-[var(--moon-200)] ml-3">
        {list.map((update, idx) => (
          <div key={idx} className="relative pl-6">
            <div className="absolute w-2.5 h-2.5 bg-[var(--marigold-500)] rounded-full left-[-5.5px] top-1.5" />
            <div className="flex items-center gap-3 mb-1">
              <span className="font-mono text-xs font-semibold bg-[#FFF8E8] text-[#9A6000] border border-[#F5A623]/30 px-2 py-0.5 rounded-full">
                v{update.version}
              </span>
              <span className="text-xs text-[var(--ink-mute)]">{update.date}</span>
            </div>
            <p className="text-sm text-[var(--ink-soft)]">{update.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
