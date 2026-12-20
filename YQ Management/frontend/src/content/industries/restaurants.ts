import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { FEE_ANSWER, missedVisitFields, walkAwayFields } from "./shared";

const restaurants: IndustryPack = {
  slug: "restaurants",
  navName: "Restaurants & Cafes",
  card: "/media/industries/restaurants/card.webp",
  gallery: {
    title: "Evenings without the crush",
    lede: "Calm host stands at seven-thirty and full tables all the way to last orders.",
    slides: [
      {
        src: "/media/industries/restaurants/scene-1.webp",
        alt: "Upscale restaurant dining room with wooden ceiling and deep green leather booths",
        label: "Evening Service",
        caption: "Deposits protect your largest tables while smaller bookings stay friction-free.",
      },
      {
        src: "/media/industries/restaurants/scene-2.webp",
        alt: "Cozy daytime cafe with tufted bench seating, marble tables, and warm pendant bulbs",
        label: "Daytime Walk-Ins",
        caption: "Guests join the live waitlist from the door and stroll back when ready.",
      },
      {
        src: "/media/industries/restaurants/scene-3.webp",
        alt: "Warm evening restaurant entrance glowing with amber pendant light",
        label: "Late-Night Door Flow",
        caption: "Keep the entrance calm and turn tables faster without paper waitlists.",
      },
    ],
  },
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
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Restaurants & Cafes",
    headline: ["Full big tables.", "Walk-ins stay."],
    accent: "Zero pagers.",
    subline: "",
    note: "Zero per-cover fees. Works on the host phone or tablet you already own.",
    slides: [
      {
        benefit: "Protect Friday large-party tables with deposits.",
        image: "/media/industries/restaurants/poster.webp",
        alt: "An evening cafe and restaurant dining room lit by warm round pendant lamps",
        objectPosition: "50% 45%",
        motif: { label: "Table 14", value: "Party of 6", detail: "Deposit paid · 19:45" },
      },
      {
        benefit: "Door QR waitlist lets guests wait next door, not leave.",
        image: "/media/industries/restaurants/scene-1.webp",
        alt: "Upscale restaurant dining room with wooden ceiling and deep green leather booths",
        objectPosition: "50% 45%",
        motif: { label: "Waitlist", value: "W-12 · 25m", detail: "WhatsApp alert ready" },
      },
      {
        benefit: "Automatic 'ready for pickup' alerts for takeaway too.",
        image: "/media/industries/restaurants/scene-2.webp",
        alt: "Cozy daytime cafe with tufted bench seating, marble tables, and warm pendant bulbs",
        objectPosition: "50% 45%",
        motif: { label: "Takeaway", value: "Order #48", detail: "Ready at counter" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "81%",
      label: "of diners wait 30 min or less without a booking.",
      source: "Toast 2026",
      url: "https://pos.toasttab.com/blog/data/restaurant-wait-times-and-reservations-data",
    },
    {
      stat: "0.8% vs 2.5%",
      label: "no-shows with a deposit required vs without.",
      source: "Resos 2026",
      url: "https://resos.com/restaurant-no-show-rate/",
    },
    {
      stat: "31%",
      label: "require at least 4.5★ reviews before choosing a spot.",
      source: "BrightLocal",
      url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    },
  ],
  jobsHead: {
    title: "Built for full Fridays and calm host stands",
    lede: "Keep diners seated, walk-ins informed, and takeaway counters moving — zero cover fees.",
  },
  serviceJourneys: {
    title: "Dine-in, walk-in, or takeaway — each flows right.",
    lede: "Large bookings carry deposits and reminders. Walk-ins skip straight to the door QR list. Takeaway orders fire a ready message straight from the pass.",
    services: [
      {
        name: "Large-Party Booking",
        subtitle: "Deposit-backed group table with reminders and pre-order notes.",
        ticket: "W-10",
        stages: [
          { name: "Booking & Deposit", kind: "pay", who: "Web / WhatsApp", phoneAlert: "Table for 6 confirmed Fri 19:45. Deposit applied to your final bill." },
          { name: "Check-In", kind: "arrive", who: "Host Stand", phoneAlert: "Welcome! Host is seating your group at Table 14." },
          { name: "Order & Kitchen", kind: "order", who: "Server / Pass", phoneAlert: "Orders received — dietary notes shared with kitchen." },
          { name: "Bill & Review", kind: "pay", who: "Server", phoneAlert: "Thanks for dining! Receipt attached + quick Google review link." },
        ],
      },
      {
        name: "Walk-In Table",
        subtitle: "Door QR waitlist with live ETA and zero plastic pagers.",
        ticket: "W-12",
        stages: [
          { name: "Door QR List", kind: "arrive", who: "Guest Phone", phoneAlert: "You're W-12 (party of 2) · ~20 min wait. Step out or grab a drink nearby." },
          { name: "Table Ready", kind: "message", who: "Host Desk", phoneAlert: "Your table is ready! Head back to the host stand within 10 minutes." },
          { name: "Seated & Served", kind: "service", who: "Server", phoneAlert: "Seated at Table 6 — enjoy your meal." },
        ],
      },
      {
        name: "Takeaway Pickup",
        subtitle: "No shouting order numbers across a noisy dining room.",
        ticket: "K-48",
        stages: [
          { name: "Order Placed", kind: "order", who: "Counter / Link", phoneAlert: "Order K-48 received · preparing now (~15 min)." },
          { name: "Kitchen Ready", kind: "collect", who: "Pass", phoneAlert: "Order K-48 is packed and ready at the pickup counter." },
          { name: "Collected", kind: "leave", who: "Pickup Desk", phoneAlert: "Picked up! Share your feedback on Google anytime." },
        ],
      },
    ],
  },
  hero: {
    lines: ["Full big tables.", "Walk-ins stay.", "Zero pagers."],
    lede: "Protect large-party tables with deposits, turn door walk-ins into live WhatsApp waitlists, and coordinate hosts, waiters and kitchen pass across Service Desk and My Desk.",
    note: "Zero per-cover fees. No pagers to buy, charge, or lose.",
    motif: { label: "Table 14 ready", value: "Naidoo, party of 6", detail: "Deposit paid · 19:40" },
    poster: "/media/industries/restaurants/poster.webp",
    objectPosition: "55% 48%",
    alt: "An evening cafe and restaurant dining room lit by warm round pendant lamps",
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
  desks: {
    title: "Two dashboards. Host stand & pass synced.",
    lede: "Hosts manage arrivals, bookings and deposits from the Service Desk. Waiters and kitchen leads stay synced on party readiness and orders from My Desk.",
    serviceDesk: {
      badge: "Service Desk · Host Stand",
      title: "Waitlist, bookings & deposits in one view",
      roles: ["Hosts", "Floor Managers", "Restaurant Owners"],
      summary: "Stop juggling paper clipboards, buzzer chargers, and phone calls at 19:30. Seat booked groups and door walk-ins cleanly from any phone or tablet.",
      features: [
        "Unified list of table bookings and door-QR walk-ins with party sizes",
        "Deposits on large tables only — leave tables for two friction-free",
        "One-tap \u201ctable ready\u201d WhatsApp & live-page alerts (zero buzzers)",
        "Live turn pacing, takeaway queues & smart Google review invitations",
      ],
    },
    myDesk: {
      badge: "My Desk · Floor & Pass",
      title: "Live tables, dietary notes & ready pings",
      roles: ["Waiters / Servers", "Kitchen Pass", "Bar Leads"],
      summary: "Staff check My Desk on their phone or counter tablet to track seated parties, dietary/allergy forms, takeaway orders, and instant table handoffs.",
      features: [
        "Clear stage progression: Seated → Order → Kitchen → Served → Bill",
        "Guest notes, celebration tags & allergy details beside every table",
        "Takeaway & collection orders trigger automatic ready notifications",
        "Team Comms ping straight from kitchen pass to host or server",
      ],
    },
  },
  moats: {
    title: "Built to beat per-cover fees and buzzer clutter.",
    lede: "Run bookings, walk-ins, takeaway pickup, and WhatsApp dining inquiries from one modern platform.",
    items: [
      {
        icon: "whatsapp",
        stat: "24/7 host",
        title: "WhatsApp AI Reservations",
        body: "Guests message on WhatsApp to book a table, check waitlist wait time, cancel early, or grab a deposit link mid-service.",
      },
      {
        icon: "booking",
        stat: "Zero cover fee",
        title: "Your Own Booking Page",
        body: "Per-location hours, party sizes and deposit rules directly on your site and Google link — never paying per seated diner.",
      },
      {
        icon: "tv",
        stat: "Takeaway too",
        title: "Pickup Screen & Voice",
        body: "Show ready takeaway order numbers on any TV with optional voice callout — zero shouted names over dining noise.",
      },
      {
        icon: "reviews",
        stat: "31% want 4.5★",
        title: "Smart Google Reviews",
        body: "Automatically ask diners seated smoothly for a Google Business Profile review right after the visit ends.",
      },
    ],
  },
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
  vsLegacy: {
    title: "Ditch per-cover networks and plastic pagers.",
    lede: "Traditional dining platforms tax every booking and push guests back to aggregators. Pagers break, get lost, and only work 20 metres from your door.",
    legacyTitle: "Per-cover networks & pager systems",
    legacyPoints: [
      "Per-cover booking fees drain margin every busy Friday night",
      "Plastic pagers cost money to buy, charge, sanitise & replace",
      "Guests forced to hover by the host stand (81% leave past 30 min)",
      "No WhatsApp AI assistant answering Friday reservation messages",
      "Separate tools for dine-in waitlist, takeaway pickup & reviews",
    ],
    qmovaPoints: [
      "Flat monthly plan — zero per-cover fees on your own booking page",
      "QR door waitlist + WhatsApp \u201ctable ready\u201d alerts on guests' own phones",
      "Deposits only on big parties or peak nights — paid to your account",
      "Service Desk for hosts + My Desk for waiters, kitchen pass & bar",
      "AI setup, takeaway pickup TV screen & GBP smart reviews included",
    ],
  },
  estimators: [
    {
      title: "What walks away from your door?",
      formula: "walkAways",
      fields: walkAwayFields({
        walkInsLabel: "Walk-in parties",
        spendLabel: "Average spend per party",
        examples: [40, 1, 600, 6],
      }),
      benchmarks: [B.dinersWait, B.localReviews],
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
    { old: "Paper host-stand list", with: "Live Service Desk waitlist" },
    { old: "Plastic buzzers & pagers", with: "WhatsApp \u201ctable ready\u201d alerts" },
    { old: "Per-cover booking platforms", with: "Zero-fee booking page per branch" },
    { old: "Mid-service booking phone calls", with: "24/7 WhatsApp AI assistant" },
    { old: "Shouted takeaway numbers", with: "Optional AI TV pickup screen" },
    { old: "Missed Google review asks", with: "Automated GBP smart invites" },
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
