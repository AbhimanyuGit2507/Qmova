import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessPath, getPrimaryNav, PRIMARY_NAV, getAccessibleEntries, getGotoMap, getVisibleSettingsGroups, filterPaletteItems, getAccessibleActions, isSettingsItemActive, scopedHref, settingsItemHref, SETTINGS_GROUPS, splitSettings } from '../../src/lib/navigation.ts';
import { createShortcutState, handleShortcutKey, isTypingTarget, CHORD_TIMEOUT_MS } from '../../src/lib/keyboard-shortcuts.ts';
import { resolveOnboarding, describeProgress, type OnboardingStatuses, type OnboardingStepId } from '../../src/lib/onboarding-queue.ts';

const admin = { role: 'ADMIN', allowedPages: [] };
const op = { role: 'OPERATOR', allowedPages: ['appointments', 'settings-members'] };
const staff = { role: 'STAFF', allowedPages: [] };
const ctx = (o = {}) => ({ target: null, gotoMap: { d: '/dashboard', s: '/dashboard/service-desk' }, blocked: false, overlayOpen: false, now: 1000, ...o });
const k = (key: string, o = {}) => ({ key, ...o });

test('settings groups', () => {
  assert.deepEqual(SETTINGS_GROUPS.map(g => g.label), ['This branch','Organization','Branches','Services','Team & Roles','Messaging','Payments','Billing','Developer']);
  assert.deepEqual(SETTINGS_GROUPS.filter(g => g.scope === 'branch').map(g => g.id), ['branch']);
  assert.ok(SETTINGS_GROUPS.every(g => g.items.every(i => i.description)), 'every hub row has a description');
  assert.equal(canAccessPath({ role: 'MANAGER', allowedPages: ['settings-operations'] }, '/dashboard/settings/branch'), true);
  assert.equal(canAccessPath(op, '/dashboard/settings/branch'), false);
  assert.ok(getVisibleSettingsGroups(admin).find(g => g.id === 'team')!.items.some(i => i.path.endsWith('/team')));
  const g = getVisibleSettingsGroups(op);
  assert.deepEqual(g.map(x => x.id), ['organization', 'team']);
  assert.ok(g[1].items.some(i => i.label === 'Team & Staff'));
});
test('access rules', () => {
  assert.equal(canAccessPath(op, '/dashboard/settings/members'), true);
  assert.equal(canAccessPath(op, '/dashboard/settings/team'), true);
  assert.equal(canAccessPath(staff, '/dashboard/people'), false);
  assert.equal(canAccessPath(staff, '/dashboard/my-desk'), true);
  assert.equal(canAccessPath(admin, '/dashboard/my-desk'), true);
  assert.equal(canAccessPath(op, '/dashboard/services'), false);
  assert.equal(canAccessPath(op, '/dashboard/offerings'), false);
  assert.equal(canAccessPath({ role: 'MANAGER', allowedPages: ['journeys'] }, '/dashboard/services'), true);
  assert.equal(canAccessPath({ role: 'MANAGER', allowedPages: ['journeys'] }, '/dashboard/offerings'), true);
  assert.equal(canAccessPath({ role: 'MANAGER', allowedPages: ['people'] }, '/dashboard/customers'), true);
  assert.equal(canAccessPath({ role: 'MANAGER', allowedPages: ['queues'] }, '/dashboard/settings/lines'), true);
});
test('primary nav is 7 calm items', () => {
  assert.deepEqual(PRIMARY_NAV.map(i => i.label), ['Live Board', 'Schedule', 'Inbox', 'Services', 'Customers', 'Payments', 'Analytics']);
  assert.equal(getPrimaryNav(admin).length, 7);
  assert.equal(getPrimaryNav(admin, { serviceDeskLabel: 'Patient Flow' })[0].label, 'Patient Flow');
  assert.deepEqual(getPrimaryNav(op).map(i => i.id), ['appointments']);
  assert.deepEqual(getPrimaryNav(staff), []);
});
test('palette entries respect access', () => {
  const ids = getAccessibleEntries(op).map(e => e.id);
  assert.ok(ids.includes('appointments') && !ids.includes('queues') && !ids.includes('super-admin'));
  assert.deepEqual(getAccessibleEntries(staff).map(e => e.id).filter(i => !i.startsWith('settings')), ['my-desk']);
  assert.ok(getAccessibleEntries({ role: 'SUPER_ADMIN' }).some(e => e.id === 'super-admin'));
  assert.deepEqual(getAccessibleActions(op).map(a => a.id), ['new-appointment']);
  assert.deepEqual(getAccessibleActions(staff), []);
  assert.equal(getGotoMap(admin).t, '/dashboard/settings/team?tab=team');
  assert.equal(getGotoMap(op).q, undefined);
});
test('filter', () => {
  assert.equal(filterPaletteItems([{label:'Queues'},{label:'Schedule',keywords:['calendar']}], 'cal')[0].label, 'Schedule');
});
test('active tab', () => {
  const it = SETTINGS_GROUPS.find(g => g.id === 'branches')!.items[0];
  assert.equal(isSettingsItemActive(it, '/dashboard/settings/operations', null), true);
  assert.equal(isSettingsItemActive(it, '/dashboard/settings/operations', 'services'), false);
});
test('shortcuts', () => {
  const s = createShortcutState();
  assert.deepEqual(handleShortcutKey(s, k('k', { ctrlKey: true }), ctx()), { type: 'palette' });
  assert.equal(handleShortcutKey(s, k('k', { metaKey: true }), ctx({ blocked: true })), null);
  assert.deepEqual(handleShortcutKey(s, k('?', { shiftKey: true }), ctx()), { type: 'help' });
  assert.deepEqual(handleShortcutKey(s, k('/'), ctx()), { type: 'focus-search' });
  assert.equal(handleShortcutKey(s, k('/'), ctx({ target: { tagName: 'INPUT', getAttribute: () => 'text' } })), null);
  assert.equal(handleShortcutKey(s, k('g'), ctx({ target: { tagName: 'TEXTAREA' } })), null);
  assert.deepEqual(handleShortcutKey(s, k('g'), ctx()), { type: 'pending-goto' });
  assert.deepEqual(handleShortcutKey(s, k('s'), ctx({ now: 1500 })), { type: 'goto', href: '/dashboard/service-desk' });
  handleShortcutKey(s, k('g'), ctx());
  assert.equal(handleShortcutKey(s, k('d'), ctx({ now: 1000 + CHORD_TIMEOUT_MS + 1 })), null);
  handleShortcutKey(s, k('g'), ctx());
  assert.equal(handleShortcutKey(s, k('x'), ctx()), null);
  assert.equal(handleShortcutKey(s, k('d'), ctx()), null);
  assert.equal(handleShortcutKey(s, k('?'), ctx({ overlayOpen: true })), null);
  assert.equal(isTypingTarget({ tagName: 'DIV', getAttribute: (n: string) => n === 'contenteditable' ? 'true' : null }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT', getAttribute: () => 'checkbox' }), false);
});
test('onboarding queue', () => {
  const all = (o: Partial<OnboardingStatuses> = {}): OnboardingStatuses => ({ welcome: 'done', plan: 'done', policies: 'done', 'queue-migration': 'done', ...o });
  assert.deepEqual(resolveOnboarding(all()), { current: null, settled: true });
  assert.equal(resolveOnboarding(all({ welcome: 'pending', plan: 'pending' })).current, 'welcome');
  assert.deepEqual(resolveOnboarding(all({ plan: 'unknown', policies: 'pending' })), { current: null, settled: false });
  assert.equal(resolveOnboarding(all({ policies: 'pending' }), true).current, null);
  assert.deepEqual(describeProgress('plan', new Set<OnboardingStepId>(['welcome', 'plan', 'policies'])), { index: 2, total: 3 });
});

test('settings: a few essentials first, everything else still under Advanced', () => {
  const groups = getVisibleSettingsGroups({ role: 'OWNER' });
  const { essentials, advanced } = splitSettings(groups);
  assert.equal(essentials.length, 6);
  const before = groups.flatMap((g) => g.items.map(settingsItemHref)).sort();
  const after = [...essentials, ...advanced.flatMap((g) => g.items)].map(settingsItemHref).sort();
  assert.deepEqual(after, before);
});

test('settings: branch pages open on the branch in use', () => {
  const { essentials } = splitSettings(getVisibleSettingsGroups({ role: 'OWNER' }));
  const hours = essentials.find((i) => i.tab === 'hours');
  assert.ok(hours);
  assert.equal(scopedHref(hours, 'b1'), '/dashboard/settings/branch?tab=hours&locationId=b1');
  assert.equal(scopedHref(essentials[0], 'b1'), '/dashboard/settings/workspace');
});
