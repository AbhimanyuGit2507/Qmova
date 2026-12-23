/**
 * Rules for editing a saved record (clinical note, prescription, visit record)
 * without losing or overwriting anyone's text:
 *  - nothing can be typed or saved until the saved record was read;
 *  - each save says which version it was based on, and a newer one wins nothing
 *    by itself: a person chooses;
 *  - text that was not saved stays in memory while the page is open. It is
 *    never written to the device.
 */

export interface LoadedRecord<F> {
  form: F;
  /** ISO time of the version that was read, or null when nothing was saved yet. */
  updatedAt: string | null;
}

export interface RecordState<F> {
  key: string | null;
  status: 'idle' | 'loading' | 'error' | 'ready';
  /** HTTP status of the failed load. */
  errorStatus: number | null;
  form: F;
  saved: F;
  updatedAt: string | null;
  saving: boolean;
  /** Someone else's version, waiting for a choice. */
  conflict: LoadedRecord<F> | null;
  /** What this person had typed before they took the other version. */
  setAside: F | null;
  restored: boolean;
}

export type RecordAction<F> =
  | { type: 'open'; key: string | null; empty: F }
  | { type: 'loaded'; key: string; record: LoadedRecord<F>; draft?: Draft<F> | null }
  | { type: 'loadFailed'; key: string; status: number | null }
  | { type: 'edit'; form: F }
  | { type: 'saving'; key: string }
  | { type: 'saved'; key: string; sent: F; updatedAt: string | null }
  | { type: 'saveFailed'; key: string }
  | { type: 'conflict'; key: string; theirs: LoadedRecord<F> }
  | { type: 'keepMine' }
  | { type: 'takeTheirs' }
  | { type: 'bringBack' }
  | { type: 'discard' };

export interface Draft<F> {
  form: F;
  baseUpdatedAt: string | null;
}

export const sameForm = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const initialRecord = <F,>(empty: F): RecordState<F> => ({
  key: null,
  status: 'idle',
  errorStatus: null,
  form: empty,
  saved: empty,
  updatedAt: null,
  saving: false,
  conflict: null,
  setAside: null,
  restored: false,
});

export const isDirty = <F,>(s: RecordState<F>) => s.status === 'ready' && !sameForm(s.form, s.saved);
export const canEdit = <F,>(s: RecordState<F>) => s.status === 'ready' && !s.conflict;
export const canSave = <F,>(s: RecordState<F>) => canEdit(s) && !s.saving && isDirty(s);

export function recordReducer<F>(s: RecordState<F>, a: RecordAction<F>): RecordState<F> {
  if ('key' in a && a.type !== 'open' && a.key !== s.key) return s; // an answer for a visit no longer open
  switch (a.type) {
    case 'open':
      return { ...initialRecord(a.empty), key: a.key, status: a.key ? 'loading' : 'idle' };
    case 'loaded': {
      const base = { ...s, status: 'ready' as const, errorStatus: null, saved: a.record.form, updatedAt: a.record.updatedAt };
      if (!a.draft || sameForm(a.draft.form, a.record.form)) return { ...base, form: a.record.form };
      const moved = a.draft.baseUpdatedAt !== a.record.updatedAt;
      return { ...base, form: a.draft.form, restored: true, conflict: moved ? a.record : null };
    }
    case 'loadFailed':
      return s.status === 'ready' ? s : { ...s, status: 'error', errorStatus: a.status };
    case 'edit':
      return canEdit(s) ? { ...s, form: a.form } : s;
    case 'saving':
      return { ...s, saving: true };
    case 'saved':
      // Anything typed while the save was on its way stays, and stays unsaved.
      return { ...s, saving: false, saved: a.sent, updatedAt: a.updatedAt, conflict: null, setAside: null, restored: false };
    case 'saveFailed':
      return { ...s, saving: false };
    case 'conflict':
      return { ...s, saving: false, conflict: a.theirs };
    case 'keepMine':
      // The next save is based on their version, so it replaces it on purpose.
      return s.conflict ? { ...s, saved: s.conflict.form, updatedAt: s.conflict.updatedAt, conflict: null } : s;
    case 'takeTheirs':
      return s.conflict
        ? {
            ...s,
            form: s.conflict.form,
            saved: s.conflict.form,
            updatedAt: s.conflict.updatedAt,
            conflict: null,
            setAside: s.form,
            restored: false,
          }
        : s;
    case 'bringBack':
      return s.setAside ? { ...s, form: s.setAside, setAside: null } : s;
    case 'discard':
      return { ...s, form: s.saved, restored: false, conflict: null };
  }
}

/** Two versions side by side: only the parts that differ, with their labels. */
export function changedParts<F extends object>(
  mine: F,
  theirs: F,
  describe: (form: F) => { label: string; text: string }[],
): { label: string; mine: string; theirs: string }[] {
  const a = describe(mine);
  const b = describe(theirs);
  const labels = [...new Set([...a, ...b].map((p) => p.label))];
  const text = (parts: typeof a, label: string) => parts.find((p) => p.label === label)?.text ?? '';
  return labels
    .map((label) => ({ label, mine: text(a, label), theirs: text(b, label) }))
    .filter((p) => p.mine !== p.theirs);
}

// ── Unsaved text kept while the page is open ─────────────────────────────────

const drafts = new Map<string, Draft<unknown>>();
export const readDraft = <F,>(key: string) => (drafts.get(key) as Draft<F> | undefined) ?? null;
export const keepDraft = <F,>(key: string, draft: Draft<F>) => void drafts.set(key, draft);
export const dropDraft = (key: string) => void drafts.delete(key);
export const clearDrafts = () => drafts.clear();
export const hasDrafts = () => drafts.size > 0;
