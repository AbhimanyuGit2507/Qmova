import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPeople } from '../../src/lib/people-list';

test('a file with titles: the name comes from its own columns', () => {
  const { people, without } = readPeople(
    '\uFEFFFirst Name,Last Name,Email,Phone\r\nThandi,Mokoena,thandi@example.com,+27 82\r\n"Smith, Jr",Bob,bob@example.com,\r\nNo,Mail,,1\r\n',
  );
  assert.deepEqual(people, [
    { email: 'thandi@example.com', name: 'Thandi Mokoena' },
    { email: 'bob@example.com', name: 'Smith, Jr Bob' },
  ]);
  assert.equal(without, 1);
});

test('semicolons, tabs, and a file without titles', () => {
  assert.deepEqual(readPeople('E-mail;Name\na@b.co;Ann').people, [{ email: 'a@b.co', name: 'Ann' }]);
  assert.deepEqual(readPeople('Ann Lee\ta@b.co\t082 111').people, [{ email: 'a@b.co', name: 'Ann Lee' }]);
});

test('pasted addresses, one on each line', () => {
  assert.deepEqual(readPeople('a@b.co\nAnn Lee <ann@b.co>\n\nnonsense').people, [
    { email: 'a@b.co', name: undefined },
    { email: 'ann@b.co', name: 'Ann Lee' },
  ]);
  assert.deepEqual(readPeople(''), { people: [], without: 0 });
});
