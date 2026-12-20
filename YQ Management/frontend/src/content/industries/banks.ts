import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const banks: IndustryPack = {
  slug: "banks",
  navName: "Banks & Service Counters",
  card: "/media/industries/banks/card.webp",
  gallery: {
    title: "Order across every counter",
    lede: "Pilot one branch in a day with calm queues, clear routing, and real reports.",
    slides: [
      {
        src: "/media/industries/banks/scene-1.webp",
        alt: "Grand marble banking hall corridor with arched ceiling and chandeliers",
        label: "Branch Hall",
        caption: "Customers pick their service first so nobody waits 40 minutes for the wrong desk.",
      },
      {
        src: "/media/industries/banks/scene-2.webp",
        alt: "Two suited financial advisors reviewing client documents across a modern branch desk",
        label: "Private Advisory",
        caption: "Role-scoped dashboards and SSO keep branch data separated and audit-ready.",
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
    accent: "No $5,000 kiosks.",
    subline: "",
    note: "Pilot one branch this week. SAML/OIDC SSO & branch-scoped roles included.",
    slides: [
      {
        benefit: "Route every visitor to the right counter before they sit.",
        image: "/media/industries/banks/poster.webp",
        alt: "A bank advisor reviewing documents with clients in a branch lounge with service desks behind them",
        objectPosition: "50% 35%",
        motif: { label: "Counter 3", value: "B-204", detail: "Accounts · Docs verified" },
      },
      {
        benefit: "Any smart TV becomes an audible AI voice callout board.",
        image: "/media/industries/banks/scene-1.webp",
        alt: "Grand marble banking hall corridor with arched ceiling and chandeliers",
        objectPosition: "50% 45%",
        motif: { label: "TV Voice", value: "Now calling", detail: "No LED controller needed" },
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
      stat: ">50%",
      label: "of bank customers abandon lines past 10 min.",
      source: "Verint",
      url: "https://www.verint.com/",
    },
    {
      stat: "54%",
      label: "will wait longer when placed in a virtual queue.",
      source: "Waitwhile",
      url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
    },
    {
      stat: "$2k–$6k+",
      label: "typical cost of one proprietary kiosk — Qmova uses tablets.",
      source: "Market range",
      url: "https://linemarshal.com/",
    },
  ],
  jobsHead: {
    title: "Built for multi-branch compliance and calm lobbies",
    lede: "Keep every desk routed cleanly, every document pre-checked, and every wait measured.",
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
        subtitle: "Booked private consultation with pre-uploaded paperwork.",
        ticket: "L-12",
        stages: [
          { name: "Slot & Checklist", kind: "form", who: "Web / WhatsApp", phoneAlert: "Confirmed Thu 11:00. Upload bank statements or bring printed copies." },
          { name: "Advisor Suite", kind: "service", who: "Suite B", phoneAlert: "Your advisor is ready in Suite B." },
          { name: "Assessment Stage", kind: "wait", who: "Credit Team", phoneAlert: "Application in review — we'll message you on WhatsApp with updates." },
        ],
      },
    ],
  },
  hero: {
    lines: ["Month-end lines,", "cut cleanly.", "No $5,000 kiosks."],
    lede: "Route customers to the right counter before they sit down. Branch managers oversee flow on the Service Desk while tellers and advisors serve efficiently from My Desk with AI voice TV callouts.",
    note: "Pilot one branch this week. SAML/OIDC SSO & branch-scoped roles ready.",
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
      summary: "Spot bottlenecks before lines spill onto the street, add customers without smartphones in seconds, and monitor wait and service times across every branch.",
      features: [
        "Pre-visit document checklists stop \u201cmissing ID\u201d wasted waits",
        "Skill-based routing + priority tiers for appointments or accessibility",
        "Live wait time, service time, cancellations & no-shows by service and hour",
        "Multi-branch roll-up dashboard with SAML/OIDC SSO and audit logs",
      ],
    },
    myDesk: {
      badge: "My Desk · Teller & Advisory",
      title: "Next qualified ticket & full context",
      roles: ["Tellers", "Personal Bankers", "Loan Advisors", "Compliance"],
      summary: "Counter staff log in to My Desk to see only tickets matched to their desk skills, complete with uploaded intake answers and visit history before calling the number.",
      features: [
        "One-click call triggers AI TV voice announcement to the right counter",
        "Customer service selection & pre-check form answers beside the ticket",
        "Seamless transfer to back-office assessment or branch manager signing",
        "Built-in Team Comms chat for quick approvals without leaving the window",
      ],
    },
  },
  moats: {
    title: "Enterprise branch power without hardware lock-in.",
    lede: "Deliver virtual queuing, voice callouts, SSO security, and WhatsApp check-in at a fraction of legacy kiosk vendor costs.",
    items: [
      {
        icon: "tv",
        stat: "No LED controller",
        title: "AI TV Voice Callouts",
        body: "Turn any wall-mounted smart TV into an audible counter display announcing ticket numbers and windows clearly.",
      },
      {
        icon: "whatsapp",
        stat: ">50% leave at 10m",
        title: "WhatsApp AI Check-In",
        body: "Customers join remotely, check live wait times, book branch appointments, and receive document checklists on WhatsApp.",
      },
      {
        icon: "copilot",
        stat: "Day-1 pilot",
        title: "AI Copilot Branch Setup",
        body: "Configure services, counter rules, priority tiers and branch hours fast — without a 6-week vendor implementation.",
      },
      {
        icon: "chat",
        stat: "Audit-ready",
        title: "Branch-Scoped Security",
        body: "Role isolation, tenant-separated data, SSO, and internal chat keep handoffs traceable across teller and advisory desks.",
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
      points: ["OIDC and SAML single sign-on", "Staff see only their branch", "API and event hooks on higher plans"],
    },
  ],
  vsLegacy: {
    title: "Legacy branch hardware vs modern cloud flow.",
    lede: "Proprietary bank queue platforms lock networks into heavy CapEx kiosks, hardwired calling pads, and slow vendor change requests.",
    legacyTitle: "Legacy enterprise queue vendors (kiosk-heavy)",
    legacyPoints: [
      "$2,000–$6,000+ per floor-standing ticket kiosk plus display controllers",
      "4–8 week on-site installation by certified technicians at each branch",
      "Physical paper ticket rolls — zero mobile wait tracking or WhatsApp AI",
      "Annual maintenance contracts & change-request fees to rename one service",
      "Separate tools for branch appointments, virtual walk-ins & staff chat",
    ],
    qmovaPoints: [
      "Existing tablet, QR door poster & standard smart TV — zero CapEx",
      "Pilot a single branch in a day; roll out new branches from templates",
      "WhatsApp AI + Email + Web Push alerts with pre-visit document checklists",
      "Service Desk analytics + role-scoped My Desk for tellers & advisors",
      "AI TV voice, custom per-branch booking pages, SSO & API hooks included",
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
      benchmarks: [B.branchAbandon, B.preferAppointment, B.leftLine, B.legacyKiosks],
    },
  ],
  statement: "We find out they were in the wrong queue when they finally reach the counter.",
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
    { q: "How long to install?", a: "There is nothing to install. A branch is usually live in a day." },
  ],
  replaces: [
    { old: "Paper ticket rolls & dispensers", with: "QR phone ticket + Service Desk intake" },
    { old: "$2k–$6k+ proprietary kiosks", with: "Any standard tablet at the door" },
    { old: "Hardwired display controllers", with: "Smart TV with AI voice callouts" },
    { old: "Manual peak-hour tallies", with: "Live SLA, wait & abandonment reports" },
    { old: "\u201cWrong queue\u201d counter resets", with: "Pre-visit service & document forms" },
    { old: "4–8 week vendor rollouts", with: "Same-day template + AI Copilot setup" },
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
