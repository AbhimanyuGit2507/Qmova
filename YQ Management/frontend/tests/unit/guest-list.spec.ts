import { expect, test } from '@playwright/test';
import { groupBySurname, readGuests } from '../../src/lib/guest-list';

test.describe('reading a guest list', () => {
  test('a sheet with titles, copied from Excel', () => {
    const text = 'Guest name\tFamily\tTable\tSeat\tPlus ones\tNotes\nPriya Patel\tPatel\t1\tA2\t\tVegetarian\nRavi Patel\tPatel\t1\t\t2\t';
    expect(readGuests(text)).toEqual([
      { name: 'Priya Patel', party: 'Patel', table: '1', seat: 'A2', extra: undefined, note: 'Vegetarian' },
      { name: 'Ravi Patel', party: 'Patel', table: '1', seat: undefined, extra: 2, note: undefined },
    ]);
  });
  test('first name and surname in two columns, saved as CSV', () => {
    const text = '\uFEFFFirst Name,Surname,Table No,People\r\n"Thandi","Nkosi, Jr",Table 4,3\r\nPieter,Botha,,1\r\n,,,\r\n';
    expect(readGuests(text)).toMatchObject([
      { name: 'Thandi Nkosi, Jr', table: 'Table 4', extra: 2 },
      { name: 'Pieter Botha', table: undefined, extra: undefined },
    ]);
  });
  test('no titles: the table is the column with numbers', () => {
    expect(readGuests('Priya Patel, Patel family, 3\nJohn Smith, , 12')).toMatchObject([
      { name: 'Priya Patel', party: 'Patel family', table: '3' },
      { name: 'John Smith', table: '12' },
    ]);
    expect(readGuests('Priya Patel;5\nJohn Smith;Table 6')).toMatchObject([{ table: '5' }, { table: 'Table 6' }]);
  });
  test('a column called Guests holds the names', () => {
    expect(readGuests('Guests,Table\nPriya Patel,1').map((g) => g.name)).toEqual(['Priya Patel']);
  });
  test('one name per line', () => {
    expect(readGuests('Priya Patel\n\n  John Smith +2 \nMary (+1)\n')).toEqual([
      expect.objectContaining({ name: 'Priya Patel' }),
      expect.objectContaining({ name: 'John Smith', extra: 2 }),
      expect.objectContaining({ name: 'Mary', extra: 1 }),
    ]);
  });
  test('names under their table, as typed in a message', () => {
    expect(readGuests('Table 1\n- Priya Patel\n- Ravi Patel +1\n\nTable 2: John Smith, Mary Jones\n3. Sipho Zulu')).toMatchObject([
      { name: 'Priya Patel', table: '1' },
      { name: 'Ravi Patel', table: '1', extra: 1 },
      { name: 'John Smith', table: '2' },
      { name: 'Mary Jones', table: '2' },
      { name: 'Sipho Zulu', table: '2' },
    ]);
  });
  test('nothing useful gives nothing', () => {
    for (const text of ['', ' \n ', 'Name,Table\n', ',,,\n']) expect(readGuests(text)).toEqual([]);
  });
  test('people with one surname become a family, unless they have one', () => {
    const list = [{ name: 'Priya Patel' }, { name: 'Ravi patel' }, { name: 'John Smith' }, { name: 'Anu Patel', party: 'Bride' }, { name: 'Zoe' }];
    expect(groupBySurname(list).map((g) => g.party)).toEqual(['Patel family', 'patel family', undefined, 'Bride', undefined]);
  });
});
