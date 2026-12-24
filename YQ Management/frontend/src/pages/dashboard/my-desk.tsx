import React, { useMemo } from 'react';
import Head from 'next/head';
import { useQuery } from '@tanstack/react-query';
import {
  deskFor,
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
import { MyDeskProvider, useMyDesk } from '../../components/my-desk/MyDeskContext';
import { StationShiftBar } from '../../components/my-desk/StationShiftBar';
import { renderWidget } from '../../components/my-desk/WidgetRegistry';
import { fetchApi } from '../../lib/api';

interface DeskTenant {
  id?: string;
  name?: string;
  businessType?: string | null;
  staffViewLayout?: StationLayoutData | StationWidgetConfig[];
}

/** Panels that say something before a visitor is chosen. */
const WITHOUT_A_VISIT = ['CurrentTicketWidget', 'QueueGridWidget', 'ScheduleWidget', 'TeamCommsWidget'];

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

  // Layout is strictly assigned in Settings (My Desk layouts / Team).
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
  const desk = deskFor(industry, (user as { jobTitle?: string } | null)?.jobTitle);
  const mode: StationMode = currentTemplate?.mode || desk.mode;
  const stationLabel = currentTemplate?.stationLabel || desk.stationLabel;

  const { activeVisit } = useMyDesk();
  const layout = useMemo<StationWidgetConfig[]>(() => {
    const own = [currentTemplate?.layout, Array.isArray(svl) ? svl : null].find((l) => l?.length);
    const widgets = own ?? (desk.widgets as StationWidgetConfig[]);
    // With nobody at the desk, panels about "this visit" would all be empty.
    return activeVisit ? widgets : widgets.filter((w) => WITHOUT_A_VISIT.includes(w.type));
  }, [currentTemplate, svl, desk, activeVisit]);

  const gridClass =
    mode === 'focus'
      ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 grid-flow-dense auto-rows-[minmax(320px,auto)]'
      : mode === 'kds'
        ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 grid-flow-dense auto-rows-[minmax(300px,auto)]'
        : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 grid-flow-dense auto-rows-[minmax(320px,auto)]';

  return (
    <div className="flex w-full flex-1 min-h-0 flex-col gap-4" data-station-mode={mode}>
      <h1 className="sr-only">{stationLabel}</h1>

      <StationShiftBar
        staffName={user?.name || user?.email || industry.providerLabel}
        stationLabel={stationLabel}
        templateName={currentTemplate?.name}
        timerPresets={
          currentTemplate?.timerPresetsMinutes ||
          desk.timerPresetsMinutes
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
    queryFn: () => fetchApi('/tenant/me'),
  });


  return (
    <MyDeskProvider staffId={staffId} locationId={activeLocationId || undefined}>
      <AdminLayout
        pageTitle="My Desk"
      >
        <Head>
          <title>{`My Desk | ${tenant?.name || 'Qmova'}`}</title>
        </Head>
        <StationContent tenant={tenant} />
      </AdminLayout>
    </MyDeskProvider>
  );
}
