import {
  formatDistanceKm,
  getContrastForeground,
  haversineKm,
  normalizeCustomerExperience,
} from '@yq/shared';

describe('@yq/shared customer experience & geolocation helpers', () => {
  it('normalizeCustomerExperience preserves defaults and sanitizes invalid values', () => {
    const normalized = normalizeCustomerExperience({
      pwa: { enabled: false, appName: 'Clinic Express' },
      geolocation: { autoSelectNearest: true, checkinRadiusMeters: 300 },
      otp: { requiredOnBooking: false, channels: ['email', 'invalid' as any] },
    });

    expect(normalized.pwa?.enabled).toBe(false);
    expect(normalized.pwa?.appName).toBe('Clinic Express');
    expect(normalized.geolocation?.enabled).toBe(true);
    expect(normalized.geolocation?.autoSelectNearest).toBe(true);
    expect(normalized.geolocation?.checkinRadiusMeters).toBe(300);
    expect(normalized.otp?.requiredOnBooking).toBe(false);
    expect(normalized.otp?.channels).toEqual(['email']);
  });

  it('haversineKm and formatDistanceKm compute distance cleanly', () => {
    expect(haversineKm(-26.2041, 28.0473, -26.2041, 28.0473)).toBe(0);
    expect(formatDistanceKm(0.02)).toBe('50 m away');
    expect(formatDistanceKm(0.42)).toBe('400 m away');
    expect(formatDistanceKm(3.45)).toBe('3.5 km away');
    expect(formatDistanceKm(18.9)).toBe('19 km away');
  });

  it('getContrastForeground ensures high-contrast text on bright vs dark brand colors', () => {
    expect(getContrastForeground('#4f46e5')).toBe('#FFFFFF');
    expect(getContrastForeground('#fde047')).toBe('#0F172A');
    expect(getContrastForeground('#ffffff')).toBe('#0F172A');
    expect(getContrastForeground('#111827')).toBe('#FFFFFF');
  });
});
