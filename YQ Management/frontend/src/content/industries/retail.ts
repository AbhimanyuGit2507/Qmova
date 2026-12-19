import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const retail: IndustryPack = {
  slug: "retail",
  navName: "Retail & Professional Offices",
  card: "/media/industries/retail/card.webp",
  noun: { customer: "customer", customers: "customers", visit: "visit", staff: "staff" },
  seo: {
    title: "Queue and appointment system for stores and service desks | Qmova",
    description:
      "Walk-ins and bookings in one line. Customers hold a place on their phone, and visits with a second trip, like collections, open on the day.",
    keywords: [
      "retail queue management",
      "virtual queue for stores",
      "optometrist appointment system",
      "service desk queue",
      "visa agency queue",
    ],
  },
  hero: {
    lines: ["Walk-ins and bookings", "in one fair line.", "They wait where they like."],
    lede: "Customers take a place from a code at the door, keep browsing or step out, and get a message when it is their turn. Booked consultations slot into the same line.",
    note: "Set up on the tablet you already have.",
    motif: { label: "Your turn", value: "C-17", detail: "Desk 2" },
    poster: "/media/industries/retail/poster.webp",
    objectPosition: "50% 50%",
    alt: "A shop counter and shelves at dusk",
  },
  day: [
    {
      time: "10:00",
      before: "A line at the desk. Passers-by don't come in.",
      after: "People hold a place on their phone and browse.",
    },
    {
      time: "13:00",
      before: "The consulting room sits empty, then three people arrive at once.",
      after: "Bookable slots spread the day.",
    },
    {
      time: "Next week",
      before: "\u201cAre my glasses ready?\u201d calls.",
      after: "The collection step opens on the day and the customer is told.",
    },
  ],
  journey: [
    { name: "Arrive", kind: "arrive", who: "Door code" },
    { name: "Eye test", kind: "service", who: "Optometrist" },
    { name: "Frame choice", kind: "service", who: "Dispenser" },
    { name: "Pay", kind: "pay", who: "Counter" },
    { name: "A few days later", kind: "wait", who: "Lab" },
    { name: "Collection", kind: "collect", who: "Counter" },
  ],
  jobs: [
    {
      title: "A place in line without standing in it.",
      body: "A poster at the door puts customers in the line from their own phone. They keep browsing or step out, and get a message before their turn.",
      picture: "qr",
      points: ["No app to download", "Staff add anyone without a phone in a few taps", "The same line for bookings and walk-ins"],
    },
    {
      title: "Visits with a second trip.",
      body: "A step can be set to open days later and tell the customer then. Glasses, alterations, documents: the collection is part of the same visit.",
      picture: "tracker",
      points: ["Steps that open after a set number of days", "A message when it's ready", "One history per customer"],
    },
    {
      title: "Each desk sees who is next and why.",
      body: "Every desk has one screen with the people waiting for it and what they came for.",
      picture: "desk",
      points: ["Form answers beside each visit", "One screen per role, easy to learn", "Works on a tablet or phone"],
    },
  ],
  estimators: [
    {
      title: "What walks past your door?",
      formula: "walkAways",
      fields: walkAwayFields({
        walkInsLabel: "Walk-in customers",
        spendLabel: "Average sale or fee",
        examples: [60, 1, 350, 6],
      }),
      benchmarks: [B.leftLine],
    },
  ],
  statement: "People look in, see the line, and walk straight past.",
  objections: [
    {
      q: "Will customers bother to scan?",
      a: "Many will. Those who don't can give their name at the desk, and staff add them in a few taps.",
    },
    { q: "Does it replace my till system?", a: "No. It manages who is next and the steps of the visit." },
    {
      q: "Is it worth it for one small shop?",
      a: "The smallest plan covers one location, and you can try it free for 14 days first.",
    },
    {
      q: "Can it handle applications with documents?",
      a: "Yes. Add a form step so documents are checked before the counter.",
    },
    {
      q: "New staff every few months?",
      a: "Each role has one screen. Most people learn it in a single shift.",
    },
  ],
  replaces: [
    { old: "\u201cTake a number\u201d dispenser", with: "A code at the door" },
    { old: "Separate booking and queue tools", with: "One line" },
    { old: "Collection phone calls", with: "A message when it's ready" },
  ],
  start: {
    template: "Retail & Commerce",
    steps: ["Add your services.", "Print the door poster.", "Share your booking link."],
  },
  plan: { tier: "basic", why: "One location with a small team. Add branches when you open them." },
  finalCta: { title: "Keep them in the shop, not in the line." },
  demo: {
    business: "Clearview Optometrists",
    service: "Eye test",
    staff: "Desk 2",
    customer: "Priya Naidoo",
    ticket: "C-17",
    point: "Desk 2",
    wait: "15 min",
    ahead: 2,
    deposit: "R0",
    rows: [
      { id: "C-15", who: "Booked 10:00", note: "Eye test" },
      { id: "C-16", who: "Walk-in", note: "Collection" },
      { id: "C-17", who: "Walk-in", note: "Just joined" },
    ],
    chat: [
      { from: "business", text: "You're C-17. About 15 minutes. Browse as long as you like." },
      { from: "business", text: "You're next. Please come to Desk 2." },
      { from: "system", text: "Collection opens in 5 days" },
    ],
    timeline: ["Joined from the door code", "Eye test", "Frames chosen", "Paid at the counter", "Ready message after 5 days", "Collected"],
    laterStep: "Collection opens in 5 days",
  },
};

export default retail;
