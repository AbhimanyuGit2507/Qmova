import React, { useMemo } from 'react';
import Head from 'next/head';
import { useQuery } from '@tanstack/react-query';
import {
  resolveCanonicalIndustry,
  resolveStationWidgetColSpan,
  resolveStationWidgetRowSpan,
  type StationLayoutData,
  type StationMode,
  type StationTemplateConfig,
  type StationWidgetConfig,
} from '@yq/shared';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../components/AuthContext';
import { useLocation } from '../../components/LocationContext';
import { MyDeskProvider } from '../../components/my-desk/MyDeskContext';
import { StationShiftBar } from '../../components/my-desk/StationShiftBar';
import { renderWidget } from '../../components/my-desk/WidgetRegistry';
import { fetchApi } from '../../lib/api';

interface DeskTenant {
  id?: string;
  name?: string;
  businessType?: string | null;
  staffViewLayout?: StationLayoutData | StationWidgetConfig[];
}

function StationContent({ tenant }: { tenant: DeskTenant | null | undefined }) {
  const { user } = useAuth();
  const svl = tenant?.staffViewLayout;
  const industry = resolveCanonicalIndustry(tenant?.businessType);

  const templates = useMemo<StationTemplateConfig[]>(
    () =>
      svl && !Array.isArray(svl) && svl.version === 2
        ? svl.templates || []
        : [],
    [svl],
  );

  // Layout is strictly assigned in Settings (Staff View Builder / Team).
  // Staff cannot switch or override their Station template inside Station.
  const staffId = (user as { staffId?: string } | null)?.staffId || undefined;
  const userId =
    (user as { id?: string; userId?: string } | null)?.id ||
    (user as { userId?: string } | null)?.userId;
  const assignments =
    svl && !Array.isArray(svl) && svl.version === 2 ? svl.assignments || {} : {};
  const assignedTemplateId =
    (staffId && assignments[staffId]) ||
    (userId && assignments[userId]) ||
    templates[0]?.id ||
    null;

  const currentTemplate = templates.find((t) => t.id === assignedTemplateId);
  const mode: StationMode =
    currentTemplate?.mode || industry.roles[0]?.mode || 'split';
  const stationLabel =
    currentTemplate?.stationLabel ||
    industry.defaultStationLabel ||
    'Station';

  const layout = useMemo<StationWidgetConfig[]>(() => {
    if (currentTemplate?.layout?.length) return currentTemplate.layout;
    if (templates.length > 0 && templates[0].layout?.length) {
      return templates[0].layout;
    }
    if (Array.isArray(svl) && svl.length > 0) return svl;
    return [
      { id: 'current-task-1', type: 'CurrentTicketWidget', position: { colSpan: 1, rowSpan: 2 } },
      { id: 'pipeline-1', type: 'VisitPipelineWidget', position: { colSpan: 2, rowSpan: 1 } },
      { id: 'history-1', type: 'CustomerHistoryWidget', position: { colSpan: 1, rowSpan: 1 } },
      { id: 'schedule-1', type: 'ScheduleWidget', position: { colSpan: 1, rowSpan: 1 } },
      { id: 'queue-grid-1', type: 'QueueGridWidget', position: { colSpan: 2, rowSpan: 1 } },
    ];
  }, [currentTemplate, templates, svl]);

  const gridClass =
    mode === 'focus'
      ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 auto-rows-[minmax(320px,auto)]'
      : mode === 'kds'
        ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 auto-rows-[minmax(300px,auto)]'
        : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 auto-rows-[minmax(320px,auto)]';

  return (
    <div className="flex w-full flex-1 min-h-0 flex-col gap-4" data-station-mode={mode}>
      <h1 className="sr-only">{stationLabel}</h1>

      <StationShiftBar
        staffName={user?.name || user?.email || industry.providerLabel}
        stationLabel={stationLabel}
        templateName={currentTemplate?.name}
        mode={mode}
        timerPresets={
          currentTemplate?.timerPresetsMinutes ||
          industry.roles[0]?.timerPresetsMinutes
        }
        showQrScan={
          !currentTemplate?.enabledActions ||
          currentTemplate.enabledActions.includes('scan_qr')
        }
        showAiBrief={
          !currentTemplate?.enabledActions ||
          currentTemplate.enabledActions.includes('ai_brief')
        }
      />

      <div className="flex-1 min-h-0">
        <div className={gridClass}>
          {layout.map((widgetConfig) => {
            const colSpan =
              mode === 'focus' && (widgetConfig.position?.colSpan || 1) >= 2
                ? 'lg:col-span-2'
                : resolveStationWidgetColSpan(widgetConfig.position?.colSpan);
            const rowSpan = resolveStationWidgetRowSpan(widgetConfig.position?.rowSpan);

            return (
              <div
                key={widgetConfig.id}
                className={`min-h-[300px] ${colSpan} ${rowSpan}`}
              >
                {renderWidget(widgetConfig.type, {
                  widgetId: widgetConfig.id,
                  ...widgetConfig,
                  config: {
                    ...(widgetConfig.config || {}),
                    ...(currentTemplate?.quickNoteChips
                      ? { quickNoteChips: currentTemplate.quickNoteChips }
                      : {}),
                  },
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

  const { data: tenant } = useQuery<DeskTenant | null>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
  });

  const industry = resolveCanonicalIndustry(tenant?.businessType);
  const pageTitle = industry.defaultStationLabel || 'Station';

  return (
    <MyDeskProvider staffId={staffId} locationId={activeLocationId || undefined}>
      <AdminLayout
        pageTitle={pageTitle}
        pageSubtitle={`${industry.label} · assigned layout managed in Settings`}
      >
        <Head>
          <title>{pageTitle} | {tenant?.name || 'Workspace'}</title>
        </Head>
        <StationContent tenant={tenant} />
      </AdminLayout>
    </MyDeskProvider>
  );
}
