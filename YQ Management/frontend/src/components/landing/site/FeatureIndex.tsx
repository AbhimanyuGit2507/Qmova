type Tier = "Growth" | "Plus" | "Enterprise";

export interface FeatureGroup {
  title: string;
  items: { name: string; plan?: Tier }[];
}

/** Everything the product does, grouped, with the lowest plan for gated items. */
export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    title: "Arriving",
    items: [
      { name: "Join the line by scanning a code at the door" },
      { name: "Walk-ins and bookings in one line" },
      { name: "Kiosk mode on any tablet, with an on-screen keypad" },
      { name: "Check-in on arrival, with an optional location check" },
      { name: "Find a booking by phone number or email" },
      { name: "Lock-screen alerts before your turn" },
      { name: "Staff add anyone without a phone in a few taps" },
    ],
  },
  {
    title: "Booking",
    items: [
      { name: "A booking page for your services" },
      { name: "Customers choose their staff member" },
      { name: "Recurring appointments" },
      { name: "Waitlist that offers a freed slot to the next person" },
      { name: "Block out time for breaks and leave" },
      { name: "Two-way Google Calendar sync" },
      { name: "Questions to answer when booking" },
      { name: "Reschedule or cancel without a phone call" },
      { name: "Walk-ins stop when the wait runs past closing" },
    ],
  },
  {
    title: "Journeys",
    items: [
      { name: "Ten kinds of step, from service to collection" },
      { name: "Different paths depending on the outcome of a step" },
      { name: "Steps that open days later and notify the customer" },
      { name: "Waiting timers that move on by themselves" },
      { name: "Forms inside a step" },
      { name: "Order menus with a catalogue" },
      { name: "Collection allowances that follow party size" },
      { name: "Ready-made setups for 14 industries" },
    ],
  },
  {
    title: "Messages",
    items: [
      { name: "Cheapest channel first: live page, phone alert, email, then WhatsApp" },
      { name: "A daily safety limit on WhatsApp messages" },
      { name: "Reminders before each booking" },
      { name: "Quiet hours for each branch" },
      { name: "Shared WhatsApp inbox", plan: "Growth" },
      { name: "WhatsApp assistant that books and answers", plan: "Growth" },
      { name: "Emails from your own mailbox" },
      { name: "Emails from your whole domain", plan: "Enterprise" },
    ],
  },
  {
    title: "Payments",
    items: [
      { name: "Deposits, late-cancel and no-show fees per service" },
      { name: "Pay online through your own Stripe or Paystack account" },
      { name: "Pay at the counter: cash, card machine or EFT with a slip" },
      { name: "Payment links sent on WhatsApp" },
      { name: "Tax invoices with your tax number" },
      { name: "Refunds from the same screen, in full or in part" },
    ],
  },
  {
    title: "Screens",
    items: [
      { name: "Lobby board on any TV with a browser" },
      { name: "Privacy modes: full name, part of the name or ticket only" },
      { name: "Check-in on a tablet, with a paper ticket if you have a printer" },
      { name: "Spoken callouts in natural voices", plan: "Growth" },
      { name: "Callouts in two languages", plan: "Growth" },
    ],
  },
  {
    title: "Team and access",
    items: [
      { name: "A desk screen for each role" },
      { name: "Ready-made screens for doctors, stylists, mechanics and more" },
      { name: "Access limited to chosen branches" },
      { name: "Page-by-page permissions" },
      { name: "Staff screens keep working when the internet drops" },
      { name: "Single sign-on with OIDC or SAML" },
      { name: "Your logo and colours", plan: "Growth" },
      { name: "No Qmova branding", plan: "Plus" },
      { name: "Your own web address", plan: "Enterprise" },
    ],
  },
  {
    title: "Insights and connections",
    items: [
      { name: "Wait, service and no-show reports" },
      { name: "Busiest hours by day of the week" },
      { name: "Spreadsheet exports" },
      { name: "A short report by email every Monday" },
      { name: "An assistant that drafts changes for you to confirm" },
      { name: "The same review request after every visit", plan: "Growth" },
      { name: "Reports across branches", plan: "Plus" },
      { name: "Updates sent to your other software", plan: "Plus" },
      { name: "API to read, add and cancel visits", plan: "Enterprise" },
    ],
  },
];

export default function FeatureIndex() {
  return (
    <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-12">
      {FEATURE_GROUPS.map((g) => (
        <section key={g.title} aria-labelledby={`fi-${g.title}`}>
          <h3 id={`fi-${g.title}`} className="text-[16px] font-bold text-[var(--ink)] pb-3 border-b-2 border-[var(--ink)]">
            {g.title}
          </h3>
          <ul>
            {g.items.map((it) => (
              <li
                key={it.name}
                className="flex items-start justify-between gap-3 py-2.5 border-b border-[var(--moon-200)] text-[14.5px] leading-[1.45] text-[var(--ink-soft)]"
              >
                <span>{it.name}</span>
                {it.plan && (
                  <span className="shrink-0 mt-0.5 rounded-full bg-[var(--signal-100)] px-2 py-0.5 text-[11.5px] font-semibold text-[#734700]">
                    {it.plan}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
