import { objectsToCsv } from './csv.helper';

describe('objectsToCsv', () => {
  it('writes a header and quotes what needs quotes', () => {
    expect(objectsToCsv([{ name: 'A, "B"', visits: 2, note: null }])).toBe(
      'name,visits,note\r\n"A, ""B""",2,',
    );
  });

  it('never lets a name run as a formula', () => {
    const cell = (v: unknown) => objectsToCsv([{ v }]).split('\r\n')[1];
    expect(cell('=HYPERLINK("http://x")')).toMatch(/^"'=/);
    expect(cell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(cell('-cmd|x')).toBe("'-cmd|x");
    // Numbers and phone numbers stay as they are.
    expect(cell(-5)).toBe('-5');
    expect(cell('+27 82 555 0101')).toBe('+27 82 555 0101');
  });
});
