import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { FEE_ANSWER, missedVisitFields } from "./shared";

const salons: IndustryPack = {
  slug: "salons",
  navName: "Salons, Barbers & Spas",
  card: "/media/industries/salons/card.webp",
  seo: {
    title: "Salon and barbershop booking with walk-in queue | Qmova",
    description:
      "Salon booking software with your own link, stylist choice, deposits on the services you pick, and a walk-in line for the barber chairs. No booking commission.",
    keywords: ["salon booking software", "barbershop walk-in queue", "salon deposit booking", "spa appointment system", "barber waitlist"],
  },
  hero: {
    title: "Salon bookings and walk-ins in one diary",
    lede: "Clients pick their stylist and time from your own link, and pay a deposit where you ask for one. Saturday walk-ins scan the mirror and wait at the café next door.",
    note: "No commission on bookings. Your client list stays yours.",
    label: "Watch a Saturday fill up",
  },
  day: {
    title: "The weekend, before and after",
    photo: "/media/industries/salons/scene-3.webp",
    alt: "Copper and black leather barber chairs in a brick-walled shop",
    objectPosition: "50% 60%",
    rows: [
      { time: "Fri 22:00", before: "You answer booking messages from your couch.", after: "Clients book themselves on your page. You wake up to a fuller diary." },
      { time: "Sat 11:00", before: "Walk-ins look in, see people waiting, and leave.", after: "They scan, see \u201cabout 40 minutes\u201d, and go for coffee until their phone calls them back." },
      { time: "Sat 14:00", before: "A two-hour colour doesn't turn up.", after: "Someone cancels in time, and the slot is offered to the next client on your waitlist." },
    ],
  },
  journey: [
    { name: "Arrive", kind: "arrive", who: "Front desk" },
    { name: "Consultation", kind: "form", who: "Stylist" },
    { name: "Treatment", kind: "service", who: "Chair" },
    { name: "Processing", kind: "wait", who: "Timer" },
    { name: "Finish", kind: "service", who: "Stylist" },
    { name: "Pay", kind: "pay", who: "Front desk" },
  ],
  jobs: {
    title: "Fewer empty chairs, fewer late-night messages",
    lede: "Everything a client needs before they sit down, on a link that shows only your salon.",
    items: [
      {
        title: "They book their stylist, not just a time",
        body: "Each stylist's hours and breaks are respected, so clients see only the times that are really free.",
        picture: "calendar",
        points: ["One link for your Instagram bio", "Two-way sync with Google Calendar", "A waitlist for full days"],
      },
      {
        title: "Deposits where a no-show hurts",
        body: "Set a deposit for each service. A two-hour colour, yes. A fringe trim, no.",
        picture: "payment",
        points: ["Refundable inside your free-cancellation window", "Late-cancel and no-show fees you decide", "Paid into your own Stripe or Paystack account"],
      },
      {
        title: "Clients can book in WhatsApp",
        body: "On the Growth plan the assistant checks the diary, offers free times and sends the deposit link, also when you are closed.",
        picture: "chat",
        points: ["It only offers times your diary has", "You can step into any chat", "Reminders go out by themselves"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/salons/scene-2.webp",
    alt: "Folded towels beside a candle in a treatment room",
    objectPosition: "20% 50%",
    title: "Every chair works differently",
    lede: "A colour needs time to develop. A fade doesn't. Give each service its own steps and its own length.",
    items: [
      { name: "Hair salon", note: "Colour develops on a timer, and the client's page counts it down.", steps: ["Arrive", "Consultation", "Colour", "Developing", "Finish"] },
      { name: "Barbershop", note: "Mostly walk-ins, a few regulars who book.", steps: ["Scan in", "Chair", "Pay"] },
      { name: "Nail bar", note: "Know which station opens next.", steps: ["Arrive", "Station", "Drying", "Pay"] },
      { name: "Spa", note: "Allergies and preferences noted before the room.", steps: ["Arrive", "Form", "Treatment", "Pay"] },
      { name: "Brows, lashes and skin", note: "Short slots back to back, with a consent form.", steps: ["Form", "Treatment", "Pay"] },
    ],
  },
  estimators: [
    {
      title: "What does an empty chair cost?",
      formula: "missedVisits",
      fields: missedVisitFields({ bookingsLabel: "Bookings", valueLabel: "Average booking value", examples: [80, 1, 400] }),
      benchmarks: [B.salonNoShow, B.localReviews],
    },
  ],
  extras: [
    { title: "Client history", body: "Past visits and notes, such as the shade used last time." },
    { title: "Each stylist's own day", body: "They see their own clients: who is next, start, done." },
    { title: "Receipts", body: "Sent after payment, with your tax number on them." },
    { title: "Your logo and colours", body: "On the booking page and on the client's screen.", plan: "Growth" },
    { title: "Review requests", body: "Every client gets the same link to your Google profile.", plan: "Growth" },
    { title: "Several salons", body: "A booking page and diary for each one.", plan: "Plus" },
  ],
  limits: [
    "It is not a marketplace. It won't send you strangers, or show clients the salon next door.",
    "It does not calculate stylists' commission or pay.",
    "It does not count product stock.",
  ],
  questions: [
    { q: "Do you take a cut of each booking?", a: FEE_ANSWER },
    { q: "Will deposits upset my regulars?", a: "You choose which services need one. Many salons ask only for long or expensive ones." },
    { q: "Can clients book through WhatsApp?", a: "Yes, on the Growth plan and above. The assistant checks your diary and books the slot." },
    { q: "How do walk-ins work in a barbershop?", a: "They scan a code on the mirror or the door, see how many are ahead, and get a message before their turn. No app." },
    { q: "Who owns my client list?", a: "You do. The owner can download it as a spreadsheet whenever they like." },
    { q: "Can a stylist see everyone's clients?", a: "Only if you allow it. You decide what each role can see." },
  ],
  start: {
    template: "Beauty & Wellness",
    steps: ["Add your services, prices and how long each one takes.", "Add your stylists and their hours.", "Put the link in your Instagram bio and the code on the mirror."],
  },
  plan: { tier: "growth", why: "One salon with a full team, your own logo on the page, and bookings in WhatsApp." },
  finalCta: { title: "Have your link ready for this Saturday", body: "Add your services and stylists, then share the link. You can change anything later.", still: "/media/industries/salons/poster.webp" },
  demo: {
    business: "Studio Nine Hair",
    service: "Colour and cut",
    staff: "Thandi",
    customer: "Aisha Patel",
    ticket: "S-23",
    point: "Chair 3",
    wait: "40 min",
    ahead: 3,
    deposit: "R250",
    rows: [
      { id: "S-20", who: "Booked 11:00", note: "In the chair" },
      { id: "S-21", who: "Walk-in", note: "Waiting 18 min" },
      { id: "S-22", who: "Booked 11:30", note: "Checked in" },
      { id: "S-23", who: "Walk-in", note: "Just joined" },
    ],
    chat: [
      { from: "customer", text: "Hi, anything with Thandi on Saturday?" },
      { from: "business", text: "Thandi has 10:30 or 14:30 on Saturday." },
      { from: "customer", text: "14:30 please" },
      { from: "system", text: "Booked, Sat 14:30" },
      { from: "system", text: "Deposit link sent" },
    ],
    timeline: ["Booked online, R250 deposit", "Reminder the day before", "Arrived, checked in", "Colour and cut", "Balance paid at the desk", "Receipt sent"],
  },
};

export default salons;
