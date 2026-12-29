export interface SeatingRow {
  id: string;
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
}

export interface SeatingList {
  id: string;
  code: string;
  url: string;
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

export const heads = (guests: Pick<Guest, 'extra'>[]) => guests.reduce((n, g) => n + 1 + g.extra, 0);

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
