import type { Guest, SeatingList } from '@/components/seating/types';
import { eventDay, wordsOf } from '@/components/seating/types';

type Facts = Pick<SeatingList, 'kind' | 'tableWord' | 'findBy' | 'title' | 'eventDate' | 'replies' | 'replyBy' | 'url' | 'tables' | 'business'>;

/** What the team sends one person on WhatsApp. They can still change it there. */
export function guestMessage(list: Facts, guest: Pick<Guest, 'name' | 'ref' | 'reply' | 'readyAt' | 'arrivedAt' | 'tableId' | 'invitedAt'>): string {
  const words = wordsOf(list);
  const hello = guest.name && guest.name !== guest.ref ? `Hi ${guest.name.split(' ')[0]}, ` : 'Hi, ';
  const day = eventDay(list.eventDate);
  const spot = list.tables.find((t) => t.id === guest.tableId);
  if (words.ready) {
    const what = `your order${guest.ref ? ` ${guest.ref}` : ''} at ${list.business}`;
    return guest.readyAt ? `${hello}${what} is ready to collect${spot ? ` at ${spot.name}` : ''}. See it here: ${list.url}` : `${hello}you can see here when ${what} is ready: ${list.url}`;
  }
  const type = words.numbered ? ` Type ${guest.ref ? `your ${words.Number.toLowerCase()} ${guest.ref}` : `your ${words.Number.toLowerCase()}`}.` : ' Type your name.';
  if (list.replies && !guest.reply) {
    const by = eventDay(list.replyBy);
    const ask = `Please tell us${by ? ` by ${by}` : ''} if you can come: ${list.url}${type}`;
    return guest.invitedAt ? `${hello}we have not heard from you yet about ${list.title}. ${ask}` : `${hello}you are invited to ${list.title}${day ? ` on ${day}` : ''}. ${ask}`;
  }
  return `${hello}here you can see your ${words.spot} for ${list.title}${day ? ` on ${day}` : ''}: ${list.url}${type}`;
}

/** null when there is no number WhatsApp can use. */
export function whatsAppLink(phone: string | null, text: string): string | null {
  return phone && /^\+\d{8,15}$/.test(phone) ? `https://wa.me/${phone.slice(1)}?text=${encodeURIComponent(text)}` : null;
}
