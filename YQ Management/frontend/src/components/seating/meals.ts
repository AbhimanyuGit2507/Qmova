import type { Guest } from './types';

type Eater = Pick<Guest, 'meal' | 'extraMeals' | 'extra' | 'reply'>;

/** The meal of a guest and of everyone who comes along; '' where none was chosen. */
export function mealsOf(guest: Eater, menu: string[]): string[] {
  if (guest.reply === 'no') return [];
  return Array.from({ length: guest.extra + 1 }, (_, i) => (i ? guest.extraMeals[i - 1] : guest.meal) ?? '').map((m) => (menu.includes(m) ? m : ''));
}

/** How many of each meal; under '' those who did not choose. */
export function mealTotals(guests: Eater[], menu: string[]): Map<string, number> {
  const out = new Map([...menu, ''].map((m) => [m, 0]));
  for (const g of guests) for (const m of mealsOf(g, menu)) out.set(m, out.get(m)! + 1);
  return out;
}
