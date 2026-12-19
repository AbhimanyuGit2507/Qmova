import type { IndustryPack } from "./types";
import { B } from "./benchmarks";

const repairShops: IndustryPack = {
  slug: "repair-shops",
  navName: "Auto Service & Tech Repair",
  card: "/media/industries/repair-shops/card.webp",
  noun: { customer: "customer", customers: "customers", visit: "job", staff: "technicians" },
  seo: {
    title: "Workshop job status updates and booking by WhatsApp | Qmova",
    description:
      "Drop-off slots, clear job stages, a WhatsApp message at each one and a payment link when the car or device is ready.",
    keywords: [
      "auto repair shop software",
      "workshop job status updates",
      "car service booking system",
      "phone repair queue",
      "vehicle ready for collection message",
    ],
  },
  hero: {
    lines: ["Stop answering", "\u201cis it ready?\u201d", "all day."],
    lede: "Every job moves through clear stages. The customer gets a message at each one and a payment link when it is done, so the phone stops ringing and the car leaves the day it is finished.",
    note: "Works beside your invoicing software.",
    motif: { label: "Job 2231", value: "Ready for collection", detail: "15:10" },
    objectPosition: "50% 50%",
    alt: "",
  },
  day: [
    {
      time: "08:00",
      before: "Six drop-offs arrive together.",
      after: "They booked a drop-off slot. Walk-ins join the line from the door.",
    },
    {
      time: "11:30",
      before: "A job waits because nobody can reach the customer about the quote.",
      after: "The customer was messaged at the quote stage and replied on WhatsApp. The advisor marks it approved and the job moves on.",
    },
    {
      time: "16:00",
      before: "Finished cars sit in the yard.",
      after: "\u201cReady for collection\u201d went out with a payment link.",
    },
  ],
  journey: [
    { name: "Drop-off and inspection", kind: "arrive", who: "Service advisor" },
    { name: "Diagnosis and quote", kind: "form", who: "Technician" },
    { name: "In the workshop", kind: "service", who: "Bay 2" },
    { name: "Quality check", kind: "scan", who: "Foreman" },
    { name: "Collection and payment", kind: "pay", who: "Front desk" },
  ],
  jobs: [
    {
      title: "A stage board everyone can read.",
      body: "Every job sits at one stage, and the board shows them all. Technicians tap start and done on the job in front of them.",
      picture: "jobcard",
      points: ["Rename the stages to match your floor", "Bays or benches as separate lists", "Notes on each job"],
    },
    {
      title: "Messages that replace phone calls.",
      body: "The customer gets a WhatsApp message at each stage, where they already are. When they reply, it lands in one shared inbox.",
      picture: "chat",
      points: ["A message at the quote, in the workshop, and when it's ready", "One inbox for the whole team", "The cheaper channel first when the customer is watching the live page"],
    },
    {
      title: "Paid before pick-up.",
      body: "Send a payment link with the \u201cready\u201d message, or record cash, card machine or EFT at the counter.",
      picture: "payment",
      points: ["Payment link by WhatsApp", "Tax invoice with your number", "Refunds from the same screen"],
    },
  ],
  estimators: [
    {
      title: "What do status calls cost you?",
      formula: "phoneTime",
      fields: [
        { key: "callsPerDay", label: "\u201cIs it ready?\u201d calls", unit: "a day", example: 15, min: 1, max: 1000 },
        { key: "minutesEach", label: "Minutes each, including finding the job", unit: "min", example: 4, min: 1, max: 60 },
        { key: "hourlyCost", label: "Hourly cost of the person answering", money: true, example: 120, min: 1, max: 100000 },
        { key: "daysPerWeek", label: "Days open", unit: "a week", example: 6, min: 1, max: 7 },
      ],
      benchmarks: [B.serviceText],
    },
  ],
  statement: "By four o'clock I've had eleven calls asking if the car is ready.",
  objections: [
    {
      q: "Does it replace my workshop software?",
      a: "No. It handles the customer's side: booking, status, messages and payment.",
    },
    {
      q: "Will my technicians use it?",
      a: "Yes, because there is little to use. They tap start and done on the job in front of them.",
    },
    {
      q: "Do customers actually read the messages?",
      a: "They arrive on WhatsApp, where customers already are. A published US study found most service customers prefer text updates to calls.",
    },
    {
      q: "Can I take payment before collection?",
      a: "Yes, by link, or record cash, card machine or EFT at the counter.",
    },
    { q: "Phone and laptop repairs too?", a: "Yes. The stages are yours to rename." },
  ],
  replaces: [
    { old: "Whiteboard", with: "A stage board" },
    { old: "Status calls", with: "Automatic messages" },
    { old: "Chasing payment at collection", with: "A payment link" },
    { old: "Paper booking diary", with: "Drop-off slots" },
  ],
  start: {
    template: "Automotive & Mechanical",
    steps: [
      "Rename the stages to match your floor.",
      "Add your bays or benches.",
      "Send your first job update.",
    ],
  },
  plan: { tier: "growth", why: "One workshop with WhatsApp updates at every stage." },
  finalCta: { title: "Let the phone go quiet." },
  demo: {
    business: "Northside Motors",
    service: "Major service, Polo",
    staff: "Bay 2",
    customer: "J. van Wyk",
    ticket: "Job 2231",
    point: "Front desk",
    wait: "Ready 15:10",
    ahead: 0,
    deposit: "R3 480",
    rows: [
      { id: "2228", who: "Diagnosis", note: "Bay 1" },
      { id: "2229", who: "In the workshop", note: "Bay 3" },
      { id: "2230", who: "Quality check", note: "Foreman" },
      { id: "2231", who: "Ready", note: "Paid" },
    ],
    chat: [
      { from: "business", text: "Your Polo is in for diagnosis. We'll message you with the quote." },
      { from: "business", text: "Quote: R3 480 for the service and front pads. Shall we go ahead?" },
      { from: "customer", text: "Yes please" },
      { from: "system", text: "Approved by advisor" },
      { from: "business", text: "Ready for collection. Pay here to skip the counter." },
    ],
    timeline: ["Drop-off booked for 08:00", "Quote sent on WhatsApp", "Approved, work started", "Quality check", "Payment link paid", "Keys collected"],
  },
};

export default repairShops;
