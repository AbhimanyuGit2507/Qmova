export const MAX_PLANS = 50;
export const MAX_TABLES = 300;
export const MAX_GUESTS = 3000;
/** Names a guest may choose from; with more, they type more of their name. */
export const MAX_CHOICES = 8;
/** How many people one answer can be for. */
export const MAX_ANSWERS = 60;
export const MAX_MEALS = 12;
/** Phone numbers and allergies are erased this long after the event. */
export const ERASE_DAYS_AFTER = 30;
/** The finder stays up for guests who look the next morning, then closes. */
export const OPEN_DAYS_AFTER = 3;
/** An event on or before this day is over. */
export const seatingOpenSince = () =>
  new Date(Date.now() - OPEN_DAYS_AFTER * 86_400_000);
export const isOpenByDate = (day: Date | null) =>
  !day || day > seatingOpenSince();
