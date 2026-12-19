import UnifiedMessagesStudio from './UnifiedMessagesStudio';

/** Direct template studio entry point (preserves legacy ?tab=templates deep links). */
export default function OmnichannelTemplatesTab() {
  return <UnifiedMessagesStudio initialEventKey="APPOINTMENT_BOOKED" />;
}
