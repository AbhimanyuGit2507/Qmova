import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { FEE_ANSWER, missedVisitFields } from "./shared";

const salons: IndustryPack = {
  slug: "salons",
  navName: "Salons, Barbers & Spas",
  card: "/media/industries/salons/card.webp",
  gallery: {
    title: "Spaces worth returning to",
    lede: "Your brand on every screen, matching the care behind every chair.",
    slides: [
      {
        src: "/media/industries/salons/scene-1.webp",
        alt: "Modern monochrome hair salon interior with styling stations and mirrors",
        label: "Styling Floor",
        caption: "Clients pick their stylist and time from your own link — zero marketplace fees.",
      },
      {
        src: "/media/industries/salons/scene-2.webp",
        alt: "Folded white spa towels beside a warm flickering candle lantern and wash basin",
        label: "Treatment & Spa",
        caption: "Multi-step treatments hand off smoothly from consultation to processing to finish.",
      },
      {
        src: "/media/industries/salons/scene-3.webp",
        alt: "Warm brick-walled barbershop featuring copper and black leather styling chairs",
        label: "Walk-In Barbers",
        caption: "Saturday walk-ins scan at the door and wait nearby until their chair opens.",
      },
    ],
  },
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
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Salons, Barbers & Spas",
    headline: ["Fill every chair.", "Zero marketplace cut."],
    accent: "Booked on WhatsApp.",
    subline: "",
    note: "Your client list, branding and booking link stay 100% yours.",
    slides: [
      {
        benefit: "24/7 online & WhatsApp bookings with stylist choice.",
        image: "/media/industries/salons/poster.webp",
        alt: "A row of emerald leather and chrome barber chairs inside a wood-paneled barbershop",
        objectPosition: "50% 45%",
        motif: { label: "Booked", value: "Sat 14:30", detail: "Colour & cut · Thandi" },
      },
      {
        benefit: "Deposits protect long sessions from Saturday no-shows.",
        image: "/media/industries/salons/scene-1.webp",
        alt: "Modern monochrome hair salon interior with styling stations and mirrors",
        objectPosition: "50% 40%",
        motif: { label: "Deposit paid", value: "S-23", detail: "Waitlist auto-fills cancels" },
      },
      {
        benefit: "Walk-ins grab coffee until their phone calls them back.",
        image: "/media/industries/salons/scene-2.webp",
        alt: "Folded white spa towels beside a warm flickering candle lantern and wash basin",
        objectPosition: "50% 45%",
        motif: { label: "Live ETA", value: "2 ahead · 25 min", detail: "Chair 3 · Ready soon" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "21.2%",
      label: "barbershop no-shows vs 3.8% across salons.",
      source: "Fresha data",
      url: "https://professionalbeauty.co.uk/beauty-pros-lost-26m-to-no-shows-this-summer",
    },
    {
      stat: "65%",
      label: "prefer booking an appointment to waiting in line.",
      source: "Waitwhile",
      url: "https://waitwhile.com/resources/state-of-waiting-in-line-consumer-survey-report-2025/",
    },
    {
      stat: "47%",
      label: "won't book a local business with under 20 reviews.",
      source: "BrightLocal",
      url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    },
  ],
  jobsHead: {
    title: "Built for busy chairs and calm studios",
    lede: "Own your link, protect high-ticket bookings, and turn every walk-in into a loyal repeat client.",
  },
  serviceJourneys: {
    title: "Different services. Different chair flows.",
    lede: "A two-hour colour needs a consultation, timer and deposit. An express cut walks straight to the chair. Each booking follows only its own steps.",
    services: [
      {
        name: "Colour & Cut",
        subtitle: "Multi-step appointment with deposit, consultation and processing stage.",
        ticket: "S-23",
        stages: [
          { name: "Deposit & Booking", kind: "pay", who: "WhatsApp / Web", phoneAlert: "Booked Sat 14:30 with Thandi. Deposit received — free reschedule up to 24h before." },
          { name: "Consultation", kind: "form", who: "Stylist", phoneAlert: "Checked in! Share your reference shade notes before Chair 3 opens." },
          { name: "Treatment & Processing", kind: "wait", who: "Waiting period", phoneAlert: "Colour applied — chair paused while it develops. We'll notify you when ready for finish." },
          { name: "Finish & Balance", kind: "pay", who: "Front desk", phoneAlert: "All done! Balance link and receipt sent — plus a quick Google review invite." },
        ],
      },
      {
        name: "Express Walk-In Cut",
        subtitle: "No deposit or forms — mirror QR check-in straight to the next open barber.",
        ticket: "B-14",
        stages: [
          { name: "Door QR Check-In", kind: "arrive", who: "Mirror / Door QR", phoneAlert: "You're B-14 (~20 min wait). Grab coffee nearby — we'll ping you before your turn." },
          { name: "In the Chair", kind: "service", who: "Barber 2", phoneAlert: "Head back in — Barber 2 is ready for B-14 now." },
          { name: "Checkout", kind: "pay", who: "Counter", phoneAlert: "Thanks for visiting! Digital receipt sent." },
        ],
      },
      {
        name: "Spa Treatment",
        subtitle: "Private room prep, intake form and quiet checkout.",
        ticket: "T-08",
        stages: [
          { name: "Pre-Visit Intake", kind: "form", who: "Phone", phoneAlert: "Please note allergies or pressure preferences before arriving." },
          { name: "Room Prep", kind: "wait", who: "Therapist", phoneAlert: "Suite 2 is being prepared — we'll message you when ready." },
          { name: "Treatment", kind: "service", who: "Suite 2", phoneAlert: "Please head quietly to Suite 2." },
          { name: "Checkout & Rebook", kind: "pay", who: "Reception", phoneAlert: "Receipt attached. Tap to book next month directly with no commission." },
        ],
      },
    ],
  },
  hero: {
    lines: ["Full Saturdays.", "Zero marketplace cut.", "Booked on WhatsApp."],
    lede: "Your own commission-free booking page per location, deposits on high-value services, a Service Desk for front desk, and a clean My Desk for every stylist, barber, and therapist.",
    note: "Zero marketplace cuts. Your client list and WhatsApp stay yours.",
    motif: { label: "Chair 3 · 14:30", value: "Colour & cut", detail: "Deposit paid · Thandi" },
    poster: "/media/industries/salons/poster.webp",
    objectPosition: "56% 50%",
    alt: "A row of emerald leather and chrome barber chairs inside a wood-paneled barbershop",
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
  desks: {
    title: "Two dashboards. Every chair in sync.",
    lede: "Reception runs bookings, walk-ins and checkout from the Service Desk. Stylists, barbers and therapists run their own day cleanly from My Desk.",
    serviceDesk: {
      badge: "Service Desk · Reception",
      title: "Bookings, walk-in door queue & checkout",
      roles: ["Front Desk", "Studio Manager", "Salon Owner"],
      summary: "Keep Saturday walk-ins flowing alongside booked colour sessions, collect balances smoothly, and turn finished visits into Google reviews automatically.",
      features: [
        "Unified board mixing booked appointments and mirror-QR walk-ins",
        "Automated deposits and cancellation rules per service type",
        "In-app inbox combining WhatsApp chats, waitlist offers & reminders",
        "Balance checkout, tax receipts, and smart Google review invitations",
      ],
    },
    myDesk: {
      badge: "My Desk · On the Floor",
      title: "Your chair, client history & next tap",
      roles: ["Stylists", "Barbers", "Colourists", "Spa Therapists"],
      summary: "Every stylist logs in to My Desk to see only their upcoming clients, consultation notes, waiting-period steps, and walk-ins waiting specifically for them.",
      features: [
        "Personal chair schedule with breaks and buffer times respected",
        "Past visit history, hair/skin notes & custom consultation forms",
        "One-tap start, processing pause, and ready-for-checkout handoffs",
        "Internal team ping when colour finishes or a room needs turning over",
      ],
    },
  },
  moats: {
    title: "Everything marketplaces lock behind commissions.",
    lede: "Own your booking link, your WhatsApp channel, your staff desks, and your Google reputation — for one predictable monthly plan.",
    items: [
      {
        icon: "whatsapp",
        stat: "24/7 booking",
        title: "WhatsApp AI Assistant",
        body: "Clients message at 10pm, check live stylist slots, book their chair, receive deposit links, and check wait times automatically.",
      },
      {
        icon: "booking",
        stat: "Per location",
        title: "Custom Booking Page",
        body: "Your brand, logo, stylists, services and hours — ready for your Instagram bio with zero marketplace competitors beside you.",
      },
      {
        icon: "reviews",
        stat: "47% check 20+",
        title: "Google Business Reviews",
        body: "Automatically invite happy, on-time clients to leave a Google review right after checkout so you outrank nearby salons.",
      },
      {
        icon: "copilot",
        stat: "Zero hardware",
        title: "AI Setup & TV Board",
        body: "Launch from the Beauty & Wellness template with AI Copilot and call Saturday walk-ins cleanly on any tablet or screen.",
      },
    ],
  },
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
  vsLegacy: {
    title: "Keep your clients. Skip marketplace taxes.",
    lede: "Directory marketplaces put rival salons next to your name and charge per-client fees. Legacy queue hardware costs thousands and ignores bookings.",
    legacyTitle: "Marketplace apps & legacy queue tools",
    legacyPoints: [
      "Marketplace commissions eat into every new client you win",
      "Your link sits beside competing salons running discounts",
      "No built-in WhatsApp AI assistant for late-night DM bookings",
      "Separate tools for online bookings, walk-in queue & review follow-ups",
      "Clunky ticket printers that feel out of place in a calm studio",
    ],
    qmovaPoints: [
      "Zero commission on bookings — your own branded link per location",
      "24/7 WhatsApp AI booking, check-in, reminders & deposit links",
      "Service Desk for reception + personal My Desk for every stylist",
      "QR door walk-in list where clients grab coffee until called back",
      "Google Business Profile smart reviews, receipts & chat built in",
    ],
  },
  estimators: [
    {
      title: "What does an empty chair cost?",
      formula: "missedVisits",
      fields: missedVisitFields({
        bookingsLabel: "Bookings",
        valueLabel: "Average booking value",
        examples: [80, 1, 400],
      }),
      benchmarks: [B.salonNoShow, B.localReviews],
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
    { old: "Paper diary & late-night DMs", with: "Custom booking page + WhatsApp AI" },
    { old: "Commission marketplace app", with: "Your own zero-commission link" },
    { old: "Walk-in waiting arguments", with: "Mirror QR queue + live phone ETA" },
    { old: "No-show income gaps", with: "Deposits + automatic waitlist offers" },
    { old: "Shouting across the floor", with: "My Desk + team comms pings" },
    { old: "Manual review chasing", with: "GBP smart review invitations" },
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
