/**
 * Status pill for a settings hub row, from data the hub already loaded.
 * `null` means the row has no on/off state worth showing.
 */
export type SettingsStatus = 'Active' | 'Off' | null;

interface StatusInput {
  tenant?: {
    whatsappConnected?: boolean;
    customerExperience?: { geolocation?: { enforceCheckinRadius?: boolean } };
  } | null;
  location?: {
    communicationConfig?: { quietHours?: { enabled?: boolean } } | null;
    smartRules?: Record<string, unknown> | null;
  } | null;
}

export function getSettingsStatus(href: string, { tenant, location }: StatusInput): SettingsStatus {
  const [path, qs = ''] = href.split('?');
  const tab = new URLSearchParams(qs).get('tab');

  if (path === '/dashboard/settings/branch') {
    if (tab === 'checkin') {
      if (!tenant) return null;
      return tenant.customerExperience?.geolocation?.enforceCheckinRadius ? 'Active' : 'Off';
    }
    if (tab === 'messages') {
      if (!location) return null;
      return location.communicationConfig?.quietHours?.enabled ? 'Active' : 'Off';
    }
    if (tab === 'rules') {
      if (!location) return null;
      const rules = location.smartRules ?? {};
      // Stopping walk-ins before closing time is on until it is switched off.
      const on = rules.stopWalkInsPastClosing !== false || Object.values(rules).some((v) => v === true);
      return on ? 'Active' : 'Off';
    }
  }

  if (path === '/dashboard/settings/integrations' && tab === 'whatsapp') {
    if (!tenant || typeof tenant.whatsappConnected !== 'boolean') return null;
    return tenant.whatsappConnected ? 'Active' : 'Off';
  }

  return null;
}
