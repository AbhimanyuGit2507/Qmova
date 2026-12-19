import type { IndustryPack } from "./types";
import { B } from "./benchmarks";

const events: IndustryPack = {
  slug: "events",
  navName: "Event Organizers",
  card: "/media/industries/events/card.webp",
  noun: { customer: "guest", customers: "guests", visit: "event", staff: "door team" },
  seo: {
    title: "Event check-in, guest list and meal redemption by QR | Qmova",
    description:
      "One QR code per guest for the door, seating, meals, drinks and gift bags, each scanned once. Live headcount on your phone.",
    keywords: [
      "event check-in app",
      "qr code event check in",
      "guest list check in",
      "meal voucher qr redemption",
      "wedding guest check in",
    ],
  },
  hero: {
    lines: ["Doors open.", "No queue.", "One code all night."],
    lede: "Each guest gets one QR code. It checks them in at the door, seats them, and is scanned again for their meal, their drinks and their gift bag, once each.",
    note: "Runs on your team's own phones.",
    motif: { label: "Gate B", value: "412 of 600 in", detail: "18:52" },
    poster: "/media/industries/events/poster.webp",
    objectPosition: "50% 50%",
    alt: "A venue foyer at dusk before the doors open",
  },
  day: [
    {
      time: "18:00",
      before: "Three volunteers search printed lists for surnames.",
      after: "They scan a code. The phone shows the name, table and party size.",
    },
    {
      time: "19:30",
      before: "Catering asks how many are actually here.",
      after: "The headcount is on your screen, by entrance and by the minute.",
    },
    {
      time: "21:00",
      before: "Someone collects a second gift bag.",
      after: "The code shows \u201calready collected at 20:14\u201d.",
    },
  ],
  journey: [
    { name: "Check-in", kind: "scan", who: "Door team" },
    { name: "Seating", kind: "service", who: "Usher" },
    { name: "Meal", kind: "collect", who: "Catering" },
    { name: "Drinks", kind: "collect", who: "Bar" },
    { name: "Programme", kind: "service", who: "Stage" },
    { name: "Gift bag", kind: "collect", who: "Exit table" },
  ],
  jobs: [
    {
      title: "One code, many scans.",
      body: "Entry, meal, drinks, gift: each is allowed the number of times you set, and a party's allowance follows its size.",
      picture: "wristband",
      points: [
        "A second scan shows when and where it was used",
        "Allowances scale with accompanying guests",
        "Scanning is one screen: point the camera, read the result",
      ],
    },
    {
      title: "A live headcount.",
      body: "See who has arrived and who is still expected, by entrance, while the doors are open.",
      picture: "counter",
      points: ["Arrivals by gate and by the minute", "Numbers catering can plan with", "Works on any phone with a browser"],
    },
    {
      title: "Paid RSVPs.",
      body: "Take payment or a deposit when guests register, and send each guest their code by WhatsApp or email.",
      picture: "payment",
      points: ["Card payments to your own account", "Codes sent by WhatsApp and email", "A tax invoice for each booking"],
    },
  ],
  estimators: [
    {
      title: "How long until everyone is inside?",
      formula: "doorTime",
      fields: [
        { key: "guests", label: "Guests expected", example: 600, min: 1, max: 100000 },
        { key: "desks", label: "Check-in points", example: 3, min: 1, max: 100 },
        { key: "secondsByList", label: "Seconds per guest, finding names on a list", unit: "sec", example: 40, min: 1, max: 600 },
        { key: "secondsByScan", label: "Seconds per guest, scanning a code (time one at your door)", unit: "sec", example: 10, min: 1, max: 600 },
      ],
      benchmarks: [B.eventNoShow],
    },
  ],
  statement: "The first thirty minutes decide whether people remember the event or the queue.",
  objections: [
    {
      q: "What if the venue Wi-Fi is bad?",
      a: "Scanning needs a connection, so plan on mobile data from the phones doing the scanning and test at the venue beforehand.",
    },
    {
      q: "Can temporary staff learn it on the day?",
      a: "Yes. Scanning is one screen: point the camera, read the result.",
    },
    {
      q: "Do you charge per ticket?",
      a: "No. You pay for the plan. Each plan has a daily limit on visits, so check it covers your guest count, or talk to us about a single large event.",
    },
    { q: "Can I send codes by WhatsApp?", a: "Yes, and by email." },
    {
      q: "Can one code cover a whole table?",
      a: "Yes. A booking can include accompanying guests, and meal and drink allowances scale with the party.",
    },
  ],
  replaces: [
    { old: "Printed guest lists", with: "One scan at the door" },
    { old: "Meal vouchers and drink tokens", with: "The same code" },
    { old: "Clicker counters", with: "A live headcount" },
    { old: "Per-ticket platforms", with: "One plan" },
  ],
  start: {
    template: "Events & Invitations",
    steps: [
      "Collect RSVPs on your booking page.",
      "Set what each code may collect, and how many times.",
      "Brief your door team with one test scan each.",
    ],
  },
  plan: {
    tier: "growth",
    why: "One evening or a season of events. Agencies running several clients usually need more seats and sites.",
  },
  finalCta: { title: "Open the doors. Skip the queue." },
  demo: {
    business: "Riverside Gala",
    service: "Gala dinner",
    staff: "Gate B",
    customer: "Naledi Dube",
    ticket: "G-412",
    point: "Gate B",
    wait: "No wait",
    ahead: 0,
    deposit: "R450",
    rows: [
      { id: "Gate A", who: "Main entrance", note: "231 in" },
      { id: "Gate B", who: "Garden", note: "181 in" },
      { id: "Still due", who: "Registered", note: "188" },
      { id: "VIP", who: "Lounge", note: "24 in" },
    ],
    chat: [
      { from: "business", text: "You're registered for Riverside Gala, Sat 18:00. Your code is below." },
      { from: "system", text: "Code sent" },
      { from: "customer", text: "Can my partner use the same code?" },
      { from: "business", text: "Yes. Your code covers 2 guests, with 2 dinners." },
    ],
    timeline: ["Registered, ticket paid", "Code sent by WhatsApp", "Scanned in at Gate B", "Dinner collected", "Gift bag collected", "Invoice sent"],
  },
};

export default events;
