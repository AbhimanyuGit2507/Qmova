/** Services default to accepting walk-ins; only an explicit `false` closes them. */
export function acceptsWalkIns(service: { communicationConfig?: unknown }) {
  const cfg = service.communicationConfig as { walkInEnabled?: boolean } | null;
  return cfg?.walkInEnabled !== false;
}
