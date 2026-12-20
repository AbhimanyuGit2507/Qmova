import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { missedVisitFields } from "./shared";

const clinics: IndustryPack = {
  slug: "clinics",
  navName: "Clinics & Healthcare",
  card: "/media/industries/clinics/card.webp",
  gallery: {
    title: "Built for calm spaces",
    lede: "From arrival to dispensary, every room runs at the same unhurried pace.",
    slides: [
      {
        src: "/media/industries/clinics/scene-1.webp",
        alt: "Calm modern clinic reception desk with smiling receptionist assisting a patient beside waiting lounge chairs",
        label: "Reception & Check-In",
        caption: "Booked appointments and door walk-ins share one fair, ticket-only line.",
      },
      {
        src: "/media/industries/clinics/scene-2.webp",
        alt: "Patients checking in with a receptionist at a bright curved clinic desk with waiting sofa nearby",
        label: "Calm Waiting Lounge",
        caption: "Patients keep their place on their phone instead of crowding the front desk.",
      },
      {
        src: "/media/industries/clinics/scene-3.webp",
        alt: "Clinic nurse and receptionist in scrubs reviewing patient check-ins on a tablet",
        label: "Room-by-Room Flow",
        caption: "Each consultation room sees only its own waiting list, start to finish.",
      },
    ],
  },
  noun: { customer: "patient", customers: "patients", visit: "visit", staff: "practitioners" },
  seo: {
    title: "Manage patient flow, bookings & clinics | Qmova",
    description:
      "Manage your patients' medical journey with Qmova: Service Desk for reception, My Desk for doctors, WhatsApp AI bookings, upfront deposits, and ticket-only AI TV screens.",
    keywords: [
      "patient queue management software",
      "clinic appointment system",
      "medical waiting room display",
      "clinic walk-in queue",
      "patient flow software",
      "hospital reception dashboard",
    ],
  },
  flagshipOrder: true,
  hideSections: ["day", "gallery", "estimators"],
  heroCarousel: {
    eyebrow: "Healthcare & Clinics",
    headline: ["Manage your patients'", "medical journey"],
    accent: "with Qmova.",
    subline: "",
    note: "Runs beside your EMR on tablets, phones & smart TVs you already own.",
    slides: [
      {
        benefit: "Online & WhatsApp bookings in seconds.",
        image: "/media/industries/clinics/scene-1.webp",
        alt: "Calm modern clinic reception desk with smiling receptionist assisting a patient",
        objectPosition: "52% 28%",
        motif: { label: "Booked", value: "Thu 10:30", detail: "Dr Moyo · WhatsApp confirmed" },
      },
      {
        benefit: "Upfront deposits that cut no-shows.",
        image: "/media/industries/clinics/poster.webp",
        alt: "A doctor with a stethoscope consulting a patient across a clinic desk",
        objectPosition: "58% 18%",
        motif: { label: "Paid", value: "A-104", detail: "Deposit received before arrival" },
      },
      {
        benefit: "Live wait times & next-step alerts on every phone.",
        image: "/media/industries/clinics/scene-2.webp",
        alt: "Patients checking in at a bright clinic reception desk beside a calm waiting lounge",
        objectPosition: "54% 34%",
        motif: { label: "Live ETA", value: "4 ahead · 22 min", detail: "Next: Vitals · Room 1" },
      },
    ],
  },
  proofStrip: [
    {
      stat: "23%",
      label: "avg clinic no-show rate across 105 studies.",
      source: "Health Policy",
      url: "https://pubmed.ncbi.nlm.nih.gov/29482948/",
    },
    {
      stat: "78.6%",
      label: "attendance with reminders vs 67.8% without.",
      source: "Cochrane",
      url: "https://pubmed.ncbi.nlm.nih.gov/24310741/",
    },
    {
      stat: "97%",
      label: "read reviews online before booking a local clinic.",
      source: "BrightLocal",
      url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    },
  ],
  jobsHead: {
    title: "Built for clinics that run on clarity",
    lede: "Every feature works beside your existing practice software — zero disruption to medical records or claims.",
  },
  hero: {
    lines: ["Full clinic hours.", "Calm waiting room.", "Zero names on screen."],
    lede: "One system connects your reception Service Desk, each doctor and nurse's My Desk, WhatsApp AI booking, and ticket-only AI voice TV screens — beside your existing practice software.",
    note: "Runs on tablets, phones & smart TVs you already own. No proprietary kiosks.",
    motif: { label: "Now serving", value: "A-104", detail: "Room 2 · Vitals done" },
    poster: "/media/industries/clinics/poster.webp",
    objectPosition: "68% 20%",
    alt: "A doctor with a stethoscope consulting a patient across a clinic desk",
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
  serviceJourneys: {
    title: "Different services. Different patient journeys.",
    lede: "Not every patient follows the same steps. Each booked service routes through only the stages it needs — and sends live phone updates about payments, vitals, tests, consultation, and pharmacy.",
    services: [
      {
        name: "GP Consultation + Lab",
        subtitle: "Full diagnostic visit across triage, doctor, lab and pharmacy.",
        ticket: "A-104",
        stages: [
          {
            name: "Check-in & Payment",
            kind: "pay",
            who: "Reception",
            phoneAlert: "Checked in as A-104. Consultation deposit received — please wait near Room 1.",
          },
          {
            name: "Vitals",
            kind: "form",
            who: "Nurse",
            phoneAlert: "Please proceed to Nurse Station 1 for blood pressure and temperature.",
          },
          {
            name: "Consultation",
            kind: "service",
            who: "Dr Moyo · Room 2",
            phoneAlert: "It's your turn! Please enter Consulting Room 2.",
          },
          {
            name: "Lab Tests",
            kind: "scan",
            who: "Pathology Lab",
            phoneAlert: "Dr Moyo ordered blood work. Head to the Lab — you're #2 in line.",
          },
          {
            name: "Buy Medicines",
            kind: "collect",
            who: "Dispensary",
            phoneAlert: "Prescription ready at the Pharmacy counter. Balance link sent.",
          },
        ],
      },
      {
        name: "Quick Follow-Up",
        subtitle: "No lab or vitals queue — straight to consultation and receipt.",
        ticket: "B-209",
        stages: [
          {
            name: "Arrival",
            kind: "arrive",
            who: "Door QR / Desk",
            phoneAlert: "Welcome back! Ticket B-209 · 1 patient ahead (~10 min wait).",
          },
          {
            name: "Consultation",
            kind: "service",
            who: "Dr Moyo · Room 2",
            phoneAlert: "Now calling B-209 to Consulting Room 2.",
          },
          {
            name: "Payment & Receipt",
            kind: "pay",
            who: "Front desk / Link",
            phoneAlert: "Visit complete. Pay balance securely here or at reception — tax invoice attached.",
          },
        ],
      },
      {
        name: "Vaccination / Lab Only",
        subtitle: "Fast-track nurse or lab visit without blocking doctor rooms.",
        ticket: "V-018",
        stages: [
          {
            name: "Online Payment & Intake",
            kind: "pay",
            who: "WhatsApp / Web",
            phoneAlert: "Confirmed & paid! Complete your 30-second allergy checklist before arriving.",
          },
          {
            name: "Nurse / Lab Bay",
            kind: "service",
            who: "Treatment Bay",
            phoneAlert: "Proceed directly to Bay 3 — zero doctor queue needed.",
          },
          {
            name: "Post-Visit Observation",
            kind: "wait",
            who: "Waiting Lounge",
            phoneAlert: "15-minute observation timer started. We'll notify you when you're free to leave.",
          },
          {
            name: "Cleared & Review",
            kind: "leave",
            who: "Auto SMS/WA",
            phoneAlert: "You're all set! Record saved and Google review link ready.",
          },
        ],
      },
    ],
  },
  desks: {
    title: "Two dashboards. Every role in sync.",
    lede: "Receptionists run the whole clinic flow from the Service Desk. Doctors, nurses, lab techs and pharmacists work inside My Desk — seeing only their assigned patients, intake summaries, vitals and prescriptions.",
    serviceDesk: {
      badge: "Service Desk · Dashboard for Receptionists",
      title: "Manage patient flow across the whole clinic",
      roles: ["Receptionists", "Triage Coordinators", "Practice Managers"],
      summary: "One command screen replaces clipboards, phone interruptions, and shouting down corridors. See every booked slot, walk-in ticket, payment status, and room wait time live.",
      features: [
        "Check in booked patients & QR walk-ins into one fair, service-routed line",
        "One-tap intake for older patients without smartphones or WhatsApp",
        "Track who is at Payments, Vitals, Doctor, Lab, or Pharmacy in real time",
        "Collect deposits/balances, issue invoices & chat directly with room staff",
      ],
    },
    myDesk: {
      badge: "My Desk · Dashboard for Doctors & Clinical Staff",
      title: "Manage only your assigned patients & clinical data",
      roles: ["Doctors", "Nurses", "Lab Techs", "Pharmacists"],
      summary: "When a doctor or nurse logs in to My Desk, they see only their upcoming appointments and walk-ins — with completed vitals, intake answers, notes, and prescriptions right beside the ticket.",
      features: [
        "Dedicated queue & schedule per doctor, room, lab bay, or dispensary counter",
        "Review completed vitals & custom intake form summaries before calling the patient in",
        "Write clinical notes, hand off prescriptions & review past patient visit history",
        "Trigger AI TV voice callout to your room & ping reception or pharmacy in-app",
      ],
    },
  },
  moats: {
    title: "What legacy clinic queues charge extra for — included.",
    lede: "Built for modern practices that want WhatsApp, AI voice callouts, and smart Google reviews without buying kiosks or switching EMRs.",
    items: [
      {
        icon: "whatsapp",
        stat: "24/7 AI Agent",
        title: "WhatsApp AI Assistant",
        body: "Patients book, check in, cancel, track wait times, view journey status, and pay deposits right inside WhatsApp.",
      },
      {
        icon: "tv",
        stat: "Zero PA hardware",
        title: "AI TV Voice Announcements",
        body: "Any smart TV becomes a ticket-only privacy board that chimes and calls numbers and room names aloud.",
      },
      {
        icon: "copilot",
        stat: "Live in a day",
        title: "AI Copilot Flow Setup",
        body: "Describe your rooms in plain English. Qmova Copilot builds your triage, consult, lab and dispensary steps with undo.",
      },
      {
        icon: "reviews",
        stat: "97% read reviews",
        title: "Smart Google Reviews",
        body: "Invite patients to leave a Google Business Profile review after smooth, low-wait visits — using your wait-time threshold.",
      },
    ],
  },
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
  vsLegacy: {
    title: "Skip the $5,000 hospital kiosk.",
    lede: "Legacy enterprise queue vendors sell proprietary hardware, multi-week technician rollouts, and SMS-only alerts. Qmova runs on screens you already own.",
    legacyTitle: "Legacy enterprise queue platforms",
    legacyPoints: [
      "$2,000–$6,000+ per proprietary floor-standing kiosk plus LED boards",
      "4–8 week on-site installation with vendor technicians & retainers",
      "One-way SMS only — no WhatsApp AI booking, status, or payments",
      "Basic ticket stubs with no My Desk notes, vitals view, or team chat",
      "Extra licensing fees for voice announcements, AI, or analytics",
    ],
    qmovaPoints: [
      "Existing tablet, QR door poster & any smart TV browser — zero capex",
      "AI Copilot sets up rooms & stages from the healthcare template in a day",
      "WhatsApp AI + Email + Web Push notifications on every stage",
      "Service Desk for reception + My Desk for doctors, nurses & pharmacy",
      "AI TV voice, custom per-location booking page, chat & GBP reviews included",
    ],
  },
  estimators: [
    {
      title: "What do empty slots cost you?",
      formula: "missedVisits",
      fields: missedVisitFields({
        bookingsLabel: "Booked appointments",
        valueLabel: "Average fee for a consultation",
        examples: [120, 2, 450],
      }),
      benchmarks: [B.clinicNoShow, B.textReminders, B.localReviews],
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
    { old: "Paper sign-in clipboard", with: "QR check-in + Service Desk" },
    { old: "Shouting names down the corridor", with: "Ticket-only AI TV voice + phone alert" },
    { old: "$2k–$6k+ kiosk & ticket printer", with: "Any tablet & smart TV you own" },
    { old: "Manual reminder calls & DMs", with: "WhatsApp AI booking & reminders" },
    { old: "Chasing staff across rooms", with: "My Desk + built-in team chat" },
    { old: "Forgetting to ask for reviews", with: "Google Business Profile smart invites" },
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
      { from: "customer", text: "Checked in — how many patients are ahead?" },
      { from: "system", text: "Ticket A-104 · 4 ahead" },
      { from: "business", text: "You're A-104 (~25 min). Please head to Nurse Station 1 first for vitals." },
    ],
    timeline: ["Booked online, deposit paid", "Reminder the day before", "Arrived, scanned in", "Consultation", "Balance paid at the desk", "Tax invoice sent"],
  },
};

export default clinics;
