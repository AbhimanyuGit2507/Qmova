/** Limits for how long someone may wait, as typed in a form. */
export interface WaitAlert {
  /** Kept as typed, so a field can be empty while someone changes it. */
  warnAfter: string;
  alertAfter: string;
  phones: string[];
  /** Tell the team again every so many minutes; empty: once. */
  repeatMins: string;
}

export const REPEATS = ['', '10', '15', '30', '60'];

export const NEW_WAIT_ALERT: WaitAlert = { warnAfter: '15', alertAfter: '30', phones: [], repeatMins: '' };

const minutes = (typed: string) => {
  const n = Number(typed);
  return typed.trim() && Number.isInteger(n) && n >= 1 && n <= 1440 ? n : null;
};

/** What is wrong with the limits, per field. Empty when they can be saved. */
export function waitAlertErrors({ warnAfter, alertAfter }: WaitAlert): { warnAfter?: string; alertAfter?: string } {
  const range = 'Enter minutes between 1 and 1440.';
  const warn = minutes(warnAfter);
  const alert = minutes(alertAfter);
  if (warn === null || alert === null) {
    return { ...(warn === null && { warnAfter: range }), ...(alert === null && { alertAfter: range }) };
  }
  return warn >= alert ? { alertAfter: 'This has to be later than the warning.' } : {};
}
