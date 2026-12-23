import type { IndustryPack } from "./types";
import { B } from "./benchmarks";

const events: IndustryPack = {
  slug: "events",
  navName: "Event Organizers",
  card: "/media/industries/events/card.webp",
  gallery: {
    title: "Every entrance under control",
    lede: "One guest QR carries the evening from the atrium doors to the final gift bag.",
    slides: [
      {
        src: "/media/industries/events/scene-1.webp",
        alt: "Grand event banquet hall set with round tables and glowing crystal chandeliers",
        label: "Gala & Banquet Halls",
        caption: "Door teams scan codes on their own phones and watch the live headcount climb.",
      },
      {
        src: "/media/industries/events/scene-2.webp",
        alt: "Warm candlelit banquet dinner table set with wine glasses and fresh floral centerpiece",
        label: "Banquet & Catering",
        caption: "Meal and drinks allowances follow party size and stop duplicate redemptions.",
      },
      {
        src: "/media/industries/events/scene-3.webp",
        alt: "Conference auditorium audience facing a brightly lit keynote stage",
        label: "Keynotes & Conferences",
        caption: "Check in at several doors at once for summits and open days.",
      },
    ],
  },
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
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Event Organizers",
    headline: ["600 guests, no jam.", "One code all night."],
    accent: "Live headcount.",
    subline: "",
    note: "Runs on your crew's own phones. No ticket commission, no rented scanners.",
    slides: [
      {
        benefit: "Scan guests in seconds across multiple entrances.",
        image: "/media/industries/events/poster.webp",
        alt: "A packed conference auditorium audience lit by warm stage lights beneath glowing ceiling lights",
        objectPosition: "50% 45%",
        motif: { label: "Checked in", value: "412 of 600", detail: "Live headcount · 18:52" },
      },
      {
        benefit: "Same QR tracks meals, drinks & gift bags — once each.",
        image: "/media/industries/events/scene-1.webp",
        alt: "Grand event banquet hall set with round tables and glowing crystal chandeliers",
        objectPosition: "50% 45%",
        motif: { label: "Meals", value: "384 served", detail: "One per guest" },
      },
      {
        benefit: "Send passes & venue directions straight to WhatsApp.",
        image: "/media/industries/events/scene-2.webp",
        alt: "Warm candlelit banquet dinner table set with wine glasses and fresh floral centerpiece",
        objectPosition: "50% 45%",
        motif: { label: "VIP Table", value: "Pass x4", detail: "Group allowance synced" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "~28%",
      label: "of registrants missed free events on one platform (median), against ~17% at paid ones.",
      source: "PheedLoop 2026",
      url: "https://pheedloop.com/blog/event-data-lab-report-06",
    },
    {
      stat: "1 QR",
      label: "covers door check-in, seating, meals, drinks & swag.",
      source: "Qmova pass flow",
      url: "/features",
    },
    {
      stat: "Any phone",
      label: "with a browser scans codes. No ticket commission; online payments carry a small fee.",
      source: "Pricing",
      url: "/pricing",
    },
  ],
  jobsHead: {
    title: "Built for busy doors",
    lede: "Producers see the headcount. Volunteers get one screen that scans.",
  },
  serviceJourneys: {
    title: "One QR pass. Custom checkpoints per guest tier.",
    lede: "VIPs, general admission, and table sponsors don't follow identical routes. Set exact allowances and scan limits per registration type.",
    services: [
      {
        name: "Gala Dinner Guest",
        subtitle: "Entry, table seating, dinner course, drinks and exit gift bag.",
        ticket: "G-412",
        stages: [
          { name: "RSVP & Pass", kind: "pay", who: "WhatsApp / Email", phoneAlert: "You're registered for Riverside Gala! Show this QR code at Gate B from 18:00." },
          { name: "Gate Check-In", kind: "scan", who: "Door Crew", phoneAlert: "Welcome Naledi! Head to Table 8 in the Main Hall." },
          { name: "Dinner & Drinks", kind: "collect", who: "Catering / Bar", phoneAlert: "Dinner redeemed (1 of 1). 2 drink credits remaining." },
          { name: "Gift Bag", kind: "collect", who: "Exit Desk", phoneAlert: "Gift bag collected at 21:14 — thank you for joining us!" },
        ],
      },
      {
        name: "VIP / Sponsor Table",
        subtitle: "One shared QR covering an entire party's priority lounge and meals.",
        ticket: "VIP-04",
        stages: [
          { name: "Priority Arrival", kind: "scan", who: "VIP Gate", phoneAlert: "Party of 6 checked in · proceed straight to the VIP Lounge." },
          { name: "Lounge Access", kind: "service", who: "Hospitality", phoneAlert: "Host greeted table sponsor — refreshments ready." },
          { name: "Group Meal Credits", kind: "collect", who: "Catering", phoneAlert: "4 of 6 dinner credits redeemed at Table 2." },
        ],
      },
      {
        name: "Conference / Summit",
        subtitle: "Multi-gate morning registration plus workshop badge pickup.",
        ticket: "C-118",
        stages: [
          { name: "Fast Door Scan", kind: "scan", who: "Gates A–C", phoneAlert: "Checked in! Main keynote starts at 09:00 in Auditorium A." },
          { name: "Badge & Kit", kind: "collect", who: "Reg Desk", phoneAlert: "Welcome kit collected." },
          { name: "Lunch Counter", kind: "collect", who: "Catering", phoneAlert: "Lunch scanned (1 of 1) at Atrium South." },
        ],
      },
    ],
  },
  hero: {
    lines: ["600 guests, no jam.", "One code all night.", "Live headcount."],
    lede: "Send guests their QR pass via WhatsApp and email. Event leads watch the headcount on the Service Desk while door, catering and gift staff scan from their own phones.",
    note: "No ticket commission. No rented scanners or printed lists.",
    motif: { label: "Checked in", value: "412 of 600", detail: "Live · 18:52" },
    poster: "/media/industries/events/poster.webp",
    objectPosition: "55% 52%",
    alt: "A packed conference auditorium audience lit by warm stage lights beneath glowing ceiling lights",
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
      after: "The headcount is on your screen and updates as people are scanned in.",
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
  desks: {
    title: "One view for producers, one for the door.",
    lede: "Producers watch arrivals on the Service Desk. Door, bar and catering staff open one simple scanning screen on their own phones.",
    serviceDesk: {
      badge: "Service Desk · Producer View",
      title: "Headcount and guest lookup",
      roles: ["Event Producers", "Registration Leads", "Venue Managers"],
      summary: "See how many guests have arrived and who is still expected while the doors are open.",
      features: [
        "Live count of guests checked in and still expected",
        "Instant guest lookup for lost phones, walk-ins, or last-minute swaps",
        "A second scan shows when the code was first used",
        "Team messages to move volunteers where they're needed",
      ],
    },
    myDesk: {
      badge: "My Desk · Gate & Catering Crew",
      title: "One screen: scan, confirm, next guest",
      roles: ["Door Staff", "Ushers", "Catering Crew", "Swag Desk"],
      summary: "Volunteers can learn it on the day. Each person opens My Desk on their phone camera, scans the guest's QR code, and sees what the guest may still collect.",
      features: [
        "Shows guest name, table/zone, party size & remaining meal/drink credits",
        "A second scan is refused (\u201calready collected at 20:14\u201d)",
        "Group passes track multi-guest tables accurately in one scan",
        "Direct ping to the producer desk if a guest needs help or reassignment",
      ],
    },
  },
  moats: {
    title: "Check-in without renting hardware.",
    lede: "One code replaces the printed list, the meal voucher and the drinks token.",
    items: [
      {
        icon: "whatsapp",
        stat: "Instant pass",
        title: "WhatsApp Pass & AI Help",
        body: "Deliver QR passes by WhatsApp & email, remind guests before doors open, and answer \u201cwhere is Gate B?\u201d automatically.",
      },
      {
        icon: "booking",
        stat: "No commission",
        title: "Branded RSVP Pages",
        body: "One customized registration page per event or venue with deposits, party sizes, meal choices, and tax invoices.",
      },
      {
        icon: "chat",
        stat: "Live ops",
        title: "Team messages",
        body: "Coordinate door teams, VIP hosts, and catering inside Qmova when one entrance gets busy.",
      },
      {
        icon: "copilot",
        stat: "Plain words",
        title: "AI Setup for Checkpoints",
        body: "Describe your doors, meals, drinks and swag tiers — Qmova drafts the steps for you to check.",
      },
    ],
  },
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
      body: "See who has arrived and who is still expected while the doors are open.",
      picture: "counter",
      points: ["Arrived and still expected, side by side", "Numbers catering can plan with", "Works on any phone with a browser"],
    },
    {
      title: "Paid RSVPs.",
      body: "Take payment or a deposit when guests register, and send each guest their code by WhatsApp or email.",
      picture: "payment",
      points: ["Card payments to your own account", "Codes sent by WhatsApp and email", "A tax invoice for each booking"],
    },
  ],
  vsLegacy: {
    title: "No ticket commission. No rented scanners.",
    lede: "Ticketing platforms are built to sell seats. Qmova is built for what happens once guests arrive.",
    legacyTitle: "Printed lists & rented scanners",
    legacyPoints: [
      "Many ticketing platforms take a fee from each ticket",
      "Scanners to rent, charge and return",
      "Separate paper vouchers or wristbands for meals, drinks & swag",
      "Volunteers search printed lists for surnames",
      "Guests message you to ask where and when",
    ],
    qmovaPoints: [
      "A monthly plan with no ticket commission; online payments carry a small fee",
      "Runs on staff smartphones with browser camera QR scanning",
      "One QR code tracks entry, seating, meals, drinks & gift bag",
      "A live headcount for producers and a simple scanner for the door",
      "Codes and reminders by email, and by WhatsApp from the Growth plan",
    ],
  },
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
      a: "There is no commission per ticket. Online card payments carry a small platform fee plus the card processor's fee. Each plan has a daily limit on visits, so check it covers your guest count, or talk to us about a single large event.",
    },
    { q: "Can I send codes by WhatsApp?", a: "Yes, and by email." },
    {
      q: "Can one code cover a whole table?",
      a: "Yes. A booking can include accompanying guests, and meal and drink allowances scale with the party.",
    },
  ],
  replaces: [
    { old: "Printed alphabetical guest lists", with: "Browser QR scan on staff phones" },
    { old: "Paper meal & drink vouchers", with: "Single-use stages on one QR code" },
    { old: "Manual clicker counters", with: "A live count on one screen" },
    { old: "Rented handheld scanners", with: "My Desk on your crew's phones" },
    { old: "Ticket commission", with: "One transparent monthly plan" },
    { old: "Endless venue/time DMs", with: "WhatsApp AI pass & reminders" },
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
      { id: "Arrived", who: "Checked in", note: "412" },
      { id: "Dinner", who: "Collected", note: "384" },
      { id: "Still due", who: "Registered", note: "188" },
      { id: "Gift bag", who: "Collected", note: "96" },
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
