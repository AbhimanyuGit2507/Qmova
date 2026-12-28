/** One cell. A name or note that starts like a formula must not run in a spreadsheet. */
export function csvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  let str = '';
  if (val instanceof Date) {
    str = val.toISOString();
  } else if (typeof val === 'object') {
    try {
      str = JSON.stringify(val);
    } catch {
      // Something that refers to itself has no text worth exporting.
      str = '';
    }
  } else {
    const plain = val as string | number | boolean | bigint;
    str = String(plain);
  }
  if (typeof val === 'string' && /^[=@\t\r]|^[+-](?![\d\s().-]*$)/.test(str))
    str = `'${str}`;

  if (
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Utility to convert tabular JSON objects into standard CSV text format.
 */
export function objectsToCsv(rows: Record<string, any>[]): string {
  if (!rows || rows.length === 0) return '';

  const headers = Object.keys(rows[0]);

  const headerLine = headers.map((h) => csvCell(h)).join(',');
  const lines = rows.map((row) =>
    headers.map((h) => csvCell(row[h])).join(','),
  );

  return [headerLine, ...lines].join('\r\n');
}
