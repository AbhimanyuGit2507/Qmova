import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../components/AuthContext';
import { useLocation } from '../../components/LocationContext';
import { MyDeskProvider, useMyDesk } from '../../components/my-desk/MyDeskContext';
import { renderWidget } from '../../components/my-desk/WidgetRegistry';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { RefreshCw, Monitor } from 'lucide-react';
import { Badge, Button, fieldBase } from '@/components/ui';
import { cn } from '@/lib/utils';

interface DeskWidgetConfig {
  id: string;
  type: string;
  position?: { colSpan?: number; rowSpan?: number };
}

interface DeskTemplateItem {
  id: string;
  name: string;
  layout?: DeskWidgetConfig[];
}

interface DeskStaffViewLayout {
  version?: number;
  assignments?: Record<string, string>;
  templates?: DeskTemplateItem[];
}

interface DeskTenant {
  id?: string;
  name?: string;
  staffViewLayout?: DeskStaffViewLayout;
}

function MyDeskContent({ tenant }: { tenant: DeskTenant | null | undefined }) {
  const { user } = useAuth();
  const { refetchVisits, isRealtimeConnected } = useMyDesk();
  const svl = tenant?.staffViewLayout;
  const templates = useMemo(
    () => (svl?.version === 2 ? svl.templates || [] : []),
    [svl],
  );

  const staffId = (user as { staffId?: string } | null)?.staffId || undefined;
  const userId = (user as { id?: string; userId?: string } | null)?.id || (user as { userId?: string } | null)?.userId;
  const defaultTemplateId =
    (staffId && svl?.assignments?.[staffId]) ||
    (userId && svl?.assignments?.[userId]) ||
     templates[0]?.id || null;

  const storageKey = tenant?.id && userId ? `my-desk:template:${tenant.id}:${userId}` : null;
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(storageKey);
    } catch {
      return;
    }
    if (!saved || !templates.some((t) => t.id === saved)) return;
    const t = window.setTimeout(() => setSelectedTemplateId(saved), 0);
    return () => window.clearTimeout(t);
  }, [storageKey, templates]);

  const handleSelectTemplate = (id: string) => {
    setSelectedTemplateId(id);
    if (storageKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, id);
      } catch {
        // ignore storage write failures
      }
    }
  };

  const resolvedSelected =
    selectedTemplateId && templates.some((t) => t.id === selectedTemplateId)
      ? selectedTemplateId
      : null;
  const currentTemplateId = resolvedSelected || defaultTemplateId;
  const currentTemplate = templates.find((t) => t.id === currentTemplateId);

  // Resolve layout: v2 template system → per-staff assignment → default
  const layout = useMemo<DeskWidgetConfig[]>(() => {
    // v2 template system
    if (svl && svl.version === 2) {
      if (currentTemplateId) {
        const tpl = svl.templates?.find((t) => t.id === currentTemplateId);
        if (tpl?.layout?.length) return tpl.layout;
      }
      // fall back to first template
      if (svl.templates && svl.templates.length > 0 && svl.templates[0].layout?.length) {
        return svl.templates[0].layout;
      }
    }

    // v1 legacy flat array
    if (Array.isArray(svl) && svl.length > 0) return svl;

    // built-in default
    return [
      { id: 'current-task-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
      { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
      { id: 'schedule-1', type: 'ScheduleWidget', position: { colSpan: 1, rowSpan: 1 } },
      { id: 'queue-grid-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
    ];
  }, [svl, currentTemplateId]);

  return (
    <div className="flex w-full flex-1 min-h-0 flex-col gap-4">
      <h1 className="sr-only">My Desk</h1>
      {/* Staff Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <span>
            {user?.name || user?.email || 'Staff'}
            {currentTemplate && <span> · {currentTemplate.name} layout</span>}
          </span>
          <Badge tone={isRealtimeConnected ? 'success' : 'warning'} size="sm">
            <span
              className={cn(
                'mr-1.5 inline-block size-1.5 rounded-full',
                isRealtimeConnected ? 'bg-success animate-pulse' : 'bg-warning',
              )}
            />
            {isRealtimeConnected ? 'Live' : 'Syncing'}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Layout template switcher (only when more than one exists) */}
          {templates.length > 1 && (
            <label className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
              <Monitor className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
              <span className="hidden sm:inline">Layout</span>
              <select
                value={currentTemplateId || ''}
                onChange={(e) => handleSelectTemplate(e.target.value)}
                className={cn(fieldBase, 'h-9 w-auto min-w-[160px] pr-8 text-sm font-medium')}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <Button type="button" variant="outline" size="sm" onClick={() => refetchVisits()}>
            <RefreshCw className="size-3.5" aria-hidden />
            Refresh
          </Button>
        </div>
      </div>

      {/* Grid Canvas */}
      <div className="flex-1 min-h-0">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 auto-rows-[minmax(320px,auto)]">
          {layout.map((widgetConfig: DeskWidgetConfig) => {
            const colSpan = widgetConfig.position?.colSpan || 1;
            const rowSpan = widgetConfig.position?.rowSpan || 1;

            return (
              <div
                key={widgetConfig.id}
                className={`min-h-[320px] ${
                  colSpan === 2
                    ? 'lg:col-span-2'
                    : colSpan === 3
                    ? 'lg:col-span-3'
                    : 'col-span-1'
                } ${
                  rowSpan === 2 ? 'lg:row-span-2' : 'row-span-1'
                }`}
              >
                {renderWidget(widgetConfig.type, {
                  widgetId: widgetConfig.id,
                  ...widgetConfig,
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function MyDesk() {
  const { user } = useAuth();
  const { activeLocationId } = useLocation();
  const staffId = (user as { staffId?: string } | null)?.staffId || undefined;

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
  });

  return (
    <MyDeskProvider staffId={staffId} locationId={activeLocationId || undefined}>
      <AdminLayout pageTitle="My Desk" pageSubtitle="Localized staff station & service counter">
        <Head>
          <title>My Desk | {tenant?.name || 'Workspace'}</title>
        </Head>
        <MyDeskContent tenant={tenant} />
      </AdminLayout>
    </MyDeskProvider>
  );
}
