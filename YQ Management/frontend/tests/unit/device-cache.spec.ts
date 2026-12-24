import { test, expect } from '@playwright/test';
import {
  boardVisit,
  claimDevice,
  clearDeviceData,
  deviceTenant,
  deviceUser,
  MAX_AGE_MS,
  readEntry,
  saveEntry,
} from '../../src/lib/offline/device-cache';
import { readActions, writeActions } from '../../src/lib/offline/action-queue';
import { memoryStorage } from './helpers/memory-storage';

test('keeps the last board with the time it was loaded', () => {
  const s = memoryStorage();
  saveEntry('desk', [{ id: 'v1' }], 5000, s);
  expect(readEntry('desk', 6000, s)).toEqual({ savedAt: 5000, data: [{ id: 'v1' }] });
});

test('drops a copy older than a shift, and survives damaged storage', () => {
  const s = memoryStorage({ 'qmova.device.board.bad': '{oops' });
  saveEntry('desk', [], 0, s);
  expect(readEntry('desk', MAX_AGE_MS + 1, s)).toBeNull();
  expect(readEntry('bad', 0, s)).toBeNull();
});

test('sign-out removes every board and waiting action but not other settings', () => {
  const s = memoryStorage({ theme: 'dark' });
  claimDevice('t1:u1', s);
  saveEntry('desk', [], 1, s);
  writeActions([{ id: 'a', type: 'call', visitId: 'v', label: '1', createdAt: 1, status: 'pending' }], s);
  clearDeviceData(s);
  expect(s.length).toBe(1);
  expect(s.getItem('theme')).toBe('dark');
});

test('another person or another workspace never sees the last board', () => {
  const s = memoryStorage();
  claimDevice('t1:u1', s);
  saveEntry('desk', [{ id: 'v1' }], 1, s);
  expect(claimDevice('t1:u1', s)).toBe(false);
  expect(readEntry('desk', 2, s)).not.toBeNull();
  expect(claimDevice('t2:u1', s)).toBe(true);
  expect(readEntry('desk', 2, s)).toBeNull();
  expect(readActions(s)).toEqual([]);
});

test('no tokens, contacts, notes or clinical data reach the device', () => {
  const stored = JSON.stringify([
    boardVisit({
      id: 'v1', displayId: 'A-1', currentState: 'WAITING', accessToken: 'SECRET', phone: 'SECRET', email: 'SECRET',
      notes: 'SECRET', priority: 1000, clinicalNotes: [{ diagnosis: 'SECRET' }], prescriptions: ['SECRET'],
      customer: { name: 'Ann', phone: 'SECRET', medicalProfile: 'SECRET' },
      service: { id: 's', name: 'Checkup', basePrice: 'SECRET' },
      metadata: { acuityLevel: 'SECRET', lastAnnouncedAt: 'x', runningLate: { minutes: 5, note: 'SECRET' } },
      visitSteps: [{ id: 'st', status: 'ACTIVE', formData: 'SECRET', templateStep: { id: 'ts', config: 'SECRET' } }],
    }),
    deviceTenant({ id: 't', name: 'N', smtpPassword: 'SECRET', kioskKey: 'SECRET', locations: [{ id: 'l', name: 'L', phone: 'SECRET' }] }),
    deviceUser({ id: 'u', tenantId: 't', role: 'OWNER', email: 'SECRET', token: 'SECRET' }),
  ]);
  expect(stored).not.toContain('SECRET');
  expect(stored).toContain('Ann');
  expect(boardVisit({ priority: 1000 }).priority).toBe(100);
});
