/** "450 m" below a kilometre, then "1.2 km"; no decimals from 10 km. */
export function formatDistance(meters: number): string {
  if (meters < 999.5) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
