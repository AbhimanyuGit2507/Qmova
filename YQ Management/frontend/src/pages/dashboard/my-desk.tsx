import React, { useMemo, useState } from 'react';
import Head from 'next/head';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../components/AuthContext';
import { useLocation } from '../../components/LocationContext';
import { MyDeskProvider, useMyDesk } from '../../components/my-desk/MyDeskContext';
import { renderWidget } from '../../components/my-desk/WidgetRegistry';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { RefreshCw, Monitor } from 'lucide-react';
import { Button } from '@/components/ui';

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
  staffViewLayout?: DeskStaffViewLayout;
}

function MyDeskContent({ tenant }: { tenant: DeskTenant | null | undefined }) {
  const { user } = useAuth();
  const { refetchVisits } = useMyDesk();
  const svl = tenant?.staffViewLayout;
  const templates = svl?.version === 2 ? svl.templates || [] : [];

  const staffId = (user as { staffId?: string } | null)?.staffId || undefined;
  const defaultTemplateId = (staffId && svl?.assignments?.[staffId]) || templates[0]?.id || null;

  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  const currentTemplateId = selectedTemplateId || defaultTemplateId;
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
    <div className="max-w-7xl mx-auto py-5 px-4 sm:px-6 lg:px-8 flex flex-col min-h-[calc(100vh-80px)]">
      {/* Staff Action Header */}
      <div className="mb-5 flex flex-col justify-between gap-3 border-b border-border pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline-sm font-bold">My Desk</h1>
          <p className="mt-0.5 text-body-sm text-on-surface-variant">
            {user?.name || user?.email || 'Staff'}
            {currentTemplate && <span> · {currentTemplate.name} layout</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layout template switcher (only when more than one exists) */}
          {templates.length > 1 && (
            <label className="flex items-center gap-2 text-body-sm font-medium text-on-surface-variant">
              <Monitor className="size-4 shrink-0" aria-hidden />
              <span className="hidden sm:inline">Layout</span>
              <select
                value={currentTemplateId || ''}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="h-10 rounded-lg border border-border bg-surface-container-lowest px-3 text-sm font-semibold text-on-surface outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <Button variant="secondary" onClick={() => refetchVisits()}>
            <RefreshCw className="size-4" aria-hidden />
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
