import React from 'react';
import { OfferingDialog } from '../offering/OfferingDialog';

interface ServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  locationId?: string;
  service?: AnyFixMe; // If provided, modal is in EDIT mode
}

/**
 * Compatibility wrapper. The service editor is now the shared OfferingEditor.
 * AdminLayout still imports this name; once it imports OfferingDialog
 * directly, this file can be deleted.
 */
export function ServiceModal(props: ServiceModalProps) {
  return <OfferingDialog {...props} />;
}
