/**
 * Status pill for a settings hub row, from data the hub already loaded.
 * `null` means the row has no on/off state worth showing.
 */
export type SettingsStatus = 'Active' | 'Off' | null;

interface StatusInput {
  tenant?: { customerExperience?: { geolocation?: { enforceCheckinRadius?: boolean } } } | null;
  location?: {
    communicationConfig?: { quietHours?: { enabled?: boolean } } | null;
    smartRules?: Record<string, unknown> | null;
  } | null;
}

export function getSettingsStatus(href: string, { tenant, location }: StatusInput): SettingsStatus {
  switch (href) {
    case '/dashboard/settings/branch?tab=checkin':
      if (!tenant) return null;
      return tenant.customerExperience?.geolocation?.enforceCheckinRadius ? 'Active' : 'Off';
    case '/dashboard/settings/branch?tab=messages':
      if (!location) return null;
      return location.communicationConfig?.quietHours?.enabled ? 'Active' : 'Off';
    case '/dashboard/settings/branch?tab=rules':
      if (!location) return null;
      return Object.values(location.smartRules ?? {}).some((v) => v === true) ? 'Active' : 'Off';
    default:
      return null;
  }
}
