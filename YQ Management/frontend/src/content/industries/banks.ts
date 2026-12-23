import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const banks: IndustryPack = {
  slug: "banks",
  navName: "Banks & Service Counters",
  card: "/media/industries/banks/card.webp",
  gallery: {
    title: "Order across every counter",
    lede: "Start with one branch with clear routing and wait-time reports.",
    slides: [
      {
        src: "/media/industries/banks/scene-1.webp",
        alt: "Grand marble banking hall corridor with arched ceiling and chandeliers",
        label: "Branch Hall",
        caption: "Customers pick their service first so nobody waits for the wrong desk.",
      },
      {
        src: "/media/industries/banks/scene-2.webp",
        alt: "Two suited financial advisors reviewing client documents across a modern branch desk",
        label: "Private Advisory",
        caption: "Staff see only the branches you give them.",
      },
      {
        src: "/media/industries/banks/scene-3.webp",
        alt: "Warm-lit bank safe deposit boxes inside a classic vault room",
        label: "Scheduled Access",
        caption: "Book vault visits and document reviews with automatic reminders and checklists.",
      },
    ],
  },
  noun: { customer: "customer", customers: "customers", visit: "visit", staff: "tellers" },
  seo: {
    title: "Branch queue management without kiosks | Qmova",
    description:
      "Customers take a place from their phone or at the desk, are sent to the right counter, and are called by number. Wait and service times for every service.",
    keywords: [
      "bank queue management system",
      "branch queue management",
      "counter queue display",
      "ticket queue system without kiosk",
      "municipal service queue",
    ],
  },
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Banks & Service Counters",
    headline: ["Month-end lines,", "cut cleanly."],
    accent: "No kiosk to buy.",
    subline: "",
    note: "Start with one branch. Single sign-on is set up with us.",
    slides: [
      {
        benefit: "Route every visitor to the right counter before they sit.",
        image: "/media/industries/banks/poster.webp",
        alt: "A bank advisor reviewing documents with clients in a branch lounge with service desks behind them",
        objectPosition: "50% 35%",
        motif: { label: "Counter 3", value: "B-204", detail: "Accounts · Docs verified" },
      },
      {
        benefit: "Any TV with a browser calls the next number aloud.",
        image: "/media/industries/banks/scene-1.webp",
        alt: "Grand marble banking hall corridor with arched ceiling and chandeliers",
        objectPosition: "50% 45%",
        motif: { label: "TV Voice", value: "Now calling", detail: "Counter 3 · B-204" },
      },
      {
        benefit: "Live wait time, service time, cancellations & no-shows by branch.",
        image: "/media/industries/banks/scene-2.webp",
        alt: "Two suited financial advisors reviewing client documents across a modern branch desk",
        objectPosition: "50% 30%",
        motif: { label: "Branch SLA", value: "11 min avg", detail: "Across 6 counters" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "3 in 5",
      label: "US consumers surveyed have left a line before their turn.",
      source: "Waitwhile",
      url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
    },
    {
      stat: "54%",
      label: "of them would wait longer in a virtual queue.",
      source: "Waitwhile",
      url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
    },
    {
      stat: "65%",
      label: "of US consumers surveyed prefer an appointment to waiting in line.",
      source: "Waitwhile",
      url: "https://waitwhile.com/resources/state-of-waiting-in-line-consumer-survey-report-2025/",
    },
  ],
  jobsHead: {
    title: "Built for busy branches",
    lede: "The right counter, the right documents, and a record of every wait.",
  },
  serviceJourneys: {
    title: "Different services. Exact counter routing.",
    lede: "A cash deposit goes straight to Teller 1. Account opening collects IDs before calling Counter 3. Loan advisory books ahead with assessment handoffs.",
    services: [
      {
        name: "Account Opening",
        subtitle: "Pre-visit document check, advisor counter, manager approval and card pickup.",
        ticket: "B-204",
        stages: [
          { name: "Service & ID Check", kind: "form", who: "Door QR / Greeter", phoneAlert: "Ticket B-204 issued (~14 min). Please have your ID and proof of address ready." },
          { name: "Personal Banker", kind: "service", who: "Counter 3", phoneAlert: "Now calling B-204 to Counter 3." },
          { name: "Compliance Sign-Off", kind: "wait", who: "Back Office", phoneAlert: "Documents submitted for verification — we'll ping you shortly." },
          { name: "Card & Handover", kind: "collect", who: "Counter 3", phoneAlert: "Approved! Please collect your welcome pack at Counter 3." },
        ],
      },
      {
        name: "Quick Teller Service",
        subtitle: "Fast-track cash, deposit, or card replacement queue.",
        ticket: "T-088",
        stages: [
          { name: "Check-In", kind: "arrive", who: "Door QR / Tablet", phoneAlert: "You're T-088 for Teller Services · 2 ahead (~6 min)." },
          { name: "Teller Window", kind: "service", who: "Window 1", phoneAlert: "Please step up to Window 1 now." },
          { name: "Completed", kind: "leave", who: "Receipt", phoneAlert: "Visit complete — thank you for banking with us." },
        ],
      },
      {
        name: "Loan Advisory",
        subtitle: "Booked private consultation with a list of what to bring.",
        ticket: "L-12",
        stages: [
          { name: "Slot & Checklist", kind: "form", who: "Web / WhatsApp", phoneAlert: "Confirmed Thu 11:00. Please bring your bank statements." },
          { name: "Advisor Suite", kind: "service", who: "Suite B", phoneAlert: "Your advisor is ready in Suite B." },
          { name: "Assessment Stage", kind: "wait", who: "Credit Team", phoneAlert: "Application in review — we'll message you on WhatsApp with updates." },
        ],
      },
    ],
  },
  hero: {
    lines: ["Month-end lines,", "cut cleanly.", "No kiosk to buy."],
    lede: "Route customers to the right counter before they sit down. Branch managers oversee flow on the Service Desk while tellers and advisors serve efficiently from My Desk with AI voice TV callouts.",
    note: "Start with one branch. Staff see only the branches you give them.",
    motif: { label: "Now serving", value: "B-204", detail: "Counter 3 · Docs verified" },
    poster: "/media/industries/banks/poster.webp",
    objectPosition: "55% 42%",
    alt: "A bank advisor reviewing documents with clients in a branch lounge with service desks behind them",
  },
  day: [
    {
      time: "08:00",
      before: "A line outside before the doors open.",
      after: "People joined from the code on the door and can see their place.",
    },
    {
      time: "11:00",
      before: "Forty minutes of waiting ends in \u201cwrong queue\u201d or \u201cmissing document\u201d.",
      after: "They chose the service first and were told what to bring.",
    },
    {
      time: "16:30",
      before: "You know it was busy. You can't say where.",
      after: "Wait, service time and people who left, by service, by staff member and by hour.",
    },
  ],
  journey: [
    { name: "Arrive", kind: "arrive", who: "Door code or desk" },
    { name: "Identity check", kind: "form", who: "Front desk" },
    { name: "Advisor", kind: "service", who: "Counter" },
    { name: "Assessment", kind: "wait", who: "Back office" },
    { name: "Approval and signing", kind: "service", who: "Manager" },
    { name: "Collection", kind: "collect", who: "Counter" },
  ],
  desks: {
    title: "Two dashboards. Branch control & counter focus.",
    lede: "Branch managers and floor greeters orchestrate peaks from the Service Desk. Tellers, loan officers and personal bankers work cleanly inside My Desk.",
    serviceDesk: {
      badge: "Service Desk · Branch Control",
      title: "Routing, live SLA waits & walk-in intake",
      roles: ["Branch Managers", "Concierge / Greeters", "Ops Leads"],
      summary: "See where people are waiting, add customers without smartphones in seconds, and monitor wait and service times across every branch.",
      features: [
        "Pre-visit document checklists stop \u201cmissing ID\u201d wasted waits",
        "Skill-based routing and priority for appointments or accessibility",
        "Live wait time, service time, cancellations & no-shows by service and hour",
        "A roll-up across branches (Plus plan) and an audit log",
      ],
    },
    myDesk: {
      badge: "My Desk · Teller & Advisory",
      title: "Next qualified ticket & full context",
      roles: ["Tellers", "Personal Bankers", "Loan Advisors", "Compliance"],
      summary: "Counter staff log in to My Desk to see only tickets matched to their desk skills, with their form answers and visit history before calling the number.",
      features: [
        "One-click call triggers AI TV voice announcement to the right counter",
        "Customer service selection & pre-check form answers beside the ticket",
        "Seamless transfer to back-office assessment or branch manager signing",
        "Built-in Team Comms chat for quick approvals without leaving the window",
      ],
    },
  },
  moats: {
    title: "Branch queues without special hardware.",
    lede: "Virtual queuing, spoken calls and WhatsApp check-in on the screens you already have. Spoken calls and WhatsApp start at the Growth plan.",
    items: [
      {
        icon: "tv",
        stat: "Any TV",
        title: "AI TV Voice Callouts",
        body: "Turn any wall-mounted smart TV into an audible counter display announcing ticket numbers and windows clearly.",
      },
      {
        icon: "whatsapp",
        stat: "Join from anywhere",
        title: "WhatsApp AI Check-In",
        body: "Customers join remotely, check live wait times, book branch appointments, and receive document checklists on WhatsApp.",
      },
      {
        icon: "copilot",
        stat: "One branch first",
        title: "AI Copilot Branch Setup",
        body: "Configure services, counter rules, priority tiers and branch hours from a starting setup, then copy it to the next branch.",
      },
      {
        icon: "chat",
        stat: "Your roles",
        title: "Branch-Scoped Security",
        body: "Roles by branch, each organisation's data kept apart, single sign-on, and an audit log of who did what.",
      },
    ],
  },
  jobs: [
    {
      title: "The right counter the first time.",
      body: "Customers choose the service before they queue. Services, staff skills and priority rules send each ticket to a counter that can help.",
      picture: "counter",
      points: [
        "A form step asks for documents before the counter",
        "Priority for appointments or people who need it",
        "The screen calls each number aloud",
      ],
    },
    {
      title: "Numbers you can manage by.",
      body: "Wait time, service time and people who left before their turn, by service, by staff member and by hour, with a roll-up across branches.",
      picture: "analytics",
      points: ["Peak hours at a glance", "Branch against branch", "Exports for your own reports"],
    },
    {
      title: "Controls your security team will ask about.",
      body: "Single sign-on, roles scoped to branches, an audit log, and each organisation's data kept apart in the database.",
      picture: "security",
      points: ["OIDC and SAML single sign-on", "Staff see only their branch", "Event hooks from Plus, API access on Enterprise"],
    },
  ],
  vsLegacy: {
    title: "A ticket machine, or the phone in their hand.",
    lede: "A kiosk gives people a number. A phone also tells them how long, where to go, and what to bring.",
    legacyTitle: "A ticket kiosk",
    legacyPoints: [
      "A machine to buy and maintain in every branch",
      "An installer to book for each site",
      "A paper number that can't show how long is left",
      "Changing a service means changing the machine",
      "Separate tools for branch appointments, virtual walk-ins & staff chat",
    ],
    qmovaPoints: [
      "A tablet, a QR poster at the door and any TV with a browser",
      "Start with one branch and copy the setup to the next",
      "Alerts by email and phone notification, and by WhatsApp from Growth, with a list of what to bring",
      "Service Desk analytics + role-scoped My Desk for tellers & advisors",
      "A booking page for every branch",
    ],
  },
  estimators: [
    {
      title: "What does a walk-away cost you?",
      formula: "walkAways",
      fields: walkAwayFields({
        walkInsLabel: "Customers through the door",
        spendLabel: "Value of serving one customer",
        examples: [250, 1, 120, 5],
      }),
      benchmarks: [B.preferAppointment, B.leftLine],
    },
  ],
  objections: [
    {
      q: "What about customers without a smartphone?",
      a: "Staff add them at the desk, or they use a tablet at the door, and the screen calls their number aloud.",
    },
    {
      q: "Where is our data and who can see it?",
      a: "Each organisation's data is kept apart in the database, sensitive fields are encrypted, and staff see only the branches you give them. Our security page has the detail.",
    },
    {
      q: "Does it integrate with our core system?",
      a: "Not out of the box. There is an API and outgoing event hooks for your team to connect.",
    },
    { q: "Can we pilot one branch?", a: "Yes. One branch is the smallest plan." },
    { q: "How long to install?", a: "There is nothing to install: it runs in a browser. Setting up means listing your services, counters and staff." },
  ],
  replaces: [
    { old: "Paper ticket rolls & dispensers", with: "QR phone ticket + Service Desk intake" },
    { old: "Ticket kiosks", with: "Any standard tablet at the door" },
    { old: "Hardwired display controllers", with: "Smart TV with AI voice callouts" },
    { old: "Manual peak-hour tallies", with: "Wait, service-time and walk-away reports" },
    { old: "\u201cWrong queue\u201d counter resets", with: "Pre-visit service & document forms" },
    { old: "Vendor rollouts", with: "A starting setup you edit yourself" },
  ],
  start: {
    template: "Finance & Insurance",
    steps: [
      "List your services and counters.",
      "Set priorities and the documents each service needs.",
      "Put the code on the door and the screen on the wall.",
    ],
  },
  plan: {
    tier: "plus",
    why: "Several branches, roles per branch and reports across them. Larger networks talk to us about single sign-on and an agreement.",
    talkToSales: true,
  },
  finalCta: { title: "Shorter lines from the first branch." },
  demo: {
    business: "Central Branch",
    service: "Account opening",
    staff: "Counter 3",
    customer: "T. Khumalo",
    ticket: "B-204",
    point: "Counter 3",
    wait: "18 min",
    ahead: 5,
    deposit: "R0",
    rows: [
      { id: "B-204", who: "Accounts", note: "Counter 3" },
      { id: "C-118", who: "Cards", note: "Counter 1" },
      { id: "A-077", who: "Enquiries", note: "Counter 5" },
      { id: "B-205", who: "Accounts", note: "Next" },
    ],
    chat: [
      { from: "business", text: "You're B-205 for Accounts. About 18 minutes." },
      { from: "business", text: "Please bring your ID and proof of address." },
      { from: "customer", text: "Thanks" },
      { from: "system", text: "Called to Counter 3" },
    ],
    timeline: ["Joined from the door code", "Documents checked", "Called to Counter 3", "Advisor", "Signed", "Card collected"],
  },
};

export default banks;
