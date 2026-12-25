import type { IndustryPack } from "./types";
import { B } from "./benchmarks";
import { walkAwayFields } from "./shared";

const retail: IndustryPack = {
  slug: "retail",
  navName: "Retail & Service Desks",
  card: "/media/industries/retail/card.webp",
  seo: {
    title: "Virtual queue for shops, opticians and service desks | Qmova",
    description:
      "Let customers hold their place on their phone and keep browsing. Qmova calls them when a desk is free and messages them again when the order is ready.",
    keywords: ["virtual queue for retail", "optician queue system", "shop queue management", "click and collect queue", "service desk queue"],
  },
  hero: {
    title: "A virtual queue that lets customers keep browsing",
    lede: "They scan, get a place, and carry on looking around. Their phone calls them when a desk is free, and again when the glasses or the order are ready.",
    note: "Works from a printed code and the counter computer you already have.",
    label: "Hold a place, then go and look at frames",
  },
  day: {
    title: "A Saturday on the shop floor",
    photo: "/media/industries/retail/scene-1.webp",
    alt: "Two shoppers looking through racks in a clothes shop",
    objectPosition: "40% 50%",
    rows: [
      { time: "10:00", before: "People stand in line beside the shelves, with their backs to them.", after: "They have a place on the phone and are still shopping." },
      { time: "12:30", before: "Someone gives up and leaves. Nobody notices.", after: "The list shows who is waiting and for how long, so you can open a second desk." },
      { time: "Thu 09:00", before: "Customers phone to ask whether their order has arrived.", after: "The collection step opened, and they were told to come in." },
    ],
  },
  journey: [
    { name: "Join", kind: "arrive", who: "Door code or desk" },
    { name: "Browse", kind: "wait", who: "Anywhere nearby" },
    { name: "Eye test", kind: "service", who: "Specialist" },
    { name: "Order", kind: "order", who: "Desk" },
    { name: "Pay", kind: "pay", who: "Desk" },
    { name: "Collect", kind: "collect", who: "A few days later" },
  ],
  jobs: {
    title: "Waiting time that sells something",
    lede: "People in a line look at the person in front. People with a place on their phone look at your shelves.",
    items: [
      {
        title: "A place without a line",
        body: "Customers scan the code at the door or at the desk. They see how many are ahead and get a call before their turn.",
        picture: "qr",
        points: ["No app to install", "Staff add anyone who asks at the desk", "Bookings and walk-ins in one list"],
      },
      {
        title: "A visit that ends next Thursday",
        body: "Glasses, alterations and orders finish days later. Add a collection step that opens after the days you set.",
        picture: "tracker",
        points: ["The same visit, not a second ticket", "A message when collection opens", "Scan the code to hand over the right order"],
      },
      {
        title: "Know when to open another desk",
        body: "See waiting times by hour and by service, so Saturday's staff plan is based on last Saturday.",
        picture: "analytics",
        points: ["Waiting and service time by desk", "People who left before their turn", "Export the figures"],
      },
    ],
  },
  kinds: {
    photo: "/media/industries/retail/scene-2.webp",
    alt: "A small shop with shirts on rails and shoes on the shelves",
    objectPosition: "50% 50%",
    title: "Shops where people wait for a person",
    lede: "If customers need someone's time, and not only the till, this is for you.",
    items: [
      { name: "Optometrist", note: "Test today, glasses in a few days.", steps: ["Join", "Eye test", "Frames", "Collect"] },
      { name: "Phone and electronics store", note: "Contracts, repairs and quick questions in separate lists.", steps: ["Join", "Consultant", "Set up", "Pay"] },
      { name: "Pharmacy counter", note: "Hand in the script and shop until it is ready.", steps: ["Join", "Being prepared", "Collect"] },
      { name: "Bridal and tailoring", note: "Booked fittings, with alterations in between.", steps: ["Fitting", "Alterations", "Second fitting", "Collect"] },
      { name: "Order collection desk", note: "A number for the parcel, not a line for the counter.", steps: ["Join", "Being fetched", "Collect"] },
      { name: "Returns and customer service", note: "Kept away from the tills on a busy day.", steps: ["Join", "Desk", "Done"] },
    ],
  },
  estimators: [
    {
      title: "What walks out of your door?",
      formula: "walkAways",
      fields: walkAwayFields({ walkInsLabel: "Customers who need a person", spendLabel: "Average sale or fee", examples: [60, 1, 350, 6] }),
      benchmarks: [B.leftLine],
    },
  ],
  extras: [
    { title: "Appointments", body: "Let customers book the specialist, not just turn up." },
    { title: "Now-serving screen", body: "On any TV or spare monitor with a browser." },
    { title: "Customer history", body: "Past visits and notes, for staff you allow to see them." },
    { title: "WhatsApp messages", body: "\u201cYou're next\u201d and \u201cready to collect\u201d in the chat.", plan: "Growth" },
    { title: "Review requests", body: "Every customer is asked the same way after the visit.", plan: "Growth" },
    { title: "Several shops", body: "A list for each one, and reports that compare them.", plan: "Plus" },
  ],
  limits: [
    "It is not a till, and it does not track stock.",
    "It does not count people walking in or out of the shop.",
    "It does not store prescriptions for lenses as an optical system would.",
  ],
  questions: [
    { q: "Will customers bother to scan?", a: "Many will. Those who don't can give their name at the desk, and staff add them in a few taps." },
    { q: "Does it replace my till?", a: "No. It manages who is next and the steps of the visit." },
    { q: "How does the later collection work?", a: "You choose how many days the step stays closed. When it opens, the customer is told and can come in with the same code." },
    { q: "Is it worth it for one small shop?", a: "The smallest plan covers one location. Try it on two Saturdays in the free trial and compare." },
    { q: "Can customers send documents or answers first?", a: "They can fill in a form on the phone before the desk, with the questions you write." },
    { q: "How long do new staff need to learn it?", a: "Each role has one main screen: who is next, call, done. Have them try it with test customers before a busy day." },
  ],
  start: {
    template: "Retail & Commerce",
    steps: ["List the services people wait for.", "Set the days until collection, if you have one.", "Put the code at the door and on the desk."],
  },
  plan: { tier: "growth", why: "One busy shop, with messages on WhatsApp and more than three steps in a visit." },
  finalCta: { title: "Give Saturday's line somewhere to go", body: "Print one code, stand it on the desk and see who scans.", still: "/media/industries/retail/poster.webp" },
  demo: {
    business: "Clearview Optometrists",
    service: "Eye test",
    staff: "Desk 2",
    customer: "Priya Naidoo",
    ticket: "C-17",
    point: "Desk 2",
    wait: "15 min",
    ahead: 2,
    deposit: "R0",
    rows: [
      { id: "C-15", who: "Booked 10:00", note: "Eye test" },
      { id: "C-16", who: "Walk-in", note: "Collection" },
      { id: "C-17", who: "Walk-in", note: "Just joined" },
    ],
    chat: [
      { from: "business", text: "You're C-17. About 15 minutes. Browse as long as you like." },
      { from: "business", text: "You're next. Please come to Desk 2." },
      { from: "system", text: "Collection opens in 5 days" },
    ],
    timeline: ["Joined from the door code", "Eye test", "Frames chosen", "Paid at the counter", "Ready message after 5 days", "Collected"],
    laterStep: "Collection opens in 5 days",
  },
};

export default retail;
