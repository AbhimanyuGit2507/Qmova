import type { IndustryPack } from "./types";
import { B } from "./benchmarks";

const events: IndustryPack = {
  slug: "events",
  navName: "Events & Venues",
  card: "/media/industries/events/card.webp",
  seo: {
    title: "Event check-in app with QR codes and meal vouchers | Qmova",
    description:
      "Send guests one QR code for entry, dinner, drinks and the gift bag. Staff scan with their own phones, and a code that was used already is refused.",
    keywords: ["event check-in app", "QR code guest list", "event meal voucher system", "guest list app", "conference check-in"],
  },
  hero: {
    title: "Event check-in and meal vouchers on one QR code",
    lede: "One code gets a guest through the door, then to dinner, drinks and the gift bag. Staff scan with their own phones, and nothing is handed out twice.",
    note: "No scanners to hire. No commission per ticket.",
    label: "Tear off a stub. Then try to use it again.",
  },
  day: {
    title: "Gala night, 600 guests",
    photo: "/media/industries/events/scene-1.webp",
    alt: "A large hall set for a banquet under chandeliers",
    objectPosition: "45% 50%",
    rows: [
      { time: "18:00", before: "Three people with printed lists look for surnames.", after: "Guests hold up their code. One scan, and the name and party size are on the screen." },
      { time: "19:30", before: "A shoebox of meal vouchers, and an argument about who had two.", after: "Dinner is on the code. A second scan shows it was collected, and when." },
      { time: "22:00", before: "Someone guesses how many gift bags are left.", after: "You can see who has collected and who is still due." },
    ],
  },
  journey: [
    { name: "Invited", kind: "message", who: "Email or WhatsApp" },
    { name: "Entry", kind: "scan", who: "Gate" },
    { name: "Dinner", kind: "collect", who: "Buffet" },
    { name: "Drinks", kind: "collect", who: "Bar" },
    { name: "Gift bag", kind: "collect", who: "Exit table" },
  ],
  jobs: {
    title: "Everything a guest is owed, on one code",
    lede: "Most guest-list apps stop at the door. The meal, the drinks and the gift bag are usually where the night goes wrong.",
    items: [
      {
        title: "One scan, one portion",
        body: "Decide what each guest may collect: one dinner, three drinks, one gift bag. Every scan takes one off, and an empty allowance is refused.",
        picture: "wristband",
        points: ["Allowances grow with the size of the party", "The time of the first collection is shown", "Give out some now and the rest later"],
      },
      {
        title: "Guests find their own table",
        body: "Put one code on a banner at the door. Guests scan it, type their name and see the table for them and their whole family.",
        picture: "seat",
        points: ["Paste your guest list from Excel or WhatsApp", "Families are seated together for you", "Move people until the last minute, the banner stays the same"],
      },
      {
        title: "Doors that move",
        body: "Any phone with a camera can be a gate. Add a second gate at 18:15 by opening the scanner on one more phone.",
        picture: "scanner",
        points: ["Scan a code or search by name", "Walk-ups are added at the door", "Each gate and table sees its own list"],
      },
      {
        title: "Tickets paid before the night",
        body: "Sell places on your own page and send the code when the payment clears. Money goes into your own Stripe or Paystack account.",
        picture: "payment",
        points: ["Card, EFT with a slip, or pay at the door", "No commission per ticket", "One booking can cover the whole party"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/events/scene-2.webp",
    alt: "A long table laid for dinner with bright flowers",
    objectPosition: "60% 50%",
    title: "Different events, different stubs",
    lede: "Name the steps yourself. A conference day and a wedding have little in common after the front door.",
    items: [
      { name: "Gala or awards dinner", note: "Tables, dinner and a gift on the way out.", steps: ["Entry", "Dinner", "Drinks", "Gift bag"] },
      { name: "Conference", note: "Badge in the morning, lunch at noon.", steps: ["Registration", "Badge", "Lunch", "Certificate"] },
      { name: "Wedding", note: "Guests answer before the day, then find their family's table by name.", steps: ["Reply and meal", "Scan the banner", "Find the table", "Dinner"] },
      { name: "Staff day", note: "Everyone finds their bus by name. One meal and two drinks each, without paper vouchers.", steps: ["Find the bus", "Check in", "Meal", "Drinks", "Shirt"] },
      { name: "Graduation or school event", note: "Gown out, gown back.", steps: ["Register", "Gown", "Seated", "Return gown"] },
    ],
  },
  estimators: [
    {
      title: "How long until everyone is inside?",
      formula: "doorTime",
      fields: [
        { key: "guests", label: "Guests expected", example: 600, min: 1, max: 100000 },
        { key: "desks", label: "Check-in points", example: 3, min: 1, max: 100 },
        { key: "secondsByList", label: "Seconds per guest, finding names on a list", unit: "sec", example: 40, min: 1, max: 600 },
        { key: "secondsByScan", label: "Seconds per guest, scanning a code (time one at your door)", unit: "sec", example: 10, min: 1, max: 600 },
      ],
      benchmarks: [B.eventNoShow],
    },
  ],
  extras: [
    { title: "Reminders", body: "Sent a day and two hours before the start." },
    { title: "Replies and meals", body: "Guests say if they come, choose a meal and name any allergy. The kitchen gets one sheet with every table." },
    { title: "Staff access", body: "You decide which screens temporary staff can open." },
    { title: "Codes on WhatsApp", body: "Guests get their code in the chat they already use.", plan: "Growth" },
    { title: "Your logo and colours", body: "On the booking page and the guest's screen.", plan: "Growth" },
    { title: "Several venues", body: "Separate lists and staff for each one.", plan: "Plus" },
  ],
  limits: [
    "Tables are a list with names and seats, not a floor plan you draw. You can add a picture of the room.",
    "Scanning needs a connection. Test mobile signal at the venue first.",
    "It is not a ticket marketplace. You bring the audience.",
  ],
  questions: [
    { q: "What if the venue Wi-Fi is bad?", a: "Scanning needs a connection, so plan on mobile data from the phones doing the scanning and test it at the venue beforehand." },
    { q: "Can temporary staff learn it on the day?", a: "Yes. Scanning is one screen: point the camera and read the result." },
    { q: "Do you charge per ticket?", a: "There is no commission per ticket. Card payments through Stripe carry a small platform fee plus Stripe's own fee. Each plan has a daily limit on visits, so check it against your guest count." },
    { q: "I plan weddings for other people. Does each one get its own page?", a: "Yes. Each event has its own name, colours, photo and banner, and you can leave your own name off. The couple gets a private link to keep the guest list, without an account." },
    { q: "Can one code cover a whole table?", a: "Yes. A booking can include accompanying guests, and meal and drink allowances grow with the party." },
    { q: "What if a guest shares a screenshot of the code?", a: "The first scan counts. The next person to show the same code is told it was already used, and your staff see when." },
    { q: "Can I use it for one event only?", a: "Yes. Plans are monthly, and the trial lets you test the whole flow with your own team first." },
  ],
  start: {
    template: "Events & Invitations",
    steps: ["Name what guests collect, and how many each.", "Open the booking page, or add your guest list.", "Open the scanner on each phone and test one code."],
  },
  plan: { tier: "growth", why: "Up to 2,500 check-ins in a day, with codes sent on WhatsApp." },
  finalCta: { title: "Print nothing for the next one", body: "Set up the event, send yourself a code and scan it with your phone.", still: "/media/industries/events/poster.webp" },
  demo: {
    business: "Riverside Gala",
    service: "Gala dinner",
    staff: "Gate B",
    customer: "Naledi Dube",
    ticket: "G-412",
    point: "Gate B",
    wait: "No wait",
    ahead: 0,
    deposit: "R450",
    rows: [
      { id: "Arrived", who: "Checked in", note: "412" },
      { id: "Dinner", who: "Collected", note: "384" },
      { id: "Still due", who: "Registered", note: "188" },
      { id: "Gift bag", who: "Collected", note: "96" },
    ],
    chat: [
      { from: "business", text: "You're registered for Riverside Gala, Sat 18:00. Your code is below." },
      { from: "system", text: "Code sent" },
      { from: "customer", text: "Can my partner use the same code?" },
      { from: "business", text: "Yes. Your code covers 2 guests, with 2 dinners." },
    ],
    timeline: ["Registered, ticket paid", "Code sent by email or WhatsApp", "Scanned in at Gate B", "Dinner collected", "Gift bag collected", "Invoice sent"],
  },
};

export default events;
