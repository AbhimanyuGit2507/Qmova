import React from 'react';
import { CurrentTicketWidget } from './widgets/CurrentTicketWidget';
import { CustomerHistoryWidget } from './widgets/CustomerHistoryWidget';
import { CustomFormWidget } from './widgets/CustomFormWidget';
import { QueueGridWidget } from './widgets/QueueGridWidget';
import { ScheduleWidget } from './widgets/ScheduleWidget';
import { ClinicalNotesWidget } from './widgets/ClinicalNotesWidget';
import { PrescriptionWidget } from './widgets/PrescriptionWidget';
import { TeamCommsWidget } from './widgets/TeamCommsWidget';
import { VisitPipelineWidget } from './widgets/VisitPipelineWidget';
import { StructuredRecordWidget } from './widgets/StructuredRecordWidget';

// A mapping of string IDs from the JSON config to actual React components
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const WIDGET_MAP: Record<string, React.ComponentType<any>> = {
  CurrentTicketWidget: CurrentTicketWidget,
  CustomerHistoryWidget: CustomerHistoryWidget,
  CustomFormWidget: CustomFormWidget,
  QueueGridWidget: QueueGridWidget,
  ScheduleWidget: ScheduleWidget,
  ClinicalNotesWidget: ClinicalNotesWidget,
  PrescriptionWidget: PrescriptionWidget,
  TeamCommsWidget: TeamCommsWidget,
  VisitPipelineWidget: VisitPipelineWidget,
  StructuredRecordWidget: StructuredRecordWidget,
};

export const renderWidget = (type: string, props: Record<string, unknown>) => {
  const Component = WIDGET_MAP[type];
  if (!Component) {
    return (
      <div className="p-4 rounded-xl bg-danger-soft text-danger border border-danger/25 text-xs font-medium">
        Unknown Widget: {type}
      </div>
    );
  }
  return <Component {...props} />;
};
