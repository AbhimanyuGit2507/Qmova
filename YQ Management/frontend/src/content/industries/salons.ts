import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { FEE_ANSWER, missedVisitFields } from "./shared";

const salons: IndustryPack = {
  slug: "salons",
  navName: "Salons, Barbers & Spas",
  card: "/media/industries/salons/card.webp",
  noun: { customer: "client", customers: "clients", visit: "appointment", staff: "stylists" },
  seo: {
    title: "Salon and barbershop booking with walk-in queue | Qmova",
    description:
      "Your own booking link, stylist choice, deposits on the services you pick, and a walk-in line clients join from the door.",
    keywords: [
      "salon booking software",
      "barbershop walk-in queue",
      "salon deposit booking",
      "spa appointment system",
      "hair salon online booking",
    ],
  },
  hero: {
    lines: ["Your chair.", "Your clients.", "Your link."],
    lede: "Clients book from your own page, pick their stylist and pay a deposit if you ask for one. Saturday walk-ins join the line from the door and come back when the chair is free.",
    note: "Your client list stays yours.",
    motif: { label: "14:30", value: "Colour and cut", detail: "with Thandi" },
    poster: "/media/industries/salons/poster.webp",
    objectPosition: "55% 50%",
    alt: "A salon with arched mirrors at dusk",
  },
  day: [
    {
      time: "22:00",
      before: "You answer booking messages from your couch.",
      after: "Clients book themselves on your page. You wake up to a full diary.",
    },
    {
      time: "Sat 11:00",
      before: "Walk-ins look in, see a wait, and leave.",
      after: "They scan, see \u201cabout 40 minutes\u201d, and go for coffee until their phone calls them back.",
    },
    {
      time: "Sat 14:00",
      before: "A two-hour colour doesn't turn up.",
      after: "The deposit covered the slot, and the next person on the waitlist was offered it.",
    },
  ],
  journey: [
    { name: "Arrive", kind: "arrive", who: "Front desk" },
    { name: "Consultation", kind: "form", who: "Stylist" },
    { name: "Treatment", kind: "service", who: "Chair" },
    { name: "Processing", kind: "wait", who: "Timer" },
    { name: "Finish", kind: "service", who: "Stylist" },
    { name: "Pay", kind: "pay", who: "Front desk" },
  ],
  jobs: [
    {
      title: "Deposits where they make sense.",
      body: "Set a deposit per service, with a free-cancellation window. A two-hour colour, yes. A fringe trim, no.",
      picture: "payment",
      points: [
        "Refundable inside your free-cancellation window",
        "Late-cancel and no-show fees you set",
        "Money goes to your own Stripe or Paystack account",
      ],
    },
    {
      title: "Clients choose their stylist.",
      body: "Each stylist's hours and breaks are respected, and clients only see the times that are really free.",
      picture: "calendar",
      points: [
        "Your own booking page and link for your Instagram bio",
        "Two-way sync with Google Calendar",
        "Waitlist offers when a slot frees up",
      ],
    },
    {
      title: "Walk-ins who wait somewhere else.",
      body: "A code on the mirror or the door puts walk-ins in the same line as bookings. Their phone tells them when to come back.",
      picture: "queue",
      points: ["No app for clients", "Honest estimates from your real service times", "A message before their turn"],
    },
  ],
  estimators: [
    {
      title: "What does an empty chair cost?",
      formula: "missedVisits",
      fields: missedVisitFields({
        bookingsLabel: "Bookings",
        valueLabel: "Average booking value",
        examples: [80, 1, 400],
      }),
      benchmarks: [B.salonNoShow],
    },
  ],
  statement: "An empty chair on a Saturday is a stylist who doesn't get paid.",
  objections: [
    {
      q: "Will deposits upset my regulars?",
      a: "You choose which services need one. A two-hour colour, yes. A fringe trim, no.",
    },
    { q: "Who owns my client list?", a: "You do. Export it whenever you like." },
    { q: "Do you take a cut of each booking?", a: FEE_ANSWER },
    { q: "Will my stylists use it?", a: "Yes. Each stylist sees only their own day: who is next, start, done." },
    {
      q: "Can clients book through WhatsApp?",
      a: "Yes, on plans with the WhatsApp assistant. It checks the diary and books the slot.",
    },
  ],
  replaces: [
    { old: "Paper diary and DMs", with: "Your own booking page" },
    { old: "Marketplace app", with: "Your own link" },
    { old: "\u201cAre you free Saturday?\u201d", with: "Live availability" },
    { old: "No-show arguments", with: "A clear cancellation policy" },
  ],
  start: {
    template: "Beauty & Wellness",
    steps: [
      "Add your services and prices.",
      "Add your stylists and their hours.",
      "Put your link in your Instagram bio and the code on the mirror.",
    ],
  },
  plan: { tier: "growth", why: "One salon with a full team, your logo on the booking page, and bookings by WhatsApp." },
  finalCta: { title: "Fill the chair. Keep the regulars." },
  demo: {
    business: "Studio Nine Hair",
    service: "Colour and cut",
    staff: "Thandi",
    customer: "Aisha Patel",
    ticket: "S-23",
    point: "Chair 3",
    wait: "40 min",
    ahead: 3,
    deposit: "R250",
    rows: [
      { id: "S-20", who: "Booked 11:00", note: "In the chair" },
      { id: "S-21", who: "Walk-in", note: "Waiting 18 min" },
      { id: "S-22", who: "Booked 11:30", note: "Checked in" },
      { id: "S-23", who: "Walk-in", note: "Just joined" },
    ],
    chat: [
      { from: "customer", text: "Hi, anything with Thandi on Saturday?" },
      { from: "business", text: "Thandi has 10:30 or 14:30 on Saturday." },
      { from: "customer", text: "14:30 please" },
      { from: "system", text: "Booked \u00b7 Sat 14:30" },
      { from: "system", text: "Deposit link sent" },
    ],
    timeline: ["Booked online, R250 deposit", "Reminder the day before", "Arrived, checked in", "Colour and cut", "Balance paid at the desk", "Receipt sent"],
  },
};

export default salons;
