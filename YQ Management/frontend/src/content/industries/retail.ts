import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const retail: IndustryPack = {
  slug: "retail",
  navName: "Retail & Professional Offices",
  card: "/media/industries/retail/card.webp",
  gallery: {
    title: "Keep them browsing, not standing",
    lede: "A fair line from the front door through consultation and days-later collection.",
    slides: [
      {
        src: "/media/industries/retail/scene-1.webp",
        alt: "Shoppers browsing apparel racks inside a bright modern clothing boutique",
        label: "Consultations & Fittings",
        caption: "Booked fittings and walk-in shoppers blend into one fair, visible queue.",
      },
      {
        src: "/media/industries/retail/scene-2.webp",
        alt: "Modern curved white office reception desk with green accent wall and lounge chairs",
        label: "Front Desk & Collections",
        caption: "Follow-up pickups open on the day they are ready and message the customer automatically.",
      },
      {
        src: "/media/industries/retail/scene-3.webp",
        alt: "Modern corporate office lobby with dark wood paneling and teal lounge armchairs",
        label: "Professional Offices",
        caption: "Client visits, document hand-ins and consultations share one clean waiting room.",
      },
    ],
  },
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
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Retail & Professional Offices",
    headline: ["Browse, don't stand.", "One fair line."],
    accent: "Ready-day pickups.",
    subline: "",
    note: "Runs on any tablet or smart TV. Zero paper ticket dispensers or kiosks.",
    slides: [
      {
        benefit: "Door QR lets shoppers browse while holding their spot.",
        image: "/media/industries/retail/poster.webp",
        alt: "A warm-lit clothing boutique with hanging racks, pendant lamps, and a customer browsing in the mirror",
        objectPosition: "50% 45%",
        motif: { label: "Queue", value: "C-17 · 15m", detail: "Keep browsing nearby" },
      },
      {
        benefit: "Blend booked fittings & walk-ins into one fair counter list.",
        image: "/media/industries/retail/scene-1.webp",
        alt: "Shoppers browsing apparel racks inside a bright modern clothing boutique",
        objectPosition: "50% 35%",
        motif: { label: "Desk 2", value: "Next up", detail: "WhatsApp alert sent" },
      },
      {
        benefit: "Days-later pickups open automatically on collection day.",
        image: "/media/industries/retail/scene-2.webp",
        alt: "Modern curved white office reception desk with green accent wall and lounge chairs",
        objectPosition: "50% 40%",
        motif: { label: "Pickup", value: "Ready today", detail: "Day 5 auto-alert" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "3 in 5",
      label: "consumers have left a line before their turn.",
      source: "Waitwhile 2024",
      url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
    },
    {
      stat: "54%",
      label: "say they wait longer in a virtual queue.",
      source: "Waitwhile 2024",
      url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
    },
    {
      stat: "47%",
      label: "won't choose a local shop with under 20 reviews.",
      source: "BrightLocal",
      url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    },
  ],
  jobsHead: {
    title: "Built for calm counters and repeat pickups",
    lede: "Keep doorways open, desks informed, and multi-trip collections effortless.",
  },
  serviceJourneys: {
    title: "Different visits. Seamless multi-trip tracking.",
    lede: "A quick pickup skips the consulting room. An optometry exam opens a collection step 5 days later. Document offices pre-check paperwork before Desk 2.",
    services: [
      {
        name: "Optometry + Pickup",
        subtitle: "Consultation, frame fitting, payment and a follow-up step days later.",
        ticket: "C-17",
        stages: [
          { name: "Check-In", kind: "arrive", who: "Door QR", phoneAlert: "Ticket C-17 (~15 min). Browse frames while we call your room." },
          { name: "Eye Test", kind: "service", who: "Optometrist", phoneAlert: "Please step into Consulting Room 1." },
          { name: "Frames & Payment", kind: "pay", who: "Dispenser", phoneAlert: "Order confirmed! We'll message you when lenses are ready." },
          { name: "Collection (Day 5)", kind: "collect", who: "Counter", phoneAlert: "Your glasses are ready! Tap to confirm pickup time." },
        ],
      },
      {
        name: "Boutique Walk-In",
        subtitle: "Browse-while-waiting fitting room or styling consultation.",
        ticket: "S-09",
        stages: [
          { name: "Door QR", kind: "arrive", who: "Shopper Phone", phoneAlert: "You're S-09 (~12 min wait). Keep browsing the floor!" },
          { name: "Fitting / Styling", kind: "service", who: "Associate", phoneAlert: "Fitting Room 2 is ready for S-09." },
          { name: "Checkout", kind: "pay", who: "Counter", phoneAlert: "Thanks for shopping with us — receipt sent." },
        ],
      },
      {
        name: "Document Consultation",
        subtitle: "Notary, visa, or professional office visit with pre-checked forms.",
        ticket: "D-31",
        stages: [
          { name: "Form & Checklist", kind: "form", who: "Web / WhatsApp", phoneAlert: "Booked Tue 10:00. Please bring original ID and signed form." },
          { name: "Case Officer", kind: "service", who: "Desk 2", phoneAlert: "Please come to Desk 2 with ticket D-31." },
          { name: "Collection Ready", kind: "collect", who: "Front Desk", phoneAlert: "Processed documents are ready for pickup at reception." },
        ],
      },
    ],
  },
  hero: {
    lines: ["Browse, don't stand.", "One fair line.", "Ready-day pickups."],
    lede: "Customers hold a place from a QR poster and keep browsing your store. Front desk runs flow on Service Desk while associates, optometrists and case officers work cleanly from My Desk.",
    note: "Runs on any tablet or smart TV. Zero ticket dispensers or kiosks.",
    motif: { label: "Desk 2 · Next up", value: "C-17", detail: "WhatsApp sent · 15 min" },
    poster: "/media/industries/retail/poster.webp",
    objectPosition: "56% 50%",
    alt: "A warm-lit clothing boutique with hanging racks, pendant lamps, and a customer browsing in the mirror",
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
  desks: {
    title: "Two dashboards. Front desk & specialists synced.",
    lede: "Receptionists and store leads run traffic from the Service Desk. Associates, optometrists, notaries and consultants see their own queue and paperwork inside My Desk.",
    serviceDesk: {
      badge: "Service Desk · Front Counter",
      title: "QR walk-ins, bookings & multi-trip pickups",
      roles: ["Receptionists", "Store Leads", "Branch Supervisors"],
      summary: "Keep doorways uncluttered so passers-by actually step inside. Blend scheduled consultations with door walk-ins and trigger ready-for-collection alerts days later.",
      features: [
        "QR door poster lets shoppers browse instead of leaving the line",
        "One-tap check-in for visitors without smartphones",
        "Automatic collection-day steps for glasses, alterations, or documents",
        "Peak-hour traffic reports and Google Business Profile review invites",
      ],
    },
    myDesk: {
      badge: "My Desk · Specialists & Staff",
      title: "Personal queue, inquiry notes & handoffs",
      roles: ["Sales Associates", "Optometrists", "Case Officers", "Consultants"],
      summary: "Each staff member logs in to My Desk to see only the customers assigned to their room or counter — with form answers and past purchases already attached.",
      features: [
        "Individual desk queue blended with today's booked consultations",
        "Pre-visit document or prescription forms right beside the ticket",
        "Multi-trip visit history linking consultation, payment & pickup",
        "Internal team ping for smooth handoffs between desks and stockroom",
      ],
    },
  },
  moats: {
    title: "Turn waiting shoppers into loyal repeat buyers.",
    lede: "Combine virtual queuing, per-location booking, WhatsApp AI, and smart Google reviews in one affordable tool.",
    items: [
      {
        icon: "whatsapp",
        stat: "24/7 answers",
        title: "WhatsApp AI Assistant",
        body: "Shoppers book fittings or office consultations, check live queue position, track pickup readiness, and pay deposits on WhatsApp.",
      },
      {
        icon: "booking",
        stat: "Per store/office",
        title: "Custom Booking Pages",
        body: "Share a branded booking link for each storefront or branch with hours, service types, and automated reminders.",
      },
      {
        icon: "tv",
        stat: "Existing TV",
        title: "AI TV Queue Display",
        body: "Call ticket numbers cleanly to Desk 2 or Consultation Room 1 using any smart TV browser and optional voice chime.",
      },
      {
        icon: "reviews",
        stat: "47% check 20+",
        title: "Smart Google Reviews",
        body: "Invite customers who enjoyed a smooth, fast visit to leave a Google Business Profile review automatically.",
      },
    ],
  },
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
  vsLegacy: {
    title: "Skip ticket dispensers and single-purpose apps.",
    lede: "Legacy \u201ctake-a-number\u201d kiosks trap customers in a cramped line and ignore bookings, collections, and follow-up reviews.",
    legacyTitle: "Paper dispensers & legacy queue systems",
    legacyPoints: [
      "Costly floor kiosks & paper rolls that clutter calm stores or offices",
      "Customers trapped standing by the desk — 3 in 5 abandon unmanaged lines",
      "Separate software for bookings, walk-ins, SMS alerts & pickup calls",
      "Zero multi-trip journey support for days-later collections or documents",
      "No WhatsApp AI assistant, staff My Desk, or smart GBP reviews",
    ],
    qmovaPoints: [
      "Door QR poster + existing tablet & TV — shoppers browse while waiting",
      "Unified line blending booked consultations and spontaneous walk-ins",
      "Multi-day collection steps notify customers automatically when ready",
      "Service Desk for reception + role-based My Desk for every desk/specialist",
      "WhatsApp AI + Email + Push, AI setup & GBP smart reviews included",
    ],
  },
  estimators: [
    {
      title: "What walks past your door?",
      formula: "walkAways",
      fields: walkAwayFields({
        walkInsLabel: "Walk-in customers",
        spendLabel: "Average sale or fee",
        examples: [60, 1, 350, 6],
      }),
      benchmarks: [B.leftLine, B.localReviews],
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
    { old: "\u201cTake a number\u201d dispenser", with: "QR phone line + AI TV display" },
    { old: "Separate booking & queue tools", with: "One Service Desk + booking page" },
    { old: "\u201cIs my order ready?\u201d calls", with: "WhatsApp AI + collection-day alerts" },
    { old: "Lost desk handoff notes", with: "My Desk with forms & visit history" },
    { old: "Manually asking for reviews", with: "GBP smart review invitations" },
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
