import type { IndustryPack } from "./types";
import { B } from "./benchmarks";

const repairShops: IndustryPack = {
  slug: "repair-shops",
  navName: "Auto & Repair Shops",
  card: "/media/industries/repair-shops/card.webp",
  seo: {
    title: "Auto repair status updates on WhatsApp for workshops | Qmova",
    description:
      "Keep customers posted without the phone calls. Move a job card in the workshop and the customer hears about the quote, the work and the pickup on WhatsApp.",
    keywords: ["auto repair status updates", "workshop job tracking", "car service booking system", "repair shop WhatsApp updates", "mechanic booking software"],
  },
  hero: {
    title: "Repair updates that answer \u201cis my car ready?\u201d",
    lede: "Your mechanic taps Done on the job card, and the customer gets a message. The quote, the work and the pickup all reach them without a call to the front desk.",
    note: "WhatsApp messages come with the Growth plan. Email updates come with every plan.",
    label: "You are the workshop. Move the job.",
  },
  day: {
    title: "One Polo, one Tuesday",
    photo: "/media/industries/repair-shops/scene-1.webp",
    alt: "A white car raised on a lift in a workshop",
    objectPosition: "60% 50%",
    rows: [
      { time: "08:00", before: "Six customers at the counter, and one book to write them in.", after: "Drop-offs booked a time, and the car's details are already on the job." },
      { time: "11:30", before: "The quote waits because the customer isn't picking up.", after: "It is in their messages. They answer when they are out of the meeting." },
      { time: "15:10", before: "You walk to the bay to find out if it's done.", after: "The job says ready, the customer knows, and the bill can be paid before they arrive." },
    ],
  },
  journey: [
    { name: "Drop-off", kind: "arrive", who: "Front desk" },
    { name: "Diagnosis", kind: "service", who: "Technician" },
    { name: "Quote", kind: "message", who: "Advisor" },
    { name: "Repair", kind: "service", who: "Bay" },
    { name: "Quality check", kind: "service", who: "Foreman" },
    { name: "Pay", kind: "pay", who: "Link or counter" },
    { name: "Collect", kind: "collect", who: "Front desk" },
  ],
  jobs: {
    title: "The front desk gets its day back",
    lede: "Qmova looks after the customer's side of the job. Parts, labour and stock stay in the system you use now.",
    items: [
      {
        title: "Every job in one place",
        body: "See what is in diagnosis, what is waiting for the customer and what is ready, without walking to the bay.",
        picture: "desk",
        points: ["Technicians see only their own jobs", "Start and Done, on a phone with greasy hands in mind", "Notes stay with the customer for next time"],
      },
      {
        title: "Quotes go where customers look",
        body: "Send the quote into the chat and get the answer in writing. Your advisor then moves the job to the workshop.",
        picture: "chat",
        points: ["Messages at the stages you choose", "Reply from one shared inbox", "Growth plan and above"],
      },
      {
        title: "Paid before the keys come out",
        body: "Send a payment link when the car is ready, or take cash, card machine or EFT at the counter. Either way it is on the job.",
        picture: "jobcard",
        points: ["Money goes to your own Stripe or Paystack account", "Attach an EFT slip to the payment", "The receipt is sent for you"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/repair-shops/scene-2.webp",
    alt: "Cars parked in a bright workshop",
    objectPosition: "50% 50%",
    title: "If it comes in broken, it fits",
    lede: "A fitment centre and a phone repairer have different stages. Rename them, or use fewer.",
    items: [
      { name: "Service workshop", note: "The full job, from drop-off to keys.", steps: ["Drop-off", "Diagnosis", "Quote", "Repair", "Collect"] },
      { name: "Tyre and exhaust fitment", note: "While-you-wait work, with a line people can see.", steps: ["Join", "Bay", "Pay"] },
      { name: "Panel beater", note: "Long jobs, where silence worries customers most.", steps: ["Assess", "Strip", "Spray", "Polish", "Collect"] },
      { name: "Car wash and detailing", note: "Customers shop until the car is dry.", steps: ["Join", "Wash", "Detail", "Collect"] },
      { name: "Phone and laptop repair", note: "Parts take days. A message closes the gap.", steps: ["Book in", "Diagnosis", "Parts", "Repair", "Collect"] },
      { name: "Appliance repair", note: "A quote before any work starts.", steps: ["Drop-off", "Quote", "Repair", "Collect"] },
    ],
  },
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
  extras: [
    { title: "Drop-off bookings", body: "Set how many cars you can take each morning." },
    { title: "Reminders", body: "Sent a day and two hours before the drop-off." },
    { title: "Phones and appliances too", body: "The job sheet asks for the make, the fault and the serial number." },
    { title: "Customer history", body: "What came in last time, and what you noted." },
    { title: "Waiting-room screen", body: "Job numbers and stages on any TV with a browser." },
    { title: "Review requests", body: "Every customer is asked the same way after collection.", plan: "Growth" },
    { title: "Several workshops", body: "Separate job lists for each one.", plan: "Plus" },
  ],
  limits: [
    "It does not track parts, stock or labour hours.",
    "Its job sheet covers the car or device, the work and the quote. It is not a full inspection report with photos.",
    "It does not schedule bays by itself. Your foreman decides.",
  ],
  questions: [
    { q: "Does it replace my workshop software?", a: "No. It handles the customer's side: booking, status, messages and payment." },
    { q: "Will my technicians use it?", a: "There is little to learn. They tap Start and Done on the job in front of them." },
    { q: "Do customers read the messages?", a: "In a US study of dealer-service customers, 68% wanted updates by text and 16% preferred a call. That was about text messages, so ask your own customers which they like." },
    { q: "Can I take payment before collection?", a: "Yes, by link. Or record cash, card machine or EFT at the counter." },
    { q: "Which number do the messages come from?", a: "Your own business number, once you connect it." },
    { q: "What if a job goes back a step?", a: "The advisor can send it back to an earlier stage or pass it to someone else." },
  ],
  start: {
    template: "Repairs & Automotive",
    steps: ["Rename the stages to match your workshop.", "Add your technicians and connect your WhatsApp number.", "Put one real job through before you add the rest."],
  },
  plan: { tier: "growth", why: "One workshop, ten staff and updates on WhatsApp." },
  finalCta: { title: "Put tomorrow's first job on it", body: "One car, one customer, one day. You will know by closing time.", still: "/media/industries/repair-shops/poster.webp" },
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
      { from: "system", text: "Advisor moved the job to the workshop" },
      { from: "business", text: "Ready for collection. Pay here to skip the counter." },
    ],
    timeline: ["Drop-off booked for 08:00", "Quote sent", "Approved, work started", "Quality check", "Payment link paid", "Keys collected"],
  },
};

export default repairShops;
