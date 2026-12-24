import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { FEE_ANSWER, missedVisitFields, walkAwayFields } from "./shared";

const restaurants: IndustryPack = {
  slug: "restaurants",
  navName: "Restaurants & Cafes",
  card: "/media/industries/restaurants/card.webp",
  seo: {
    title: "Restaurant waitlist and table booking with deposits | Qmova",
    description:
      "A restaurant waitlist guests join by QR code, a message when the table is ready, and deposits for large parties. No pagers to buy and no fee per cover.",
    keywords: ["restaurant waitlist app", "restaurant table booking system", "restaurant deposit booking", "QR code waitlist", "cafe queue system"],
  },
  hero: {
    title: "A restaurant waitlist guests can take next door",
    lede: "They scan the code at your door, see an honest wait, and have a drink somewhere. When the table is clear you tap once, and their phone tells them to come back.",
    note: "No pagers to charge. No fee per cover.",
    label: "Friday, 19:15. Every table is taken.",
  },
  day: {
    title: "One Friday night",
    photo: "/media/industries/restaurants/poster.webp",
    alt: "A dim dining room lit by round pendant lamps",
    objectPosition: "50% 40%",
    rows: [
      { time: "17:30", before: "The phone rings for bookings while you brief the floor.", after: "Guests have booked on your page. Tonight's list is already built." },
      { time: "19:15", before: "A crowd at the host stand, and some of it drifts off.", after: "They joined by scanning, saw the wait, and are at the bar next door." },
      { time: "20:00", before: "The table for eight never arrives.", after: "Large parties paid a deposit, and yesterday's reminder asked them to cancel if plans changed." },
    ],
  },
  journey: [
    { name: "Arrive", kind: "arrive", who: "Host stand" },
    { name: "Seated", kind: "service", who: "Host" },
    { name: "Order", kind: "order", who: "Server" },
    { name: "Kitchen", kind: "wait", who: "Kitchen" },
    { name: "Served", kind: "collect", who: "Server" },
    { name: "Bill", kind: "pay", who: "Server" },
  ],
  jobs: {
    title: "A calmer host stand",
    lede: "The list runs on the phone or tablet your host already holds.",
    items: [
      {
        title: "Guests join the list themselves",
        body: "A poster at the door does the work of the clipboard. Guests give a name and party size and see how many are ahead.",
        picture: "qr",
        points: ["Bookings and walk-ins in one list", "The host adds anyone who prefers to ask", "No app to install"],
      },
      {
        title: "\u201cYour table is ready\u201d, without shouting",
        body: "The page guests already have open tells them. On the Growth plan and above it also reaches them on WhatsApp.",
        picture: "chat",
        points: ["Guests can wait at the bar or next door", "The same message works for takeaway", "Guests can cancel, so you stop holding the table"],
      },
      {
        title: "Deposits for the big tables only",
        body: "Set one on a large-party booking, where a no-show really hurts, and leave a table for two free to book.",
        picture: "payment",
        points: ["A free-cancellation window you choose", "Late-cancel and no-show fees, or none", "Paid into your own Stripe or Paystack account"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/restaurants/scene-2.webp",
    alt: "A small café with wooden tables and a cushioned bench",
    objectPosition: "60% 50%",
    title: "From white tablecloths to a hatch in the wall",
    lede: "Keep the steps you use and delete the rest. A takeaway counter needs three.",
    items: [
      { name: "Sit-down restaurant", note: "Bookings, walk-ins and one honest list.", steps: ["Arrive", "Seated", "Order", "Kitchen", "Bill"] },
      { name: "Breakfast café", note: "Sunday's line, without the line.", steps: ["Scan", "Table ready", "Seated"] },
      { name: "Takeaway counter", note: "A pickup number on the TV instead of a shouted name.", steps: ["Order", "Kitchen", "Collect"] },
      { name: "Food truck or market stall", note: "Customers walk the market while you cook.", steps: ["Scan", "Being made", "Collect"] },
      { name: "Functions and group bookings", note: "Party size and deposit settled before the day.", steps: ["Deposit", "Arrive", "Seated", "Bill"] },
    ],
  },
  estimators: [
    {
      title: "What walks away from your door?",
      formula: "walkAways",
      fields: walkAwayFields({ walkInsLabel: "Walk-in parties", spendLabel: "Average spend per party", examples: [40, 1, 600, 6] }),
      benchmarks: [B.dinersWait],
    },
    {
      title: "What do no-show tables cost?",
      formula: "missedVisits",
      fields: missedVisitFields({ bookingsLabel: "Table bookings", valueLabel: "Average spend per booked table", examples: [120, 0.5, 900] }),
      benchmarks: [B.restaurantDeposit],
    },
  ],
  extras: [
    { title: "Pickup screen", body: "Ready numbers on any TV with a browser." },
    { title: "Guest notes", body: "Allergies, a birthday, the table they like." },
    { title: "Waiting times by hour", body: "See when you need a second host." },
    { title: "Bookings in WhatsApp", body: "The assistant offers free times while you are serving.", plan: "Growth" },
    { title: "Spoken calls", body: "The screen can read the pickup number aloud.", plan: "Growth" },
    { title: "Review requests", body: "Every guest is asked the same way after the visit.", plan: "Growth" },
  ],
  limits: [
    "It is not a till. Orders and stock stay in your point-of-sale system.",
    "It has no drawn table plan. The host works from the list.",
    "It is not a diner directory. Bookings come from your own link.",
  ],
  questions: [
    { q: "Won't deposits put guests off?", a: "Some, yes. In one US survey, 39% of diners said a no-show fee makes them less likely to book. That is why you choose where they apply, or leave them off." },
    { q: "Do you charge per cover?", a: `No. The price is the plan. ${FEE_ANSWER}` },
    { q: "Do guests need an app to join the waitlist?", a: "No. They scan the code with the phone's camera and a web page opens." },
    { q: "Does it work on the host's phone?", a: "Yes, on any phone, tablet or laptop with a browser." },
    { q: "Can it handle takeaway?", a: "Yes. Orders move through kitchen and collection, and the customer is told when it is ready." },
    { q: "Does it connect to my till?", a: "Not out of the box. The two run side by side." },
  ],
  start: {
    template: "Food & Beverage",
    steps: ["Set your booking hours and largest party size.", "Decide which bookings need a deposit.", "Print the door code for the host stand."],
  },
  plan: { tier: "growth", why: "One busy room, with table-ready messages and bookings on WhatsApp." },
  finalCta: { title: "Put the code on the door before Friday", body: "Start with the waitlist only. Add bookings and deposits when you want them.", still: "/media/industries/restaurants/scene-1.webp" },
  demo: {
    business: "The Lamp Room",
    service: "Dinner, party of 6",
    staff: "Sipho",
    customer: "Naidoo",
    ticket: "W-12",
    point: "Table 14",
    wait: "25 min",
    ahead: 3,
    deposit: "R600",
    rows: [
      { id: "W-09", who: "Party of 2", note: "Table ready" },
      { id: "W-10", who: "Booked 19:30, 4", note: "Arrived" },
      { id: "W-11", who: "Party of 3", note: "Waiting 14 min" },
      { id: "W-12", who: "Party of 6", note: "Just joined" },
    ],
    chat: [
      { from: "customer", text: "Table for 6 on Friday around 7?" },
      { from: "business", text: "We have 19:00 or 19:45 on Friday for 6." },
      { from: "customer", text: "19:45" },
      { from: "system", text: "Booked, Fri 19:45, 6 guests" },
      { from: "business", text: "Your table is ready. Please come to the host stand." },
    ],
    timeline: ["Booked online, deposit for 6", "Reminder on the day", "Arrived, seated", "Dinner", "Bill paid at the table", "Receipt sent"],
  },
};

export default restaurants;
