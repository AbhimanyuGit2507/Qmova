/**
 * One finder, told in the words of whoever uses it. A wedding has guests and
 * tables, an exam has students and rooms, a repair shop has orders and a
 * counter; underneath it is the same list with places.
 */
export const FINDER_KINDS = ['wedding', 'conference', 'exam', 'travel', 'pickup', 'other'] as const;
export type FinderKind = (typeof FINDER_KINDS)[number];

/** What people type: their name, a number they were given, or a code only they know. */
export const FIND_BY = ['name', 'number', 'code'] as const;
export type FindBy = (typeof FIND_BY)[number];

export interface FinderWords {
  /** On the card where an owner chooses. */
  label: string;
  about: string;
  /** What the list itself is called: "Delete this event". */
  thing: string;
  titleExample: string;
  placeExample: string;
  /** The place someone is looking for: Table, Room, Bus, Counter. */
  spot: string;
  spotCount: number;
  /** null when a place has no number of seats. */
  seats: number | null;
  /** Who is on the list. */
  person: string;
  people: string;
  /** What belongs together, or null when everyone comes alone. */
  group: string | null;
  findBy: FindBy;
  /** What the number is called here. */
  number: string;
  /** People can say "I am here". */
  checkIn: boolean;
  /** People can say whether they come, and choose a meal. */
  replies: boolean;
  /** Something is being prepared, and is ready at some moment. */
  ready: boolean;
}

export const FINDER_WORDS: Record<FinderKind, FinderWords> = {
  wedding: {
    label: 'Wedding or party',
    about: 'Guests type their name and see their table and family.',
    thing: 'event',
    titleExample: "Priya and Ravi's wedding",
    placeExample: 'Left of the stage',
    spot: 'Table',
    spotCount: 10,
    seats: 10,
    person: 'guest',
    people: 'guests',
    group: 'Family',
    findBy: 'name',
    number: 'Invitation number',
    checkIn: true,
    replies: true,
    ready: false,
  },
  conference: {
    label: 'Conference or dinner',
    about: 'Guests type their name and see their table or room.',
    thing: 'event',
    titleExample: 'Annual dinner',
    placeExample: 'First floor, next to the lifts',
    spot: 'Table',
    spotCount: 10,
    seats: 10,
    person: 'guest',
    people: 'guests',
    group: 'Company',
    findBy: 'name',
    number: 'Booking number',
    checkIn: true,
    replies: true,
    ready: false,
  },
  exam: {
    label: 'Exam or class',
    about: 'Students type their student number and see their room and seat.',
    thing: 'exam',
    titleExample: 'Mathematics, paper 1',
    placeExample: 'Block B, second floor',
    spot: 'Room',
    spotCount: 4,
    seats: 30,
    person: 'student',
    people: 'students',
    group: null,
    findBy: 'number',
    number: 'Student number',
    checkIn: false,
    replies: false,
    ready: false,
  },
  travel: {
    label: 'Bus, tour or transport',
    about: 'Travellers type their name or booking number and see their bus and seat.',
    thing: 'trip',
    titleExample: 'Staff day, buses from Sandton',
    placeExample: 'Leaves from gate 2 at 07:15',
    spot: 'Bus',
    spotCount: 2,
    seats: 50,
    person: 'traveller',
    people: 'travellers',
    group: 'Group',
    findBy: 'name',
    number: 'Booking number',
    checkIn: true,
    replies: false,
    ready: false,
  },
  pickup: {
    label: 'Ready to collect',
    about: 'Customers type their order number and see if it is ready, and where.',
    thing: 'list',
    titleExample: 'Repairs',
    placeExample: 'Next to the entrance',
    spot: 'Counter',
    spotCount: 1,
    seats: null,
    person: 'order',
    people: 'orders',
    group: null,
    findBy: 'number',
    number: 'Order number',
    checkIn: false,
    replies: false,
    ready: true,
  },
  other: {
    label: 'Something else',
    about: 'Any list where each person has their own place.',
    thing: 'list',
    titleExample: 'Open day',
    placeExample: 'Second door on the left',
    spot: 'Place',
    spotCount: 5,
    seats: 20,
    person: 'person',
    people: 'people',
    group: 'Group',
    findBy: 'name',
    number: 'Number',
    checkIn: true,
    replies: true,
    ready: false,
  },
};

export const finderWords = (kind: string | null | undefined): FinderWords => FINDER_WORDS[(kind ?? '') as FinderKind] ?? FINDER_WORDS.other;

/** "Table" to "Tables", "Bus" to "Buses". */
export const manyOf = (word: string): string => (/(s|x|z|ch|sh)$/i.test(word) ? `${word}es` : /[^aeiou]y$/i.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`);

/** The letters and digits of a number, so "ab-12 3" and "AB123" are the same. */
export const plainNumber = (text: string | null | undefined): string =>
  String(text ?? '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
