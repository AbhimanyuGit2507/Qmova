import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { missedVisitFields } from "./shared";

const hospitals: IndustryPack = {
  slug: "hospitals",
  navName: "Hospitals & Outpatients",
  card: "/media/industries/clinics/scene-2.webp",
  seo: {
    title: "Hospital queue management system for outpatients | Qmova",
    description:
      "One queue system for outpatient departments, radiology, the pharmacy and day clinics. Patients see their next stop on their phone and on the wall screen.",
    keywords: ["hospital queue management system", "outpatient queue system", "OPD queue management", "hospital pharmacy queue", "patient flow software"],
  },
  hero: {
    title: "Outpatient queues that show every patient where to go next",
    lede: "Each department keeps its own list and its own screen. When one desk finishes, the next one already has the patient, and the patient's phone says where to walk.",
    note: "Runs beside your hospital information system. It does not replace it.",
    label: "Choose a patient and follow the line on the floor",
  },
  day: {
    title: "One morning in outpatients",
    photo: "/media/industries/clinics/scene-2.webp",
    alt: "Patients checking in at a curved hospital reception desk",
    objectPosition: "60% 40%",
    rows: [
      { time: "07:00", before: "One long line at the outpatient window, whatever people came for.", after: "Patients choose their department when they check in and join that department's list." },
      { time: "11:00", before: "A nurse walks the corridor looking for a patient who went for an X-ray.", after: "The visit shows which step the patient is at and which desk they are waiting for." },
      { time: "14:30", before: "The pharmacy hall is full of people who can't tell how long is left.", after: "People sit where they like. Their phone and the screen say when to come to the counter." },
    ],
  },
  journey: [
    { name: "Registration", kind: "arrive", who: "Outpatient desk" },
    { name: "Triage", kind: "form", who: "Nurse" },
    { name: "Consultation", kind: "service", who: "Department" },
    { name: "Tests", kind: "scan", who: "X-ray or lab" },
    { name: "Results", kind: "wait", who: "Department" },
    { name: "Pharmacy", kind: "collect", who: "Dispensary" },
    { name: "Discharge", kind: "leave", who: "Outpatient desk" },
  ],
  jobs: {
    title: "Three problems it takes off the floor",
    lede: "Start with the department where people wait longest. Add the others when that one runs well.",
    items: [
      {
        title: "A screen for every waiting area",
        body: "Outpatients, radiology and the pharmacy each get their own. It shows who is being called and where to go, by number, initials or name.",
        picture: "lobby",
        points: ["Any TV or monitor with a browser works", "Ticket only shows no names at all", "Growth plan and above: the number is called aloud"],
      },
      {
        title: "Nobody loses a patient between desks",
        body: "The department sends a patient for tests, and radiology has them on its list before they reach the lift.",
        picture: "tracker",
        points: ["Steps from registration to discharge", "Staff see the patients waiting for them", "The phone always shows the next place to go"],
      },
      {
        title: "Waiting times you can report",
        body: "Wait, service time and people who left, by department, by staff member and by hour of the day.",
        picture: "analytics",
        points: ["See which hours need another desk", "Export the figures for your own reports", "Plus plan and above: compare sites"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/hospitals/scene-1.webp",
    alt: "A ward with a row of made-up beds",
    objectPosition: "40% 60%",
    title: "Each department keeps its own steps",
    lede: "A follow-up, a pharmacy collection and a day procedure are different visits. Patients see only the steps that belong to theirs.",
    items: [
      { name: "Outpatient department", note: "Booked and walk-in patients in one list per clinic.", steps: ["Registration", "Nurse", "Doctor", "Tests", "Pharmacy"] },
      { name: "Hospital pharmacy", note: "Hand in the script, sit down, come back when called.", steps: ["Join", "Being prepared", "Collect"] },
      { name: "Radiology and lab", note: "Patients sent by a department arrive already on the list.", steps: ["Check in", "Scan or sample", "Results"] },
      { name: "Day clinic", note: "A booked arrival and a set recovery time.", steps: ["Arrival", "Preparation", "Procedure", "Recovery"] },
      { name: "Antenatal and chronic care", note: "Regular visits with the same steps each month.", steps: ["Check in", "Vitals", "Nurse", "Medicines"] },
    ],
  },
  estimators: [
    {
      title: "What do missed outpatient slots cost?",
      formula: "missedVisits",
      fields: missedVisitFields({ bookingsLabel: "Booked outpatient visits", valueLabel: "Average value of a visit", examples: [600, 1.5, 500] }),
      benchmarks: [B.clinicNoShow, B.textReminders],
    },
  ],
  extras: [
    { title: "Access by role and site", body: "Staff see only the departments and branches you give them." },
    { title: "Record of who did what", body: "Changes and views of patient notes are logged." },
    { title: "Vitals and notes", body: "The nurse fills them in once. The doctor sees them with the patient." },
    { title: "Reminders", body: "Sent a day and two hours before a booked visit." },
    { title: "Four languages", body: "Patients can read their page in English, Afrikaans, isiZulu or Hindi." },
    { title: "Event hooks", body: "Tell your own systems when a visit starts, moves or ends.", plan: "Plus" },
    { title: "API", body: "Read, add and cancel visits from your own software.", plan: "Enterprise" },
  ],
  limits: [
    "It is not for emergency departments. It does not assess urgency.",
    "It does not replace your hospital information system, orders or results.",
    "There is no ready-made two-way link to hospital records. Your IT team can receive visit updates in FHIR format.",
  ],
  questions: [
    { q: "Does Qmova replace our hospital information system?", a: "No. Qmova manages the line, the appointments and the steps of an outpatient visit. Records, orders, results, wards, billing and medical-aid claims stay in the systems you use now." },
    { q: "Can it connect to our clinical records?", a: "Not out of the box. We agree with each hospital what data would move, in which direction, and whether it should move at all. Until then the two run side by side." },
    { q: "Is it for emergency departments?", a: "No. Qmova calls people in the order your team sets. It does not assess urgency and must not be used in place of clinical triage." },
    { q: "What about patients without a smartphone?", a: "The desk adds them in a few taps. They follow the wall screen and are called there, like anyone else." },
    { q: "What happens when the internet goes down?", a: "Staff screens keep the last list for up to 12 hours. What staff press, such as Call or Complete, is sent when the connection is back. New patients cannot join until then, so agree a paper fallback for the door." },
    { q: "How does a hospital start?", a: "With one department for a few weeks. You keep its waiting times from the first day, so you can judge the result before adding the next." },
  ],
  guides: [
    { href: "/blog/reduce-waiting-room-crowding", title: "Seven ways to make a waiting room less crowded" },
    { href: "/blog/queue-or-appointments-for-clinics", title: "Queue or appointments? Most clinics need both" },
    { href: "/blog/whatsapp-queue-system-reminders-popia", title: "WhatsApp reminders: consent under POPIA" },
  ],
  start: {
    template: "Healthcare & Medical Services",
    steps: ["Choose one department, such as the pharmacy or one outpatient clinic.", "Name its desks and steps, and open the screen link on its TV.", "Run it for a few weeks, then decide which department comes next."],
  },
  plan: { tier: "plus", why: "For several departments or sites. Hospitals usually start with a conversation about size, security and support.", talkToSales: true },
  finalCta: { title: "Start with one department", body: "Tell us which waiting area is hardest, and we will plan a trial there with you.", still: "/media/industries/hospitals/poster.webp" },
  demoLink: true,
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
