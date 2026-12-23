import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { missedVisitFields } from "./shared";

const hospitals: IndustryPack = {
  slug: "hospitals",
  navName: "Hospitals & Outpatients",
  card: "/media/industries/clinics/scene-3.webp",
  noun: { customer: "patient", customers: "patients", visit: "visit", staff: "clinical staff" },
  seo: {
    title: "Hospital outpatient queue system | Qmova",
    description:
      "Queues and appointments for outpatient departments, hospital pharmacies and day clinics. Patients follow each step on their phone and on the wall screen. Runs beside your hospital information system.",
    keywords: [
      "hospital queue management system",
      "outpatient queue system",
      "hospital pharmacy queue",
      "patient queue system",
      "day clinic patient flow",
      "waiting room TV display",
    ],
  },
  hideSections: ["estimators"],
  hero: {
    lines: ["Every step of the", "outpatient visit,", "on one screen."],
    lede: "Qmova runs the line for outpatient departments, pharmacies and day clinics. Patients see where to go next on their phone and on the wall, and each desk sees only the people waiting for it.",
    note: "Runs beside your hospital information system. It does not replace it.",
    motif: { label: "Now calling", value: "B-027", detail: "Room 4, Cardiology" },
    poster: "/media/industries/clinics/scene-2.webp",
    objectPosition: "54% 34%",
    alt: "Patients checking in at a bright reception desk beside a waiting area",
  },
  proofStrip: [
    {
      stat: "2 h 36 min",
      label: "median visit length across 11 public clinics in KwaZulu-Natal and the Western Cape.",
      source: "Karat et al., 2021 preprint",
      url: "https://researchonline.lshtm.ac.uk/id/eprint/4661840",
    },
    {
      stat: "23%",
      label: "average clinic no-show rate across 105 studies.",
      source: "Health Policy",
      url: "https://pubmed.ncbi.nlm.nih.gov/29482948/",
    },
    {
      stat: "78.6%",
      label: "attendance with text reminders, against 67.8% without.",
      source: "Cochrane",
      url: "https://pubmed.ncbi.nlm.nih.gov/24310741/",
    },
  ],
  day: [
    {
      time: "07:00",
      before: "One long line at the outpatient window, whatever the patient came for.",
      after: "Patients choose their department when they check in, and join that department's list.",
    },
    {
      time: "11:00",
      before: "A nurse walks the corridor looking for a patient who went for an X-ray.",
      after: "The visit shows which step the patient is at and which desk they are waiting for.",
    },
    {
      time: "14:30",
      before: "The pharmacy hall is full of people who can't tell how long is left.",
      after: "Each person sees their place on their phone and hears their number when it is called.",
    },
  ],
  journey: [
    { name: "Registration", kind: "arrive", who: "Outpatient desk" },
    { name: "Triage", kind: "form", who: "Nurse" },
    { name: "Consultation", kind: "service", who: "Department" },
    { name: "Tests", kind: "scan", who: "X-ray or lab" },
    { name: "Results", kind: "wait", who: "Department" },
    { name: "Pharmacy", kind: "collect", who: "Dispensary" },
    { name: "Discharge", kind: "leave", who: "Outpatient desk" },
  ],
  serviceJourneys: {
    title: "Each department keeps its own steps.",
    lede: "A follow-up, a pharmacy collection and a day procedure are different visits. Set up the steps each one needs, and the patient's phone shows only those.",
    services: [
      {
        name: "Outpatient consultation",
        subtitle: "Registration, triage, the department, tests and pharmacy.",
        ticket: "B-027",
        stages: [
          { name: "Registration", kind: "arrive", who: "Outpatient desk", phoneAlert: "You're checked in as B-027. Please wait near the triage room." },
          { name: "Triage", kind: "form", who: "Nurse", phoneAlert: "It's your turn. Please go to the triage room." },
          { name: "Consultation", kind: "service", who: "Cardiology, Room 4", phoneAlert: "It's your turn. Please go to Room 4." },
          { name: "X-ray", kind: "scan", who: "Radiology desk", phoneAlert: "Next step: X-ray. Please go to the radiology desk. 3 people are ahead of you." },
          { name: "Pharmacy", kind: "collect", who: "Pharmacy counter", phoneAlert: "Next step: pharmacy. We'll tell you when your number is called." },
        ],
      },
      {
        name: "Pharmacy collection",
        subtitle: "Join, wait anywhere, and come back when you're called.",
        ticket: "P-112",
        stages: [
          { name: "Join the line", kind: "arrive", who: "Code at the door", phoneAlert: "You're P-112. 8 people are ahead of you." },
          { name: "Being prepared", kind: "wait", who: "Dispensary", phoneAlert: "Your medicine is being prepared. You don't need to stand at the counter." },
          { name: "Collect", kind: "collect", who: "Counter 2", phoneAlert: "It's your turn. Please go to Counter 2." },
        ],
      },
      {
        name: "Day clinic procedure",
        subtitle: "A booked arrival, preparation and a set recovery time.",
        ticket: "D-006",
        stages: [
          { name: "Arrival", kind: "arrive", who: "Day clinic desk", phoneAlert: "Welcome. You're checked in for 08:30." },
          { name: "Preparation", kind: "form", who: "Nurse", phoneAlert: "Please go to the preparation room and have your forms ready." },
          { name: "Procedure", kind: "service", who: "Procedure room", phoneAlert: "The team is ready for you." },
          { name: "Recovery", kind: "wait", who: "Recovery area", phoneAlert: "Please rest here. A nurse will tell you when you can leave." },
        ],
      },
    ],
  },
  jobs: [
    {
      title: "A wall screen for every waiting area.",
      body: "Give outpatients, radiology and the pharmacy a screen each. It shows who is being called and where to go, by number, by initials or by name.",
      picture: "lobby",
      points: [
        "Any TV or monitor with a browser works",
        "Ticket-only mode shows no names anywhere on the screen",
        "Spoken calls on the Growth plan and above",
      ],
    },
    {
      title: "Every desk sees its own list.",
      body: "When triage finishes, the patient appears on the department's list. When the department sends them for tests, the radiology desk already has them.",
      picture: "tracker",
      points: [
        "Steps for registration, triage, consultation, tests, results and pharmacy",
        "Staff see only the patients waiting for them",
        "The patient's phone always shows the next place to go",
      ],
    },
    {
      title: "Bookings and walk-ins together.",
      body: "Booked outpatients and people who arrive without an appointment share one list per department, in an order staff can explain.",
      picture: "queue",
      points: [
        "Join by QR code at the door, or at the desk without a phone",
        "Reminders a day and two hours before a booking",
        "Compare waiting times between sites on the Plus plan and above",
      ],
    },
  ],
  estimators: [
    {
      title: "What do missed outpatient slots cost?",
      formula: "missedVisits",
      fields: missedVisitFields({ bookingsLabel: "Booked outpatient visits", valueLabel: "Average value of a visit", examples: [600, 15, 500] }),
      benchmarks: [B.clinicNoShow, B.textReminders],
    },
  ],
  objections: [
    {
      q: "Does Qmova replace our hospital information system?",
      a: "No. Qmova manages the line, the appointments and the steps of an outpatient visit. Patient records, orders, results, wards, billing and medical-aid claims stay in the systems you use now.",
    },
    {
      q: "Can it connect to our clinical records?",
      a: "Not out of the box. Clinical records and integrations are discussed with each hospital individually: what data would move, in which direction, and whether it should move at all. Until that is agreed, the two run side by side.",
    },
    {
      q: "Is it for emergency departments?",
      a: "No. Qmova calls people in the order your team sets. It does not assess urgency and must not be used in place of clinical triage.",
    },
    {
      q: "What about patients without a smartphone?",
      a: "The desk adds them in a few taps. They follow the wall screen and are called there, like anyone else.",
    },
    {
      q: "What happens when the internet goes down?",
      a: "Qmova needs a connection, so agree a paper fallback before you start, as you would for any online system.",
    },
  ],
  replaces: [
    { old: "Paper numbers at the pharmacy", with: "A place in line on the phone" },
    { old: "Calling names down the corridor", with: "Numbers on the wall screen" },
    { old: "One line for every department", with: "A list for each department" },
    { old: "Reminder calls by hand", with: "Automatic reminders" },
  ],
  start: {
    template: "Hospital / Outpatient",
    steps: [
      "Choose one department, such as the pharmacy or one outpatient clinic.",
      "Name its desks and steps, and open the screen link on its TV.",
      "Run it for a few weeks, then decide which department comes next.",
    ],
  },
  plan: { tier: "plus", why: "For several departments or sites. Larger hospitals usually start with a conversation about size, security and support.", talkToSales: true },
  demoLink: true,
  finalCta: { title: "Start with one department." },
  demo: {
    business: "Outpatients",
    service: "Cardiology follow-up",
    staff: "Dr Naidoo",
    customer: "Thabo Khumalo",
    ticket: "B-027",
    point: "Room 4",
    wait: "35 min",
    ahead: 3,
    deposit: "R0",
    rows: [
      { id: "B-024", who: "Booked 10:00", note: "In triage" },
      { id: "B-025", who: "Walk-in", note: "Waiting 18 min" },
      { id: "B-026", who: "Booked 10:20", note: "At X-ray" },
      { id: "B-027", who: "Booked 10:40", note: "Checked in" },
    ],
    chat: [
      { from: "business", text: "Reminder: your outpatient visit is tomorrow at 10:40." },
      { from: "customer", text: "How many people are ahead of me?" },
      { from: "system", text: "Ticket B-027, 3 ahead" },
      { from: "business", text: "You're B-027. Next step: triage." },
    ],
    timeline: ["Booked", "Reminder the day before", "Checked in", "Consultation", "Pharmacy"],
  },
};

export default hospitals;
