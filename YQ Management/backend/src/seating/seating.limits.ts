export const MAX_PLANS = 50;
export const MAX_TABLES = 300;
export const MAX_GUESTS = 3000;
/** Names a guest may choose from; with more, they type more of their name. */
export const MAX_CHOICES = 8;
/** The finder stays up for guests who look the next morning, then closes. */
export const OPEN_DAYS_AFTER = 3;
/** An event on or before this day is over. */
export const seatingOpenSince = () =>
  new Date(Date.now() - OPEN_DAYS_AFTER * 86_400_000);
