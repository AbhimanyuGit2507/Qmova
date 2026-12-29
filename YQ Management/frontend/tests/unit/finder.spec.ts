import { expect, test } from '@playwright/test';
import { FINDER_KINDS, FINDER_WORDS, finderWords, manyOf, plainNumber } from '@yq/shared';
import { bannerWords } from '../../src/components/seating/banner-words';
import { mealsOf, mealTotals } from '../../src/components/seating/meals';
import { heads, wordsOf, type SeatingList } from '../../src/components/seating/types';
import { finderTexts } from '../../src/lib/finder-texts';
import { readGuests } from '../../src/lib/guest-list';
import { guestMessage, whatsAppLink } from '../../src/lib/guest-message';

const list = (patch: Partial<SeatingList> = {}) =>
  ({ kind: 'wedding', tableWord: 'Table', findBy: 'name', title: 'Priya and Ravi', eventDate: '2027-03-06', replies: true, replyBy: '2027-02-01', url: 'https://x.test/seat/abc', tables: [{ id: 't', name: 'Counter 2', seats: 1, place: null }], business: 'Fix It', ...patch }) as SeatingList;
const guest = { name: 'Thabo Nkosi', ref: null, reply: null, readyAt: null, arrivedAt: null, tableId: null, invitedAt: null };

test.describe('the words of a finder', () => {
  test('every kind says everything the pages need', () => {
    for (const k of FINDER_KINDS) {
      const w = FINDER_WORDS[k];
      for (const text of [w.label, w.about, w.thing, w.titleExample, w.placeExample, w.spot, w.person, w.people, w.number]) expect(text, k).toBeTruthy();
      expect(finderTexts(k, w.findBy, w.spot).question, k).toBeTruthy();
      expect(bannerWords({ kind: k, tableWord: w.spot, findBy: w.findBy }).steps, k).toHaveLength(3);
    }
  });
  test('an unknown kind still has every word', () => {
    expect(finderWords('zoo')).toBe(FINDER_WORDS.other);
  });
  test('more than one of a place', () => {
    expect(['Table', 'Bus', 'Gate', 'Lobby', 'Bench', 'Bay'].map(manyOf)).toEqual(['Tables', 'Buses', 'Gates', 'Lobbies', 'Benches', 'Bays']);
  });
  test('a number is the same with or without marks', () => {
    expect(plainNumber(' k7m-2qx ')).toBe(plainNumber('K7M 2QX'));
  });
  test('an own word for the place changes the page', () => {
    expect(finderTexts('conference', 'name', 'Hall').title).toBe('Find your place');
    expect(finderTexts('conference', 'name', 'Room').title).toBe('Find your room');
    expect(finderTexts('pickup', 'number', 'Table').title).toBe('Is your order ready?');
    expect(finderTexts(null).find).toBe('Find my seat');
    expect(bannerWords({ kind: 'travel', tableWord: 'Bus', findBy: 'number' })).toEqual({
      heading: 'Find your bus',
      steps: ['Scan the code with your phone camera', 'Type your booking number', 'See your bus'],
    });
    expect(wordsOf({ kind: 'exam', tableWord: 'Hall', findBy: 'code' })).toMatchObject({ spots: 'halls', Number: 'Code', numbered: true, People: 'Students' });
  });
});

test.describe('meals', () => {
  const menu = ['Beef', 'Fish'];
  const eater = (meal: string | null, extra = 0, extraMeals: string[] = [], reply: 'yes' | 'no' | null = 'yes') => ({ meal, extra, extraMeals, reply });
  test('one for each person, also who did not choose', () => {
    expect(mealsOf(eater('Beef', 2, ['Fish']), menu)).toEqual(['Beef', 'Fish', '']);
    expect(mealsOf(eater('Beef', 0, [], 'no'), menu)).toEqual([]);
  });
  test('the kitchen counts every chair once', () => {
    const all = [eater('Beef', 1, ['Beef']), eater('Fish'), eater('Pork'), eater('Beef', 3, [], 'no')];
    const totals = mealTotals(all, menu);
    expect([...totals]).toEqual([['Beef', 2], ['Fish', 1], ['', 1]]);
    expect([...totals.values()].reduce((a, b) => a + b)).toBe(heads(all));
  });
});

test.describe('a message to one guest', () => {
  test('an invitation, then a reminder, then only the table', () => {
    // The comma after the weekday depends on the browser.
    expect(guestMessage(list(), guest).replace(/day,/g, 'day')).toBe(
      'Hi Thabo, you are invited to Priya and Ravi on Saturday 6 March 2027. Please tell us by Monday 1 February 2027 if you can come: https://x.test/seat/abc Type your name.',
    );
    expect(guestMessage(list(), { ...guest, invitedAt: 'x' })).toContain('we have not heard from you yet about Priya and Ravi. Please');
    expect(guestMessage(list(), { ...guest, reply: 'yes' })).toContain('here you can see your table for Priya and Ravi');
  });
  test('an order that is ready says where', () => {
    const shop = list({ kind: 'pickup', findBy: 'number', replies: false, tableWord: 'Counter' });
    expect(guestMessage(shop, { ...guest, ref: '7001', name: '7001', readyAt: 'x', tableId: 't' })).toBe('Hi, your order 7001 at Fix It is ready to collect at Counter 2. See it here: https://x.test/seat/abc');
  });
  test('only a whole number opens WhatsApp', () => {
    expect(whatsAppLink('+27825550000', 'Hi & bye')).toBe('https://wa.me/27825550000?text=Hi%20%26%20bye');
    for (const phone of [null, '', '0825550000', 'javascript:alert(1)']) expect(whatsAppLink(phone, 'x')).toBeNull();
  });
});

test.describe('lists with numbers, phones and meals', () => {
  test('columns with titles', () => {
    expect(readGuests('Student number,Full name,Room,Cell\n20261041,Priya Patel,2,0825550000')).toMatchObject([{ ref: '20261041', name: 'Priya Patel', table: '2', phone: '0825550000' }]);
    expect(readGuests('Name,Meal,Allergies\nPriya Patel,Fish,Nuts')).toMatchObject([{ name: 'Priya Patel', meal: 'Fish', diet: 'Nuts' }]);
  });
  test('without titles the first column is the number', () => {
    expect(readGuests('20261041,Priya Patel,2\n20261042,John Smith,3', true)).toMatchObject([
      { ref: '20261041', name: 'Priya Patel' },
      { ref: '20261042', name: 'John Smith' },
    ]);
    expect(readGuests('7001\n7002', true).map((g) => g.ref)).toEqual(['7001', '7002']);
  });
});
