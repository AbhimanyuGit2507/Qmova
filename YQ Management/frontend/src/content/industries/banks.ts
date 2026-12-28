import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const banks: IndustryPack = {
  slug: "banks",
  navName: "Banks & Service Counters",
  card: "/media/industries/banks/card.webp",
  seo: {
    title: "Bank queue management system without a kiosk | Qmova",
    description:
      "A queue system for bank branches, insurers and public counters. Customers choose a service, see what to bring and are called by number to the right counter.",
    keywords: ["bank queue management system", "branch queue system", "counter ticket system", "queue system without kiosk", "government service queue"],
  },
  hero: {
    title: "A branch queue system without the ticket kiosk",
    lede: "Customers say what they came for, on their phone or a tablet at the door. They learn what to bring, get a number, and are called to the counter that can help.",
    note: "Runs on the tablets, computers and TV already in the branch.",
    label: "Choose a service and take a number",
  },
  day: {
    title: "Month-end at the branch",
    photo: "/media/industries/banks/poster.webp",
    alt: "An adviser talking an older couple through a document",
    objectPosition: "72% 40%",
    rows: [
      { time: "09:00", before: "Everyone joins one line and finds out at the counter whether it was the right one.", after: "They choose a service at the door and wait for a counter that handles it." },
      { time: "11:20", before: "Forty minutes in, a customer learns they needed proof of address.", after: "The list of documents was on their phone when they took the number." },
      { time: "13:00", before: "Head office asks how long people waited. Someone guesses.", after: "Waiting times are there by counter, by service and by hour." },
    ],
  },
  journey: [
    { name: "Take a number", kind: "arrive", who: "Phone or door tablet" },
    { name: "Form", kind: "form", who: "On the phone" },
    { name: "Counter", kind: "service", who: "Teller or adviser" },
    { name: "Processing", kind: "wait", who: "Back office" },
    { name: "Collect", kind: "collect", who: "Counter" },
  ],
  jobs: {
    title: "Fewer wrong lines, fewer second trips",
    lede: "The customer finds out what they need before they reach the counter.",
    items: [
      {
        title: "The right counter first time",
        body: "Each counter calls only the services it can handle. An account opening never ends up behind twenty card collections.",
        picture: "counter",
        points: ["Separate lists for tellers, advisers and collections", "Pass a customer on without a new number", "Growth plan and above: numbers are called aloud"],
      },
      {
        title: "Documents checked while they wait",
        body: "Add a short form to a service. Customers fill it in on the phone, and the adviser reads it before calling them.",
        picture: "tracker",
        points: ["Instructions for each service, in your words", "Different forms for different services", "Four languages on the customer's page"],
      },
      {
        title: "Answers for head office",
        body: "See how long people waited and how long each service took, without counting paper stubs.",
        picture: "analytics",
        points: ["By counter, service, staff member and hour", "Export for your own reports", "Plus plan and above: compare branches"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/banks/scene-2.webp",
    alt: "A customer signing a form at a desk",
    objectPosition: "40% 50%",
    title: "Any place with numbered counters",
    lede: "The same idea works wherever people wait for a person who can sign something.",
    items: [
      { name: "Bank branch", note: "Tellers, accounts and cards in separate lists.", steps: ["Number", "Form", "Counter", "Collect"] },
      { name: "Credit union or lender", note: "Booked loan meetings beside walk-in payments.", steps: ["Check in", "Form", "Adviser", "Decision"] },
      { name: "Insurance office", note: "Claims get a longer slot than a policy question.", steps: ["Number", "Claims desk", "Documents", "Done"] },
      { name: "Municipal counter", note: "Permits, licences and payments under one roof.", steps: ["Number", "Documents", "Counter", "Collect"] },
      { name: "Tax or legal office", note: "Appointments in season, walk-ins the rest of the year.", steps: ["Book", "Form", "Meeting", "Sign"] },
    ],
  },
  estimators: [
    {
      title: "What does a walk-away cost you?",
      formula: "walkAways",
      fields: walkAwayFields({ walkInsLabel: "Customers through the door", spendLabel: "Value of serving one customer", examples: [250, 1, 120, 5] }),
      benchmarks: [B.preferAppointment, B.leftLine],
    },
  ],
  extras: [
    { title: "Appointments", body: "Book an adviser online and arrive to a place that is kept." },
    { title: "Ticket-only screen", body: "No names on the wall or read aloud." },
    { title: "Roles by branch", body: "Staff see only the branches you give them." },
    { title: "Record of changes", body: "See who did what, and when." },
    { title: "Event hooks", body: "Tell your own systems when a visit starts, moves or ends.", plan: "Plus" },
    { title: "API", body: "Read, add and cancel visits from your own software.", plan: "Enterprise" },
  ],
  limits: [
    "It does not connect to a core banking system out of the box.",
    "It does not verify identity documents. Your staff do.",
    "It does not sell or rent kiosks. A tablet with a receipt printer can print tickets.",
  ],
  questions: [
    { q: "What about customers without a smartphone?", a: "Staff add them at the desk, or they use a tablet at the door, which can print a paper ticket. The screen shows their number when it is time." },
    { q: "Where is our data, and who can see it?", a: "Each organisation's data is kept apart in the database, sensitive fields are encrypted, and staff see only the branches you give them. Our security page has the details." },
    { q: "Does it connect to our core system?", a: "Not out of the box. Event hooks come with the Plus plan and an API with Enterprise, for your own team to use." },
    { q: "Can we try one branch first?", a: "Yes. One branch is the smallest plan, and the first 14 days are free." },
    { q: "How long does it take to install?", a: "There is nothing to install, because it runs in a browser. The work is listing your services, counters and staff." },
    { q: "Do we have to remove our kiosk?", a: "No. You can run Qmova in one area first and decide about the kiosk later. The two don't share numbers, though." },
  ],
  start: {
    template: "Finance & Insurance",
    steps: ["List your services and which counter handles each.", "Write what customers should bring.", "Put a code at the door and open the screen link on the TV."],
  },
  plan: { tier: "plus", why: "Three branches, 25 staff, and reports that compare them." },
  finalCta: { title: "Try it in one branch", body: "Set up the three services with the longest lines and watch the waiting times for two weeks.", still: "/media/industries/banks/scene-1.webp" },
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
    timeline: ["Joined from the door code", "Form filled in on the phone", "Called to Counter 3", "Signed", "Card collected"],
  },
};

export default banks;
