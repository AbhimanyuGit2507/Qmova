import { test, expect } from '@playwright/test';
import {
  canEdit,
  canSave,
  changedParts,
  initialRecord,
  isDirty,
  recordReducer,
  type RecordAction,
  type RecordState,
} from '../../src/lib/clinical-record';
import { accessLine, describeSnapshot, formToProfile, profileToForm } from '../../src/lib/clinical-forms';
import { freshnessMessage } from '../../src/lib/offline/messages';

interface Note {
  text: string;
}
const empty: Note = { text: '' };
const run = (actions: RecordAction<Note>[], from: RecordState<Note> = initialRecord(empty)) =>
  actions.reduce(recordReducer<Note>, from);
const opened: RecordAction<Note>[] = [{ type: 'open', key: 'v1', empty }];
const loaded = (text: string, updatedAt: string | null = 't1'): RecordAction<Note> => ({
  type: 'loaded',
  key: 'v1',
  record: { form: { text }, updatedAt },
});

test.describe('clinical record safety', () => {
  test('nothing can be typed or saved before the saved record was read', () => {
    const loading = run([...opened, { type: 'edit', form: { text: 'x' } }]);
    expect(canEdit(loading)).toBe(false);
    expect(loading.form.text).toBe('');

    const failed = run([...opened, { type: 'loadFailed', key: 'v1', status: 503 }, { type: 'edit', form: { text: 'x' } }]);
    expect(failed.status).toBe('error');
    expect(canSave(failed)).toBe(false);
    expect(failed.form.text).toBe('');
  });

  test('a failed refresh does not lock a record that is already open', () => {
    const s = run([...opened, loaded('a'), { type: 'loadFailed', key: 'v1', status: 503 }]);
    expect(s.status).toBe('ready');
  });

  test('an answer for a visit that is no longer open is ignored', () => {
    const s = run([...opened, { type: 'open', key: 'v2', empty }, loaded('from v1')]);
    expect(s.key).toBe('v2');
    expect(s.status).toBe('loading');
    expect(s.form.text).toBe('');
  });

  test('text typed while a save is on its way stays unsaved', () => {
    const s = run([
      ...opened,
      loaded('a'),
      { type: 'edit', form: { text: 'ab' } },
      { type: 'saving', key: 'v1' },
      { type: 'edit', form: { text: 'abc' } },
      { type: 'saved', key: 'v1', sent: { text: 'ab' }, updatedAt: 't2' },
    ]);
    expect(s.form.text).toBe('abc');
    expect(isDirty(s)).toBe(true);
    expect(s.updatedAt).toBe('t2');
  });

  const clash = run([
    ...opened,
    loaded('a'),
    { type: 'edit', form: { text: 'mine' } },
    { type: 'saving', key: 'v1' },
    { type: 'conflict', key: 'v1', theirs: { form: { text: 'theirs' }, updatedAt: 't9' } },
  ]);

  test('someone else saved first: my text stays and saving waits for a choice', () => {
    expect(clash.form.text).toBe('mine');
    expect(clash.conflict?.form.text).toBe('theirs');
    expect(canSave(clash)).toBe(false);
  });

  test('keeping mine saves on top of their version', () => {
    const s = run([{ type: 'keepMine' }], clash);
    expect(s.form.text).toBe('mine');
    expect(s.updatedAt).toBe('t9');
    expect(canSave(s)).toBe(true);
  });

  test('taking theirs keeps my text within reach', () => {
    const theirs = run([{ type: 'takeTheirs' }], clash);
    expect(theirs.form.text).toBe('theirs');
    expect(isDirty(theirs)).toBe(false);
    const back = run([{ type: 'bringBack' }], theirs);
    expect(back.form.text).toBe('mine');
    expect(isDirty(back)).toBe(true);
  });

  test('a kept draft comes back, and clashes when the record moved meanwhile', () => {
    const same = run([
      ...opened,
      { ...loaded('a'), draft: { form: { text: 'draft' }, baseUpdatedAt: 't1' } } as RecordAction<Note>,
    ]);
    expect(same.form.text).toBe('draft');
    expect(same.conflict).toBeNull();
    const moved = run([
      ...opened,
      { ...loaded('b', 't2'), draft: { form: { text: 'draft' }, baseUpdatedAt: 't1' } } as RecordAction<Note>,
    ]);
    expect(moved.form.text).toBe('draft');
    expect(moved.conflict?.form.text).toBe('b');
  });

  test('only the parts that differ are compared', () => {
    const describe = (f: { a: string; b: string }) => [
      { label: 'A', text: f.a },
      { label: 'B', text: f.b },
    ];
    expect(changedParts({ a: '1', b: '2' }, { a: '1', b: '3' }, describe)).toEqual([
      { label: 'B', mine: '2', theirs: '3' },
    ]);
  });
});

test.describe('what the connection banner says', () => {
  const at = new Date(2026, 5, 1, 10, 42).getTime();
  const now = new Date(2026, 5, 1, 11, 0).getTime();
  const fresh = { what: 'the queue', asOf: at, failed: true };

  test('nothing while the screen is live', () => {
    expect(freshnessMessage(true, { ...fresh, failed: false }, now, 'en-GB')).toBeNull();
  });
  test('the age of what is shown', () => {
    expect(freshnessMessage(false, fresh, now, 'en-GB')).toBe('No connection, showing the queue as of 10:42');
    expect(freshnessMessage(true, fresh, now, 'en-GB')).toBe('Could not refresh, showing the queue as of 10:42');
  });
  test('never pretends when there is nothing to show', () => {
    expect(freshnessMessage(false, { ...fresh, asOf: null }, now)).toBe('No connection. The queue could not be loaded.');
  });
});

test.describe('medical profile, earlier versions and the access list', () => {
  test('a patient without a profile starts empty and unversioned', () => {
    expect(profileToForm(null)).toEqual({
      updatedAt: null,
      form: { allergies: '', conditions: '', medicines: '', notes: '' },
    });
  });
  test('allergies are typed one per line, without blanks or doubles', () => {
    const saved = formToProfile({ allergies: 'Penicillin\n\n Latex \nLatex', conditions: '', medicines: '', notes: ' x ' });
    expect(saved).toEqual({ allergies: ['Penicillin', 'Latex'], conditions: [], medicines: [], notes: 'x' });
  });
  test('an earlier version reads as text, without ids', () => {
    expect(
      describeSnapshot({ recordType: 'PRESCRIPTION', snapshot: { medications: [{ name: 'Amoxicillin', dosage: '500mg' }] } }),
    ).toEqual([{ label: 'Medication', text: 'Amoxicillin, 500mg' }]);
    expect(
      describeSnapshot({ recordType: 'VISIT_RECORD', snapshot: { id: 'x', visitId: 'y', data: { skinType: 'Dry', done: true } } }),
    ).toEqual([{ label: 'Data', text: 'Skin type: Dry, Done: Yes' }]);
  });
  test('the access list says what happened in words', () => {
    expect(accessLine({ action: 'VIEW', resource: 'clinical_note' })).toBe('viewed the clinical note');
    expect(accessLine({ action: 'UPDATE', resource: 'medical_profile' })).toBe('changed the medical profile');
  });
});
