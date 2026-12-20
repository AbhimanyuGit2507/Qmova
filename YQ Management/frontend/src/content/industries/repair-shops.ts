import type { IndustryPack } from "./types";
import { B } from "./benchmarks";

const repairShops: IndustryPack = {
  slug: "repair-shops",
  navName: "Auto Service & Tech Repair",
  card: "/media/industries/repair-shops/card.webp",
  gallery: {
    title: "Clear bays, quiet phone",
    lede: "Every job moves visibly from drop-off to paid collection without status calls.",
    slides: [
      {
        src: "/media/industries/repair-shops/scene-1.webp",
        alt: "Vehicle raised on a hydraulic lift inside a busy auto repair garage",
        label: "Service Bay",
        caption: "Technicians tap start and done; customers get automatic WhatsApp progress notes.",
      },
      {
        src: "/media/industries/repair-shops/scene-2.webp",
        alt: "Modern automotive service workshop with vehicles parked in parallel bays",
        label: "Multi-Bay Floor",
        caption: "Send quotes and approval prompts inside one shared inbox before work begins.",
      },
      {
        src: "/media/industries/repair-shops/scene-3.webp",
        alt: "Silver car with its hood open during diagnostic inspection in a repair shop",
        label: "Paid Before Pick-Up",
        caption: "Attach a payment link to the ready message so keys leave the same afternoon.",
      },
    ],
  },
  noun: { customer: "customer", customers: "customers", visit: "job", staff: "technicians" },
  seo: {
    title: "Workshop job status updates and booking by WhatsApp | Qmova",
    description:
      "Drop-off slots, clear job stages, a WhatsApp message at each one and a payment link when the car or device is ready.",
    keywords: [
      "auto repair shop software",
      "workshop job status updates",
      "car service booking system",
      "phone repair queue",
      "vehicle ready for collection message",
    ],
  },
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Auto Service & Tech Repair",
    headline: ["Kill status calls.", "Quotes on WhatsApp."],
    accent: "Paid before pick-up.",
    subline: "",
    note: "Works beside your existing DMS or invoicing software. Zero per-bay add-ons.",
    slides: [
      {
        benefit: "Automatic WhatsApp updates at every single job stage.",
        image: "/media/industries/repair-shops/poster.webp",
        alt: "A mechanic in coveralls inspecting an open car engine bay inside an auto repair workshop",
        objectPosition: "52% 35%",
        motif: { label: "Bay 2", value: "Job 2231", detail: "WhatsApp update sent" },
      },
      {
        benefit: "Send quotes & get customer approvals without phone tag.",
        image: "/media/industries/repair-shops/scene-1.webp",
        alt: "Vehicle raised on a hydraulic lift inside a busy auto repair garage",
        objectPosition: "50% 40%",
        motif: { label: "Quote", value: "Approved", detail: "Via WhatsApp reply" },
      },
      {
        benefit: "Attach a payment link so cars leave the day they finish.",
        image: "/media/industries/repair-shops/scene-2.webp",
        alt: "Modern automotive service workshop with vehicles parked in parallel bays",
        objectPosition: "50% 45%",
        motif: { label: "Pickup", value: "Ready · Paid", detail: "Keys waiting at desk" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "68%",
      label: "of service customers prefer text updates to calls (16%).",
      source: "J.D. Power 2024",
      url: "https://www.jdpower.com/business/press-releases/2024-us-customer-service-index-csi-study",
    },
    {
      stat: "97%",
      label: "read online reviews before picking a local workshop.",
      source: "BrightLocal",
      url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    },
    {
      stat: "Day 1",
      label: "live from the Automotive template — beside your DMS.",
      source: "See features",
      url: "/features",
    },
  ],
  jobsHead: {
    title: "Built for quiet phones and full bays",
    lede: "Keep every advisor, mechanic, and customer on the same page from drop-off to paid pickup.",
  },
  serviceJourneys: {
    title: "Every repair job tracks its own real stages.",
    lede: "Major services need diagnosis and quote approval. Tyre swaps skip straight to the bay. Phone repairs flow bench-to-pickup. Every stage pings the customer.",
    services: [
      {
        name: "Full Service & Quote",
        subtitle: "Multi-stage vehicle job with inspection, WhatsApp approval and pay-by-link.",
        ticket: "Job 2231",
        stages: [
          { name: "Drop-Off & Intake", kind: "arrive", who: "Service Advisor", phoneAlert: "Vehicle checked in (Job 2231). We'll send the inspection quote shortly." },
          { name: "Diagnosis & Quote", kind: "form", who: "Bay 2 Tech", phoneAlert: "Quote ready: service + front pads. Reply on WhatsApp — your advisor approves and moves the job to the bay." },
          { name: "In Workshop", kind: "service", who: "Bay 2", phoneAlert: "Approved! Work has started on your vehicle." },
          { name: "Quality Check", kind: "scan", who: "Foreman", phoneAlert: "Final road & safety check underway." },
          { name: "Ready & Payment", kind: "pay", who: "Front Desk", phoneAlert: "Ready for collection! Pay online via this link to skip the counter." },
        ],
      },
      {
        name: "Quick Tyre / Battery",
        subtitle: "Fast-lane express service with waiting lounge TV updates.",
        ticket: "Q-42",
        stages: [
          { name: "Express Check-In", kind: "arrive", who: "Door QR", phoneAlert: "Ticket Q-42 · Bay 4 next (~20 min)." },
          { name: "Bay Service", kind: "service", who: "Bay 4", phoneAlert: "Your car is on the lift in Bay 4." },
          { name: "Paid & Done", kind: "pay", who: "Counter", phoneAlert: "All set! Keys ready at the front desk." },
        ],
      },
      {
        name: "Phone / Laptop Repair",
        subtitle: "Bench ticket intake, parts wait, testing and collection message.",
        ticket: "R-119",
        stages: [
          { name: "Bench Intake", kind: "form", who: "Counter", phoneAlert: "Device logged (R-119) — diagnostic underway." },
          { name: "Parts & Repair", kind: "wait", who: "Bench 1", phoneAlert: "Screen in stock — replacement starts today." },
          { name: "Ready for Pickup", kind: "collect", who: "Counter", phoneAlert: "Tested & ready! Bring your ticket code to collect." },
        ],
      },
    ],
  },
  hero: {
    lines: ["Kill status calls.", "Quotes on WhatsApp.", "Paid before pick-up."],
    lede: "Service advisors run drop-offs and approvals from the Service Desk. Mechanics tap stage progress on My Desk — firing automatic WhatsApp updates and a payment link when the bay finishes.",
    note: "68% of service customers prefer text updates to phone calls (J.D. Power).",
    motif: { label: "Job 2231 · Bay 2", value: "Ready · Paid", detail: "WhatsApp sent · 15:10" },
    poster: "/media/industries/repair-shops/poster.webp",
    objectPosition: "58% 45%",
    alt: "A mechanic in coveralls inspecting an open car engine bay inside an auto repair workshop",
  },
  day: [
    {
      time: "08:00",
      before: "Six drop-offs arrive together.",
      after: "They booked a drop-off slot. Walk-ins join the line from the door.",
    },
    {
      time: "11:30",
      before: "A job waits because nobody can reach the customer about the quote.",
      after: "The customer was messaged at the quote stage and replied on WhatsApp. The advisor marks it approved and the job moves on.",
    },
    {
      time: "16:00",
      before: "Finished cars sit in the yard.",
      after: "\u201cReady for collection\u201d went out with a payment link.",
    },
  ],
  journey: [
    { name: "Drop-off and inspection", kind: "arrive", who: "Service advisor" },
    { name: "Diagnosis and quote", kind: "form", who: "Technician" },
    { name: "In the workshop", kind: "service", who: "Bay 2" },
    { name: "Quality check", kind: "scan", who: "Foreman" },
    { name: "Collection and payment", kind: "pay", who: "Front desk" },
  ],
  desks: {
    title: "Two dashboards. Advisors & mechanics in sync.",
    lede: "Service advisors run customer approvals, billing and reviews from the Service Desk. Mechanics and technicians tap simple stage cards from My Desk.",
    serviceDesk: {
      badge: "Service Desk · Front Counter",
      title: "Drop-offs, quote approvals & payment links",
      roles: ["Service Advisors", "Reception", "Workshop Manager"],
      summary: "Keep the phone quiet while keeping every bay profitable. Send quotes, track approvals in one shared inbox, and collect payment before handing over the keys.",
      features: [
        "Drop-off booking slots blended smoothly with walk-in diagnostics",
        "Shared WhatsApp inbox for quote approvals, ETAs & follow-ups",
        "Attach payment links directly to the \u201cready for collection\u201d message",
        "Smart Google Business Profile review invites after smooth handovers",
      ],
    },
    myDesk: {
      badge: "My Desk · Workshop Floor",
      title: "Your bay, job stages & zero phone tag",
      roles: ["Mechanics", "Diagnostic Techs", "Foremen", "Parts Desk"],
      summary: "No complex DMS training on the workshop floor. Technicians open My Desk on a bay tablet or phone, read intake notes, and tap when work moves forward.",
      features: [
        "Assigned bay queue: Diagnose → Quote → Repair → QC → Ready",
        "Customer drop-off notes, symptom forms & past repair history",
        "Stage tap automatically notifies the customer on WhatsApp/Email/Push",
        "Direct Team Comms ping to parts desk or advisor without leaving the lift",
      ],
    },
  },
  moats: {
    title: "Modern customer updates without replacing your DMS.",
    lede: "Runs beside your invoicing and workshop software to eliminate phone tag, speed approvals, and win 5-star local reviews.",
    items: [
      {
        icon: "whatsapp",
        stat: "68% prefer text",
        title: "WhatsApp AI Status Bot",
        body: "Customers ask \u201cstatus of my car?\u201d on WhatsApp and get live multi-stage progress, drop-off booking, or a payment link 24/7.",
      },
      {
        icon: "reviews",
        stat: "More 5★ CSI",
        title: "Smart Google Reviews",
        body: "Automatically request a Google Business Profile review after timely collections so drivers trust your shop first.",
      },
      {
        icon: "tv",
        stat: "Zero hardware",
        title: "Waiting Lounge Display",
        body: "Show quick-service job numbers (tyres, batteries, diagnostics) on any TV with optional voice callouts.",
      },
      {
        icon: "copilot",
        stat: "Works day 1",
        title: "AI Setup for Your Bays",
        body: "Describe your workshop or phone-repair benches and AI Copilot builds every stage, form and message template.",
      },
    ],
  },
  jobs: [
    {
      title: "A stage board everyone can read.",
      body: "Every job sits at one stage, and the board shows them all. Technicians tap start and done on the job in front of them.",
      picture: "jobcard",
      points: ["Rename the stages to match your floor", "Bays or benches as separate lists", "Notes on each job"],
    },
    {
      title: "Messages that replace phone calls.",
      body: "The customer gets a WhatsApp message at each stage, where they already are. When they reply, it lands in one shared inbox.",
      picture: "chat",
      points: ["A message at the quote, in the workshop, and when it's ready", "One inbox for the whole team", "The cheaper channel first when the customer is watching the live page"],
    },
    {
      title: "Paid before pick-up.",
      body: "Send a payment link with the \u201cready\u201d message, or record cash, card machine or EFT at the counter.",
      picture: "payment",
      points: ["Payment link by WhatsApp", "Tax invoice with your number", "Refunds from the same screen"],
    },
  ],
  vsLegacy: {
    title: "End phone tag without an enterprise DMS price tag.",
    lede: "Traditional dealer suites charge hefty per-bay add-ons for text updates, while clipboards and whiteboards trap advisors in endless callback loops.",
    legacyTitle: "Whiteboards & bloated DMS add-ons",
    legacyPoints: [
      "Advisors spend hours a day answering \u201cis my car ready yet?\u201d calls",
      "Voicemail tag stalls quote approvals while lifts sit idle",
      "Paid-up add-on modules just for SMS updates or online booking",
      "No technician-friendly My Desk or instant parts/advisor chat",
      "Cars sit in the yard overnight waiting for manual payment calls",
    ],
    qmovaPoints: [
      "Automatic WhatsApp + Email + Push updates at every single job stage",
      "24/7 WhatsApp AI assistant answers live job-status & booking questions",
      "Payment link sent with \u201cready\u201d alert — paid before keys leave the desk",
      "Service Desk for advisors + simple tap-to-advance My Desk for mechanics",
      "Custom drop-off booking page per shop + GBP smart reviews included",
    ],
  },
  estimators: [
    {
      title: "What do status calls cost you?",
      formula: "phoneTime",
      fields: [
        { key: "callsPerDay", label: "\u201cIs it ready?\u201d calls", unit: "a day", example: 15, min: 1, max: 1000 },
        { key: "minutesEach", label: "Minutes each, including finding the job", unit: "min", example: 4, min: 1, max: 60 },
        { key: "hourlyCost", label: "Hourly cost of the person answering", money: true, example: 120, min: 1, max: 100000 },
        { key: "daysPerWeek", label: "Days open", unit: "a week", example: 6, min: 1, max: 7 },
      ],
      benchmarks: [B.serviceText, B.localReviews],
    },
  ],
  statement: "By four o'clock I've had eleven calls asking if the car is ready.",
  objections: [
    {
      q: "Does it replace my workshop software?",
      a: "No. It handles the customer's side: booking, status, messages and payment.",
    },
    {
      q: "Will my technicians use it?",
      a: "Yes, because there is little to use. They tap start and done on the job in front of them.",
    },
    {
      q: "Do customers actually read the messages?",
      a: "They arrive on WhatsApp, where customers already are. A published US study found most service customers prefer text updates to calls.",
    },
    {
      q: "Can I take payment before collection?",
      a: "Yes, by link, or record cash, card machine or EFT at the counter.",
    },
    { q: "Phone and laptop repairs too?", a: "Yes. The stages are yours to rename." },
  ],
  replaces: [
    { old: "Shop whiteboard", with: "Live Service Desk + My Desk stages" },
    { old: "15+ daily status calls", with: "WhatsApp AI updates at each stage" },
    { old: "Voicemail quote chasing", with: "One shared WhatsApp approval inbox" },
    { old: "Chasing payment at pickup", with: "Pay-by-link before collection" },
    { old: "Paper booking diary", with: "Per-location drop-off booking page" },
    { old: "Missed customer reviews", with: "Automated GBP smart invites" },
  ],
  start: {
    template: "Automotive & Mechanical",
    steps: [
      "Rename the stages to match your floor.",
      "Add your bays or benches.",
      "Send your first job update.",
    ],
  },
  plan: { tier: "growth", why: "One workshop with WhatsApp updates at every stage." },
  finalCta: { title: "Let the phone go quiet." },
  demo: {
    business: "Northside Motors",
    service: "Major service, Polo",
    staff: "Bay 2",
    customer: "J. van Wyk",
    ticket: "Job 2231",
    point: "Front desk",
    wait: "Ready 15:10",
    ahead: 0,
    deposit: "R3 480",
    rows: [
      { id: "2228", who: "Diagnosis", note: "Bay 1" },
      { id: "2229", who: "In the workshop", note: "Bay 3" },
      { id: "2230", who: "Quality check", note: "Foreman" },
      { id: "2231", who: "Ready", note: "Paid" },
    ],
    chat: [
      { from: "business", text: "Your Polo is in for diagnosis. We'll message you with the quote." },
      { from: "business", text: "Quote: R3 480 for the service and front pads. Shall we go ahead?" },
      { from: "customer", text: "Yes please" },
      { from: "system", text: "Approved by advisor" },
      { from: "business", text: "Ready for collection. Pay here to skip the counter." },
    ],
    timeline: ["Drop-off booked for 08:00", "Quote sent on WhatsApp", "Approved, work started", "Quality check", "Payment link paid", "Keys collected"],
  },
};

export default repairShops;
