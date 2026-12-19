import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { FEE_ANSWER, missedVisitFields, walkAwayFields } from "./shared";

const restaurants: IndustryPack = {
  slug: "restaurants",
  navName: "Restaurants & Cafes",
  card: "/media/industries/restaurants/card.webp",
  noun: { customer: "guest", customers: "guests", visit: "sitting", staff: "hosts" },
  seo: {
    title: "Restaurant waitlist, table booking and deposits | Qmova",
    description:
      "A walk-in waitlist guests join from a code at the door, table bookings on your own page, and deposits for the tables that matter.",
    keywords: [
      "restaurant waitlist app",
      "restaurant table booking system",
      "restaurant deposit booking",
      "qr code waitlist",
      "cafe queue system",
    ],
  },
  hero: {
    lines: ["Friday's big tables", "show up.", "The walk-ins stay."],
    lede: "Take a deposit on the bookings that hurt most when they vanish. Let walk-ins join the list from a code at the door and stroll back when their table is ready.",
    note: "No app for guests. No pagers to charge.",
    motif: { label: "Table ready", value: "Naidoo, party of 6", detail: "19:40" },
    poster: "/media/industries/restaurants/poster.webp",
    objectPosition: "50% 50%",
    alt: "A dining room with pendant lamps at dusk",
  },
  day: [
    {
      time: "17:30",
      before: "The phone rings for bookings while you brief the floor.",
      after: "Guests book on your page or by WhatsApp. The list is already built.",
    },
    {
      time: "19:15",
      before: "A crowd at the host stand. Some drift off.",
      after: "They joined the list by scanning, saw the estimate, and are having a drink next door.",
    },
    {
      time: "20:00",
      before: "The big table is a no-show.",
      after: "Their deposit held the table, and the cancellation came early enough to reseat it.",
    },
  ],
  journey: [
    { name: "Arrive", kind: "arrive", who: "Host stand" },
    { name: "Seated", kind: "service", who: "Host" },
    { name: "Order", kind: "order", who: "Server" },
    { name: "Kitchen", kind: "wait", who: "Kitchen" },
    { name: "Served", kind: "collect", who: "Server" },
    { name: "Bill", kind: "pay", who: "Server" },
  ],
  jobs: [
    {
      title: "Deposits for the tables that matter.",
      body: "Deposits are set per booking type. Put one on a large-party booking, where a no-show really hurts, and leave a table for two free to book.",
      picture: "payment",
      points: [
        "A free-cancellation window you choose",
        "Late-cancel and no-show fees, or none",
        "Paid to your own Stripe or Paystack account",
      ],
    },
    {
      title: "A list guests can see.",
      body: "Guests scan the code at the door, give a name and party size, and see their place in line with an honest estimate.",
      picture: "queue",
      points: ["Party size on every entry", "Bookings and walk-ins in one list", "Runs on the host's phone"],
    },
    {
      title: "\u201cYour table is ready\u201d without shouting.",
      body: "When the table is ready, the guest gets a WhatsApp message or a note on the page they already have open.",
      picture: "chat",
      points: ["No pagers to buy, charge or lose", "Guests can wait at the bar or next door", "Takeaway orders get a ready message too"],
    },
  ],
  estimators: [
    {
      title: "What walks away from your door?",
      formula: "walkAways",
      fields: walkAwayFields({
        walkInsLabel: "Walk-in parties",
        spendLabel: "Average spend per party",
        examples: [40, 1, 600, 6],
      }),
      benchmarks: [B.dinersWait],
    },
    {
      title: "What do no-show tables cost?",
      formula: "missedVisits",
      fields: missedVisitFields({
        bookingsLabel: "Table bookings",
        valueLabel: "Average spend per booked table",
        examples: [120, 0.5, 900],
      }),
      benchmarks: [B.restaurantDeposit],
    },
  ],
  statement: "A table of eight that doesn't arrive at seven-thirty can't be sold again that night.",
  objections: [
    {
      q: "Won't deposits put guests off?",
      a: "Some, yes. That is why you choose where they apply: on a large-party booking, for example, and not on a table for two. Or nowhere."
    },
    { q: "Do you charge per cover?", a: `No. The price is the plan. ${FEE_ANSWER}` },
    { q: "Do guests need an app?", a: "No. They scan a code or message you on WhatsApp." },
    { q: "Does it work on the host's phone?", a: "Yes. Any phone, tablet or laptop with a browser." },
    {
      q: "Can it handle takeaway and collection?",
      a: "Yes. Orders move through kitchen and collection steps, and the guest gets a message when it is ready.",
    },
  ],
  replaces: [
    { old: "Paper list at the host stand", with: "A shared live list" },
    { old: "Pagers", with: "The guest's own phone" },
    { old: "Per-cover booking network", with: "Your own booking page" },
    { old: "Phone bookings mid-service", with: "Self-service booking" },
  ],
  start: {
    template: "Food & Beverage",
    steps: [
      "Set your booking hours and party sizes.",
      "Decide where deposits apply.",
      "Print the door code for the host stand.",
    ],
  },
  plan: { tier: "growth", why: "One busy room with bookings, walk-ins and a full Friday." },
  finalCta: { title: "Every table full. Every guest told." },
  demo: {
    business: "The Lamp Room",
    service: "Dinner, party of 6",
    staff: "Sipho",
    customer: "Naidoo",
    ticket: "W-12",
    point: "Table 14",
    wait: "25 min",
    ahead: 3,
    deposit: "R600",
    rows: [
      { id: "W-09", who: "Party of 2", note: "Table ready" },
      { id: "W-10", who: "Booked 19:30, 4", note: "Arrived" },
      { id: "W-11", who: "Party of 3", note: "Waiting 14 min" },
      { id: "W-12", who: "Party of 6", note: "Just joined" },
    ],
    chat: [
      { from: "customer", text: "Table for 6 on Friday around 7?" },
      { from: "business", text: "We have 19:00 or 19:45 on Friday for 6." },
      { from: "customer", text: "19:45" },
      { from: "system", text: "Booked \u00b7 Fri 19:45 \u00b7 6 guests" },
      { from: "business", text: "Your table is ready. Please come to the host stand." },
    ],
    timeline: ["Booked online, deposit for 6", "Reminder on the day", "Arrived, seated", "Dinner", "Bill paid at the table", "Receipt sent"],
  },
};

export default restaurants;
