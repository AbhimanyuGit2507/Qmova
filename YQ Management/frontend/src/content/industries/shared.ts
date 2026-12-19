import type { EstimatorField } from "./types";

/**
 * Fee wording, pending the owner's decision (D1 in
 * docs/PUBLIC_SITE_AUDIT_AND_REWORK_PLAN.md). Kept in one place so it can be
 * changed once. It states no percentage until the owner confirms one.
 */
export const FEE_ANSWER =
  "No commission on bookings. Online card payments carry a small platform fee plus the card processor's fee. Payments you take at the counter carry no fee.";

export const missedVisitFields = (o: {
  bookingsLabel: string;
  valueLabel: string;
  examples: [number, number, number];
}): EstimatorField[] => [
  { key: "bookingsPerWeek", label: o.bookingsLabel, unit: "a week", example: o.examples[0], min: 1, max: 5000 },
  { key: "noShowsOf10", label: "How many in 10 don't turn up?", unit: "of 10", example: o.examples[1], min: 0, max: 10, step: 0.5 },
  { key: "value", label: o.valueLabel, money: true, example: o.examples[2], min: 1, max: 1000000 },
  { key: "recoveryPercent", label: "Share you could win back", example: 33, min: 0, max: 100, step: 1, slider: true },
];

export const walkAwayFields = (o: {
  walkInsLabel: string;
  spendLabel: string;
  examples: [number, number, number, number];
}): EstimatorField[] => [
  { key: "walkInsPerDay", label: o.walkInsLabel, unit: "a day", example: o.examples[0], min: 1, max: 5000 },
  { key: "leaveOf10", label: "How many in 10 leave before their turn?", unit: "of 10", example: o.examples[1], min: 0, max: 10, step: 0.5 },
  { key: "spend", label: o.spendLabel, money: true, example: o.examples[2], min: 1, max: 1000000 },
  { key: "daysPerWeek", label: "Days open", unit: "a week", example: o.examples[3], min: 1, max: 7 },
];
