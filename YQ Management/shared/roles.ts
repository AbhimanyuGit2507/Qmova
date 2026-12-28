/**
 * What a new team member can open and do until an owner or admin changes it.
 * Used by every way of adding someone (team page, onboarding, join links), so
 * they all start with a role that can do its job. Taking payments, redeeming
 * and undoing stages are left out on purpose: an owner has to tick those.
 */
export const ROLE_DEFAULT_ACCESS: Record<string, string[]> = {
  STAFF: ["my-desk", "flow:advance", "flow:skip"],
  MANAGER: [
    "service-desk",
    "queues",
    "check-in",
    "appointments",
    "people",
    "flow:advance",
    "flow:skip",
  ],
};

/** Pages a team member can be given, named as they appear in the menu. */
export const TEAM_PAGES = [
  { id: "service-desk", label: "Service Desk" },
  { id: "my-desk", label: "My Desk" },
  { id: "check-in", label: "Scan & check in" },
  { id: "appointments", label: "Schedule" },
  { id: "people", label: "Customers" },
  { id: "marketing", label: "Email news" },
  { id: "queues", label: "Waiting lines" },
  { id: "inbox", label: "Inbox" },
  { id: "journeys", label: "Services & visit steps" },
  { id: "analytics", label: "Analytics" },
] as const;

/** Actions on a visit that a team member can be given. */
export const TEAM_ACTIONS = [
  {
    id: "payments:record",
    label: "Take payments",
    description: "Record cash, card machine and bank payments",
  },
  {
    id: "flow:advance",
    label: "Move visits forward",
    description: "Finish a stage and send the visit to the next one",
  },
  {
    id: "flow:skip",
    label: "Skip optional stages",
    description: "Pass over a stage the customer does not need",
  },
  {
    id: "flow:revert",
    label: "Undo a skipped stage",
    description: "Bring back a stage that was skipped by mistake",
  },
  {
    id: "flow:redeem",
    label: "Hand over items",
    description: "Mark a collection as given to the customer",
  },
] as const;

/** Someone who joined without a job title. */
export const DEFAULT_JOB_TITLE = "Team member";

export const TEAM_ROLE_LABELS: Record<string, string> = {
  STAFF: "Staff",
  MANAGER: "Front desk",
  ADMIN: "Admin",
  OWNER: "Owner",
};

/** Owners and admins always may; everyone else needs "Take payments" ticked. */
export function canTakePayments(
  user:
    { role?: string | null; allowedPages?: string[] | null } | null | undefined,
): boolean {
  if (!user) return false;
  if (["OWNER", "ADMIN", "SUPER_ADMIN"].includes(user.role ?? "")) return true;
  return Boolean(user.allowedPages?.includes("payments:record"));
}
