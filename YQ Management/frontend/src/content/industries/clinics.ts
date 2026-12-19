import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { missedVisitFields } from "./shared";

const clinics: IndustryPack = {
  slug: "clinics",
  navName: "Clinics & Healthcare",
  card: "/media/industries/clinics/card.webp",
  noun: { customer: "patient", customers: "patients", visit: "visit", staff: "practitioners" },
  seo: {
    title: "Patient queue and appointment system for clinics | Qmova",
    description:
      "Booked and walk-in patients in one line, ticket-only waiting-room screens, reminders and deposits. Runs beside your practice software.",
    keywords: [
      "patient queue management software",
      "clinic appointment system",
      "medical waiting room display",
      "clinic walk-in queue",
      "patient flow software",
    ],
  },
  hero: {
    lines: ["Every patient knows", "their turn.", "No names on the screen."],
    lede: "Booked patients and walk-ins share one calm line. Each patient follows their place on their own phone, and your waiting-room screen shows ticket numbers only.",
    note: "Runs beside your practice software. It does not replace it.",
    motif: { label: "Now serving", value: "A-104", detail: "Room 2" },
    poster: "/media/industries/clinics/poster.webp",
    objectPosition: "60% 50%",
    alt: "A quiet clinic reception at dusk",
  },
  day: [
    {
      time: "07:45",
      before: "Reception answers WhatsApp and the phone to confirm today's list.",
      after: "Reminders went out yesterday. Patients confirmed or freed the slot themselves.",
    },
    {
      time: "10:30",
      before: "Walk-ins crowd the desk asking how long.",
      after: "They scanned the code at the door and can see \u201c4 ahead, about 25 minutes\u201d.",
    },
    {
      time: "15:00",
      before: "A name is shouted down the corridor for the lab.",
      after: "The patient's phone says \u201cPlease go to the lab\u201d. The lab desk already has them on its list.",
    },
  ],
  journey: [
    { name: "Arrive", kind: "arrive", who: "Door code or desk" },
    { name: "Vitals", kind: "service", who: "Nurse" },
    { name: "Doctor", kind: "service", who: "Consulting room" },
    { name: "Tests", kind: "scan", who: "Lab" },
    { name: "Results", kind: "wait", who: "Doctor" },
    { name: "Pharmacy", kind: "collect", who: "Dispensary" },
    { name: "Discharge", kind: "leave", who: "Front desk" },
  ],
  jobs: [
    {
      title: "Privacy on the wall.",
      body: "Choose what the waiting-room screen shows: full name, initials, or the ticket number only. Set it once for the whole practice. Try the switch.",
      picture: "lobby",
      points: [
        "Ticket-only mode shows no names anywhere on the screen",
        "Calls the next number aloud, in two languages if you want",
        "Any TV with a browser becomes the board",
      ],
    },
    {
      title: "One line for booked and walk-in patients.",
      body: "A 10:30 booking and a walk-in who arrived at 10:10 appear in the same list, in an order you can explain to a patient who asks.",
      picture: "queue",
      points: [
        "Patients join from a code at the door, no app",
        "Reception adds anyone without a phone in a few taps",
        "Estimates come from your real consultation times",
      ],
    },
    {
      title: "Every desk knows who is next.",
      body: "Vitals, doctor, lab and pharmacy each see their own list. When one desk finishes, the patient moves to the next and their phone tells them where to go.",
      picture: "tracker",
      points: [
        "Steps for triage, consultation, tests, results and pharmacy",
        "Each practitioner sees only the patients waiting for them",
        "Notes and prescriptions beside the visit",
      ],
    },
  ],
  estimators: [
    {
      title: "What do empty slots cost you?",
      formula: "missedVisits",
      fields: missedVisitFields({
        bookingsLabel: "Booked appointments",
        valueLabel: "Average fee for a consultation",
        examples: [120, 2, 450],
      }),
      benchmarks: [B.clinicNoShow, B.textReminders],
    },
  ],
  statement: "By ten the waiting room is full, and I still have two empty slots from people who never came.",
  objections: [
    {
      q: "Will it clash with my practice software?",
      a: "No. Qmova manages the line and the steps of the visit. Clinical records and medical-aid claims stay where they are.",
    },
    {
      q: "Are patient names shown in public?",
      a: "Only if you choose. Ticket-only mode shows no names anywhere on the screen.",
    },
    {
      q: "My patients are older. Will they cope?",
      a: "Yes. They can still walk in and give their name at the desk. Reception adds them in a few taps and the screen calls their number aloud.",
    },
    {
      q: "Can I charge for missed appointments?",
      a: "Yes. Set a free-cancellation window and a fee that is fair for your practice.",
    },
    {
      q: "How long until reception is using it?",
      a: "Usually a day, starting from the ready-made healthcare setup.",
    },
  ],
  replaces: [
    { old: "Paper sign-in sheet", with: "A code at the door" },
    { old: "Calling names down the corridor", with: "A number on screen and on the phone" },
    { old: "Ticket printer and kiosk", with: "The tablet you already own" },
    { old: "Reminder phone calls", with: "Automatic reminders" },
  ],
  start: {
    template: "Healthcare & Medical Services",
    steps: [
      "Pick the healthcare setup and rename the steps to match your rooms.",
      "Print the door code and put it at reception.",
      "Open the screen link on the waiting-room TV.",
    ],
  },
  plan: { tier: "growth", why: "One practice, several rooms, a full day. Room to grow into a second site." },
  finalCta: { title: "A calmer waiting room by next week." },
  demo: {
    business: "Harbour Family Practice",
    service: "Consultation",
    staff: "Dr Moyo",
    customer: "Lerato Mokoena",
    ticket: "A-104",
    point: "Room 2",
    wait: "25 min",
    ahead: 4,
    deposit: "R150",
    rows: [
      { id: "A-101", who: "Booked 10:30", note: "Vitals" },
      { id: "A-102", who: "Walk-in", note: "Waiting 12 min" },
      { id: "A-103", who: "Booked 10:45", note: "Checked in" },
      { id: "A-104", who: "Walk-in", note: "Just joined" },
    ],
    chat: [
      { from: "business", text: "Reminder: your appointment with Dr Moyo is tomorrow at 10:30." },
      { from: "customer", text: "Can I move it to Thursday?" },
      { from: "system", text: "Moved to Thu 11:00" },
      { from: "business", text: "Done. See you Thursday at 11:00." },
    ],
    timeline: ["Booked online, deposit paid", "Reminder the day before", "Arrived, scanned in", "Consultation", "Balance paid at the desk", "Tax invoice sent"],
  },
};

export default clinics;
