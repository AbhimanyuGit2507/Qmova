import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { missedVisitFields } from "./shared";

const clinics: IndustryPack = {
  slug: "clinics",
  navName: "Clinics & Healthcare",
  card: "/media/industries/clinics/card.webp",
  seo: {
    title: "Clinic queue management system and patient bookings | Qmova",
    description:
      "Patients scan in at the door, follow their place on their phone and are called by number on your waiting-room TV. Bookings and walk-ins share one list.",
    keywords: ["clinic queue management system", "patient queue system", "clinic appointment system", "waiting room TV display", "walk-in clinic software"],
  },
  hero: {
    title: "A clinic queue patients can follow from their phone",
    lede: "Booked and walk-in patients share one list. Each room sees who is next, and the waiting-room TV can call a number instead of a name.",
    note: "Runs beside your practice software, on the phones, tablets and TV you already have.",
    label: "Follow one patient through a practice",
  },
  day: {
    title: "A Tuesday at the practice",
    photo: "/media/industries/clinics/scene-1.webp",
    alt: "A receptionist helping a patient at a clinic front desk",
    objectPosition: "50% 40%",
    rows: [
      {
        time: "07:45",
        before: "Reception phones down the list to confirm today's patients.",
        after: "Reminders went out yesterday, and two patients cancelled in time for someone else to book.",
      },
      {
        time: "10:30",
        before: "Walk-ins crowd the desk to ask how long it will be.",
        after: "They scanned the code at the door and can see \u201c4 ahead, about 25 minutes\u201d.",
      },
      {
        time: "15:00",
        before: "A name is called down the corridor, with everyone listening.",
        after: "The patient's phone says \u201cPlease go to the lab\u201d, and the lab already has them on its list.",
      },
    ],
  },
  journey: [
    { name: "Arrive", kind: "arrive", who: "Door code or desk" },
    { name: "Vitals", kind: "service", who: "Nurse" },
    { name: "Doctor", kind: "service", who: "Consulting room" },
    { name: "Tests", kind: "scan", who: "Lab" },
    { name: "Results", kind: "wait", who: "Doctor" },
    { name: "Pharmacy", kind: "collect", who: "Dispensary" },
    { name: "Discharge", kind: "leave", who: "Front desk" },
  ],
  jobs: {
    title: "What changes in your practice",
    lede: "Medical records and claims stay where they are. Qmova looks after the line and the steps of the visit.",
    items: [
      {
        title: "No names on the wall",
        body: "Choose what the waiting-room screen shows: the full name, initials or only the ticket number. Try the switch.",
        picture: "lobby",
        points: ["Any TV with a browser becomes the screen", "On ticket only, no name is shown or read out", "Growth plan and above: the number is called aloud"],
      },
      {
        title: "One fair line for bookings and walk-ins",
        body: "The 10:30 booking and the walk-in who came at 10:10 are in the same list, in an order you can explain to a patient who asks.",
        picture: "queue",
        points: ["Patients join from a code at the door, without an app", "Reception adds anyone without a phone in a few taps", "Waiting times come from your own consultation times"],
      },
      {
        title: "Each room has its own list",
        body: "The nurse, the doctor and the pharmacy each see only the patients waiting for them. When one room finishes, the next one already has the patient.",
        picture: "desk",
        points: ["Form answers and notes beside the visit", "Past visits, for staff you allow to see them", "One tap to call, start and finish"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/clinics/scene-3.webp",
    alt: "A nurse in scrubs holding a tablet",
    objectPosition: "62% 50%",
    title: "Set up for the way you see patients",
    lede: "Start from the ready-made healthcare setup, then rename, remove or add steps. Each service can have its own.",
    items: [
      { name: "GP and family practice", note: "Acute walk-ins between booked check-ups.", steps: ["Check in", "Nurse", "Doctor", "Pay"] },
      { name: "Dental practice", note: "Two chairs and an X-ray room, without a full lounge.", steps: ["Check in", "X-ray", "Dentist", "Pay"] },
      { name: "Physio and allied health", note: "Set session times, with forms filled in before the room.", steps: ["Check in", "Form", "Session", "Pay"] },
      { name: "Specialist rooms", note: "Tests on the same visit, then back to the doctor.", steps: ["Check in", "Specialist", "Tests", "Results"] },
      { name: "Vaccination and wellness", note: "A set waiting time after the injection, with a message at the end.", steps: ["Form", "Nurse", "15-minute wait", "Leave"] },
      { name: "Veterinary clinic", note: "Owners wait in the car with a nervous dog.", steps: ["Check in", "Vet", "Medicines", "Pay"] },
    ],
  },
  estimators: [
    {
      title: "What do empty slots cost you?",
      formula: "missedVisits",
      fields: missedVisitFields({ bookingsLabel: "Booked appointments", valueLabel: "Average fee for a consultation", examples: [120, 2, 450] }),
      benchmarks: [B.clinicNoShow, B.textReminders],
    },
  ],
  extras: [
    { title: "Booking page", body: "Patients choose a doctor, a service and a time that is really free." },
    { title: "Deposits", body: "Ask for one on the services you choose, with a free-cancellation window." },
    { title: "Vitals and visit notes", body: "Allergies, blood pressure and notes on the doctor's screen, next to the patient." },
    { title: "Four languages", body: "Patients can read their page in English, Afrikaans, isiZulu or Hindi." },
    { title: "WhatsApp", body: "Patients book, check their place and get reminders in a chat.", plan: "Growth" },
    { title: "Review requests", body: "Every patient is asked the same way after the visit.", plan: "Growth" },
    { title: "Several branches", body: "Compare waiting times between sites.", plan: "Plus" },
  ],
  limits: [
    "It is not a medical record or practice management system.",
    "It does not send medical-aid claims.",
    "It does not decide who is most urgent. Your team does, and can mark a patient as urgent.",
  ],
  questions: [
    { q: "Does it work with my practice software?", a: "It runs beside it. Qmova manages the line and the steps of the visit; clinical records and medical-aid claims stay in the system you use now." },
    { q: "What do older patients do, or patients without a smartphone?", a: "They give their name at the desk as they do today. Reception adds them in a few taps, and they follow the numbers on the waiting-room screen." },
    { q: "Do patients have to install an app?", a: "No. They scan a code with the phone's camera and a web page opens." },
    { q: "Can I charge for missed appointments?", a: "Yes. You set the free-cancellation window and the fee. Qmova adds the fee to the booking and your team collects it." },
    { q: "What equipment do I need?", a: "A phone, tablet or computer at reception and a printed code at the door. For the waiting room, any TV or monitor with a browser." },
    { q: "Does it work without internet?", a: "Partly. Staff screens keep the last list for up to 12 hours, and what you press is sent when the connection is back. New patients cannot join until then, so note their names on paper." },
  ],
  guides: [
    { href: "/blog/clinic-queue-management-system", title: "How to choose a clinic queue management system" },
    { href: "/blog/reduce-waiting-room-crowding", title: "Seven ways to make a waiting room less crowded" },
    { href: "/blog/doctor-waiting-room-tv-display", title: "Setting up a waiting-room TV and QR check-in" },
  ],
  start: {
    template: "Healthcare & Medical Services",
    steps: ["Pick the healthcare setup and rename the steps to match your rooms.", "Print the door code and put it at reception.", "Open the screen link on the waiting-room TV."],
  },
  plan: { tier: "growth", why: "One practice with several rooms, spoken calls and WhatsApp." },
  finalCta: { title: "Try it on one doctor's list this week", body: "Set up one room from the healthcare setup and leave everything else as it is.", still: "/media/industries/clinics/poster.webp" },
  demoLink: true,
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
      { id: "A-101", who: "Booked 10:30", note: "With the nurse" },
      { id: "A-102", who: "Walk-in", note: "Waiting 12 min" },
      { id: "A-103", who: "Booked 10:45", note: "Checked in" },
      { id: "A-104", who: "Walk-in", note: "Just joined" },
    ],
    chat: [
      { from: "business", text: "Reminder: your appointment with Dr Moyo is tomorrow at 10:30." },
      { from: "customer", text: "I'm here. How many people are ahead of me?" },
      { from: "system", text: "Ticket A-104, 4 ahead" },
      { from: "business", text: "You're A-104, about 25 minutes. The nurse will see you first." },
    ],
    timeline: ["Booked online, deposit paid", "Reminder the day before", "Arrived, scanned in", "Consultation", "Balance paid at the desk", "Tax invoice sent"],
  },
};

export default clinics;
