import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const banks: IndustryPack = {
  slug: "banks",
  navName: "Banks & Service Counters",
  card: "/media/industries/banks/card.webp",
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
  hero: {
    lines: ["Month-end,", "without the queue", "out the door."],
    lede: "Customers take a place from their phone or at the desk, are sent to the right counter the first time, and are called by number. You see wait and service time for every service.",
    note: "Pilot one branch. No kiosks to procure.",
    motif: { label: "Now serving", value: "B-204", detail: "Counter 3" },
    poster: "/media/industries/banks/poster.webp",
    objectPosition: "50% 50%",
    alt: "A branch hall with a glass partition at dusk",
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
    { old: "Ticket printer and paper rolls", with: "A ticket on the phone or from the desk" },
    { old: "Kiosk stands", with: "The tablet you already own" },
    { old: "Wall display controller", with: "A TV with a browser" },
    { old: "Hand tallies", with: "Reports by service and hour" },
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
