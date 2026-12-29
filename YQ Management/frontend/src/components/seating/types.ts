import { finderWords, manyOf, type FindBy, type FinderKind } from '@yq/shared';

export interface SeatingRow {
  id: string;
  kind: FinderKind;
  tableWord: string;
  title: string;
  subtitle: string | null;
  eventDate: string | null;
  open: boolean;
  guests: number;
  tables: number;
  location: { name: string } | null;
}

export interface SeatTable {
  id: string;
  name: string;
  seats: number;
  place: string | null;
}

export interface Guest {
  id: string;
  name: string;
  party: string | null;
  tableId: string | null;
  seat: string | null;
  extra: number;
  note: string | null;
  arrivedAt: string | null;
  ref: string | null;
  phone: string | null;
  readyAt: string | null;
  invitedAt: string | null;
  reply: 'yes' | 'no' | null;
  /** How many were invited to come along, when fewer do. */
  mayBring: number | null;
  meal: string | null;
  extraMeals: string[];
  diet: string | null;
}

export interface SeatingList {
  id: string;
  code: string;
  url: string;
  /** The private link for the hosts, when there is one. */
  hostUrl: string | null;
  kind: FinderKind;
  findBy: FindBy;
  ownColor: string | null;
  coverUrl: string | null;
  showBusiness: boolean;
  replies: boolean;
  replyBy: string | null;
  meals: string[];
  tablesLater: boolean;
  business: string;
  color: string;
  logoUrl: string | null;
  title: string;
  subtitle: string | null;
  eventDate: string | null;
  welcome: string | null;
  tableWord: string;
  showTablemates: boolean;
  checkIn: boolean;
  open: boolean;
  mapUrl: string | null;
  locationId: string | null;
  serviceId: string | null;
  updatedAt: string;
  tables: SeatTable[];
  guests: Guest[];
}

/** People who take a chair: whoever said no does not. */
export const heads = (guests: Pick<Guest, 'extra' | 'reply'>[]) => guests.reduce((n, g) => (g.reply === 'no' ? n : n + 1 + g.extra), 0);

/** The words of this list, ready for the middle of a sentence. */
export function wordsOf(list: Pick<SeatingList, 'kind' | 'tableWord' | 'findBy'>) {
  const words = finderWords(list.kind);
  const spot = list.tableWord || words.spot;
  return {
    ...words,
    Spot: spot,
    Spots: manyOf(spot),
    spot: spot.toLowerCase(),
    spots: manyOf(spot).toLowerCase(),
    People: words.people[0].toUpperCase() + words.people.slice(1),
    /** People type something else than their name. */
    numbered: list.findBy !== 'name',
    Number: list.findBy === 'code' ? 'Code' : words.number,
    count: (n: number) => `${n.toLocaleString()} ${n === 1 ? words.person : words.people}`,
    spotCountText: (n: number) => `${n.toLocaleString()} ${n === 1 ? spot.toLowerCase() : manyOf(spot).toLowerCase()}`,
  };
}
export type ListWords = ReturnType<typeof wordsOf>;

export const people = (n: number) => (n === 1 ? '1 person' : `${n.toLocaleString()} people`);

/** "Saturday 6 March 2027", from a day without a time. */
export const eventDay = (day: string | null) =>
  day ? new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null;

/** Everyone by table, for the seating plan on paper and the Tables tab. */
export function guestsByTable(list: Pick<SeatingList, 'guests'>): Map<string | null, Guest[]> {
  const by = new Map<string | null, Guest[]>();
  for (const g of list.guests) by.set(g.tableId, [...(by.get(g.tableId) ?? []), g]);
  return by;
}
