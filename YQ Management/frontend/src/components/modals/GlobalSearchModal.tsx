import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import {
  ArrowRight,
  Clock,
  FileText,
  MonitorSmartphone,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { Dialog } from '../ui';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(timer);
    }
    setQuery('');
  }, [isOpen]);

  const quickLinks = [
    {
      label: 'Service Desk',
      href: '/dashboard',
      icon: <MonitorSmartphone className="size-4 text-primary" />,
      category: 'Navigation',
    },
    {
      label: 'Waitlist Queues',
      href: '/dashboard/queues',
      icon: <Clock className="size-4 text-warning" />,
      category: 'Navigation',
    },
    {
      label: 'Workspace Settings',
      href: '/dashboard/settings/workspace',
      icon: <Settings className="size-4 text-on-surface-variant" />,
      category: 'Settings',
    },
    {
      label: 'Billing & Usage',
      href: '/dashboard/settings/billing',
      icon: <FileText className="size-4 text-success" />,
      category: 'Settings',
    },
    {
      label: 'Team & Security',
      href: '/dashboard/settings/team',
      icon: <Users className="size-4 text-primary" />,
      category: 'Settings',
    },
    {
      label: 'Audit Logs',
      href: '/dashboard/settings/team',
      icon: <FileText className="size-4 text-danger" />,
      category: 'Settings',
    },
  ];

  const filteredLinks = query
    ? quickLinks.filter(
        (l) =>
          l.label.toLowerCase().includes(query.toLowerCase()) ||
          l.category.toLowerCase().includes(query.toLowerCase()),
      )
    : quickLinks;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="lg"
      flush
    >
      <div className="flex items-center border-b border-border px-4">
        <Search className="size-4 shrink-0 text-on-surface-variant" />
        <input
          ref={inputRef}
          type="text"
          className="h-12 w-full border-none bg-transparent px-3 text-sm text-on-surface outline-none placeholder:text-outline focus:ring-0"
          placeholder="Search Qmova (Press ESC to close)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="max-h-[60vh] overflow-y-auto p-2">
        {filteredLinks.length > 0 ? (
          <div className="space-y-0.5">
            <h3 className="px-3 py-1.5 text-xs font-medium text-on-surface-variant">
              Quick Actions
            </h3>
            {filteredLinks.map((link, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  router.push(link.href);
                  onClose();
                }}
                className="group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-container-low"
              >
                <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-surface-container-low transition-colors group-hover:border-primary/30">
                  {link.icon}
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-on-surface">{link.label}</span>
                  <span className="text-xs text-on-surface-variant">{link.category}</span>
                </div>
                <ArrowRight className="ml-auto size-4 text-on-surface-variant opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-on-surface-variant">
            No results found for &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border bg-surface-container-low px-4 py-2.5 text-xs text-on-surface-variant">
        <span>Search across your workspace</span>
        <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px]">
          ESC
        </kbd>
      </div>
    </Dialog>
  );
};
