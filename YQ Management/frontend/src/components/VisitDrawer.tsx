import React from 'react';
import { VisitSheet } from './visit-sheet';

interface VisitDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  visit: AnyFixMe | null;
}

/**
 * Slide-over visit details for pages outside the Today workbench (inbox,
 * people, appointments, queue history). It is the shared VisitSheet in its
 * `sheet` layout; the detail UI and actions live in components/visit-sheet.
 */
export function VisitDrawer({ isOpen, onClose, visit }: VisitDrawerProps) {
  if (!isOpen || !visit) return null;
  return <VisitSheet layout="sheet" visit={visit} onClose={onClose} />;
}
