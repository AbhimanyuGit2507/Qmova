import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlobalSearchItems,
  resolveGlobalTarget,
  searchGlobalWorkspace,
} from '../../src/lib/global-search.ts';

const adminUser = { role: 'ADMIN', allowedPages: [] };
const staffUser = { role: 'STAFF', allowedPages: [] };
const managerLimited = { role: 'MANAGER', allowedPages: ['appointments', 'queues'] };

test('global search enforces RBAC across actions, settings, queues, and journeys', () => {
  const adminItems = buildGlobalSearchItems({
    user: adminUser,
    serviceDeskLabel: 'Patient Flow',
    queues: [{ id: 'q1', name: 'Main Gate Queue', location: { name: 'HQ' } }],
    flows: [{ id: 'f1', name: 'Check-in Journey' }],
    services: [{ id: 's1', name: 'Dental Checkup', expectedDuration: 20, basePrice: 25000 }],
    locations: [{ id: 'l1', name: 'Theresa Park Branch', city: 'Pretoria' }],
  });
  assert.ok(adminItems.some((i) => i.id === 'entity:queue:q1'));
  assert.ok(adminItems.some((i) => i.id === 'gs:operations-services'));

  const staffItems = buildGlobalSearchItems({
    user: staffUser,
    queues: [{ id: 'q1', name: 'Main Gate Queue' }],
    services: [{ id: 's1', name: 'Dental Checkup' }],
  });
  assert.ok(!staffItems.some((i) => i.id === 'entity:queue:q1'));
  assert.ok(!staffItems.some((i) => i.id === 'gs:operations-services'));
  assert.ok(staffItems.some((i) => i.id === 'page:my-desk'));

  const mgrItems = buildGlobalSearchItems({
    user: managerLimited,
    queues: [{ id: 'q1', name: 'Main Gate Queue' }],
    flows: [{ id: 'f1', name: 'Check-in Journey' }],
  });
  assert.ok(mgrItems.some((i) => i.id === 'entity:queue:q1'));
  assert.ok(!mgrItems.some((i) => i.id === 'entity:flow:f1'));
  assert.ok(adminItems.some((i) => i.id === 'entity:flow:f1' && i.entityType === 'flow' && i.breadcrumb.includes('Services')));
});

test('global search supports typo tolerance, semantic intents, and scope filtering', () => {
  const items = buildGlobalSearchItems({
    user: adminUser,
    queues: [{ id: 'q1', name: 'Triage Desk' }],
    services: [{ id: 's1', name: 'Eye Exam', expectedDuration: 30 }],
  });

  const typoPage = searchGlobalWorkspace(items, 'analtics');
  assert.equal(typoPage[0]?.item.href, '/dashboard/analytics');

  const semanticTime = searchGlobalWorkspace(items, 'time');
  assert.ok(semanticTime.some((r) => r.item.id === 'page:appointments' || r.item.id === 'gs:operations-services'));

  const onlyRecords = searchGlobalWorkspace(items, 'exam', 'records');
  assert.equal(onlyRecords[0]?.item.id, 'gs:entity-service-s1');

  const resolvedModal = resolveGlobalTarget(onlyRecords[0].item, 'exam timing');
  assert.equal(resolvedModal.href, '/dashboard/services?edit=s1&section=availability');
  assert.equal(resolvedModal.sectionHint, 'Timing & Availability');
});

test('global search indexes live customer visits/tickets cleanly', () => {
  const items = buildGlobalSearchItems({
    user: adminUser,
    visits: [
      {
        id: 'v1',
        customerName: 'Aarav Patel',
        displayId: 'A-014',
        customerPhone: '+919876543210',
        currentState: 'WAITING',
        service: { name: 'Consultation' },
      },
    ],
  });

  const hits = searchGlobalWorkspace(items, 'A-014');
  assert.equal(hits[0]?.item.kind, 'record');
  assert.equal(hits[0]?.item.entityType, 'visit');
  assert.equal(hits[0]?.item.visitPayload?.id, 'v1');
});

