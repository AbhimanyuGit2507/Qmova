import { useCallback, useEffect, useId, useReducer, useRef } from 'react';
import {
  canEdit,
  canSave,
  dropDraft,
  hasDrafts,
  initialRecord,
  isDirty,
  keepDraft,
  readDraft,
  recordReducer,
  type LoadedRecord,
  type RecordAction,
  type RecordState,
} from '@/lib/clinical-record';
import { getGuards, setGuard } from '@/lib/unsaved-guards';

interface SafeRecordOptions<F> {
  /** Changes when another record is opened. Null while nothing is selected. */
  recordKey: string | null;
  empty: F;
  /** Must reject when the record cannot be read. */
  load: () => Promise<LoadedRecord<F>>;
  /** Reads the newer record the server sends along when it refuses a save (409). */
  fromServer: (raw: unknown) => LoadedRecord<F>;
  save: (form: F, base: { expectedUpdatedAt: string | null }) => Promise<{ updatedAt?: string | null } | null>;
  /** "clinical notes", for the prompt before leaving. */
  what: string;
}

const statusOf = (err: unknown) => (err as { status?: number } | null)?.status ?? null;

/** The version that is saved now, from the server's refusal, or undefined when it did not send one. */
const newerRecord = (err: unknown) => (err as { details?: { current?: unknown } }).details?.current ?? undefined;

export type SaveOutcome = 'saved' | 'conflict' | 'failed' | 'skipped';

export function useSafeRecord<F>({ recordKey, empty, load, fromServer, save, what }: SafeRecordOptions<F>) {
  const id = useId();
  const [state, dispatch] = useReducer(
    recordReducer as (s: RecordState<F>, a: RecordAction<F>) => RecordState<F>,
    empty,
    initialRecord<F>,
  );
  const latest = useRef({ state, load, fromServer, save, empty });
  useEffect(() => {
    latest.current = { state, load, fromServer, save, empty };
  });

  const read = useCallback(async (key: string) => {
    try {
      const record = await latest.current.load();
      dispatch({ type: 'loaded', key, record, draft: readDraft<F>(key) });
    } catch (err) {
      dispatch({ type: 'loadFailed', key, status: statusOf(err) });
    }
  }, []);

  useEffect(() => {
    dispatch({ type: 'open', key: recordKey, empty: latest.current.empty });
    if (recordKey) void read(recordKey);
  }, [recordKey, read]);

  const dirty = isDirty(state);

  // Unsaved text outlives this component (a closed drawer, another tab of the
  // sheet) but never the page, and is never written to the device.
  useEffect(() => {
    if (!state.key || state.status !== 'ready') return;
    if (dirty) keepDraft(state.key, { form: state.form, baseUpdatedAt: state.updatedAt });
    else dropDraft(state.key);
  }, [state.key, state.status, state.form, state.updatedAt, dirty]);

  const saveNow = useCallback(async (): Promise<SaveOutcome> => {
    const { state: s } = latest.current;
    if (!s.key || !canSave(s)) return 'skipped';
    const key = s.key;
    const sent = s.form;
    dispatch({ type: 'saving', key });
    try {
      const res = await latest.current.save(sent, { expectedUpdatedAt: s.updatedAt });
      dispatch({ type: 'saved', key, sent, updatedAt: res?.updatedAt ?? s.updatedAt });
      return 'saved';
    } catch (err) {
      if (statusOf(err) === 409) {
        try {
          const theirs = newerRecord(err);
          dispatch({
            type: 'conflict',
            key,
            theirs: theirs === undefined ? await latest.current.load() : latest.current.fromServer(theirs),
          });
          return 'conflict';
        } catch {
          /* their version could not be read: keep ours unsaved and say so */
        }
      }
      dispatch({ type: 'saveFailed', key });
      return 'failed';
    }
  }, []);

  useEffect(() => {
    if (!dirty) return setGuard(id, null);
    setGuard(id, {
      what,
      save: async () => (await saveNow()) === 'saved',
      discard: () => {
        if (latest.current.state.key) dropDraft(latest.current.state.key);
        dispatch({ type: 'discard' });
      },
    });
    return () => setGuard(id, null);
  }, [id, dirty, what, saveNow]);

  return {
    ...state,
    dirty,
    canEdit: canEdit(state),
    canSave: canSave(state),
    edit: useCallback((patch: Partial<F> | ((form: F) => F)) => {
      const { form } = latest.current.state;
      const next = typeof patch === 'function' ? patch(form) : { ...form, ...patch };
      latest.current.state = { ...latest.current.state, form: next };
      dispatch({ type: 'edit', form: next });
    }, []),
    retry: () => {
      if (!recordKey) return;
      dispatch({ type: 'open', key: recordKey, empty });
      void read(recordKey);
    },
    save: saveNow,
    keepMine: () => dispatch({ type: 'keepMine' }),
    takeTheirs: () => dispatch({ type: 'takeTheirs' }),
    bringBack: () => dispatch({ type: 'bringBack' }),
  };
}

export type SafeRecord<F> = ReturnType<typeof useSafeRecord<F>>;

/** Asks before the page is closed or reloaded while any text is unsaved. Mounted once, app-wide. */
export function useWarnBeforeClose() {
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (getGuards().length === 0 && !hasDrafts()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
}
