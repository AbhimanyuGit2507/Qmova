/**
 * One guide per feature. The public help pages and the setup guide in the
 * dashboard both read from here, so an answer is only ever written once.
 *
 * Words between ** ** are what people see on the screen. A test checks that
 * each of them really exists in the product (tests/unit/help-guides.spec.ts).
 */

export type HelpGroup = 'start' | 'customers' | 'day' | 'messages' | 'money' | 'team' | 'look' | 'connect';

export interface HelpGuide {
  /** Also the address: /help/<id>. The backend uses the same ids in setup-status.ts. */
  id: string;
  title: string;
  group: HelpGroup;
  /** One sentence: what it does for the business. */
  summary: string;
  minutes: number;
  /** Lowest paid plan that has it. Left out when every plan has it. The free trial has everything up to Growth. */
  plan?: 'Growth' | 'Plus' | 'Enterprise';
  /** Where it is set up in the dashboard. */
  href: string;
  /** The button that goes there. */
  action: string;
  /** What to have ready. */
  before?: string[];
  steps: string[];
  /** How to see for yourself that it works. */
  test: string[];
  problems?: { q: string; a: string }[];
  /** Needed before the first customer. */
  essential?: boolean;
  related?: string[];
}

export const HELP_GROUPS: { id: HelpGroup; title: string; lede: string }[] = [
  { id: 'start', title: 'Get ready to open', lede: 'What to do before your first customer.' },
  { id: 'customers', title: 'How customers join and book', lede: 'Your booking page, the QR poster and the tablet at the door.' },
  { id: 'day', title: 'Run the day', lede: 'Lines, stages, rooms and the lobby screen.' },
  { id: 'messages', title: 'Messages to customers', lede: 'WhatsApp, email, phone alerts and ratings.' },
  { id: 'money', title: 'Payments', lede: 'Take money online or at the desk, and pay for your plan.' },
  { id: 'team', title: 'Your team', lede: 'People, what they may open, and what they see.' },
  { id: 'look', title: 'Your own look', lede: 'Logo, colours and your own web address.' },
  { id: 'connect', title: 'Connect other systems', lede: 'Google Calendar, single sign-on, API keys and webhooks.' },
];

export const HELP_GUIDES: HelpGuide[] = [
  // ── Get ready to open ────────────────────────────────────────────────────
  {
    id: 'hours',
    title: 'Set your opening hours and holidays',
    group: 'start',
    essential: true,
    summary: 'Customers can only book, and only join the line by themselves, while you are open.',
    minutes: 3,
    href: '/dashboard/settings/branch?tab=hours',
    action: 'Set opening hours',
    steps: [
      'Open **Settings**, then **Opening hours**.',
      'Switch each day on or off and set the times. Press **Break** to add a lunch break.',
      'Is every day the same? Set Monday, then press **Copy to all**.',
      'Open **Holidays and closed days** and press **Add South African public holidays**, or add your own days.',
      'Press **Save branch**. With more than one branch, do this for each of them.',
    ],
    test: ['Open your booking page and choose a service. You should only see times inside your hours.'],
    problems: [
      {
        q: 'One service has other hours than the rest',
        a: 'Open the service, go to **Availability & Rules** and switch off **Use the location hours**. Then give the service its own hours.',
      },
      {
        q: 'Customers see times in the wrong time zone',
        a: 'Check **Timezone** under **Branch details**. All booking times follow that clock.',
      },
    ],
    related: ['services', 'booking-page'],
  },
  {
    id: 'services',
    title: 'Add your services and prices',
    group: 'start',
    essential: true,
    summary: 'A service is what people come in for. Each one has its own line, length and price.',
    minutes: 5,
    href: '/dashboard/services',
    action: 'Open services',
    steps: [
      'Open **Services** and press **Create Service**, or click a service we added for you when you signed up.',
      'Give it a name customers understand, and set **Duration (minutes)**. The waiting time customers see starts from this number.',
      'Add a price, or leave it empty when there is no set price.',
      'Choose how people get it: **Bookable online**, **Walk-in**, or both.',
      'Press **Save changes**.',
    ],
    test: ['Press **Copy link** on the service and open it on your phone. The name, length and price should be right.'],
    problems: [
      {
        q: 'Several people can help customers at the same time',
        a: 'Open the service, go to **Availability & Rules** and set **Customers at the same time** to the number of chairs, desks or tables.',
      },
      {
        q: 'You need time to clean up between customers',
        a: 'Set **Buffer after each visit (minutes)** on the same page.',
      },
    ],
    related: ['visit-stages', 'booking-page', 'deposits-and-fees'],
  },
  {
    id: 'team',
    title: 'Add your team',
    group: 'start',
    essential: true,
    summary: 'Everyone signs in as themselves and sees only what they need for their job.',
    minutes: 3,
    href: '/dashboard/settings/team',
    action: 'Add your team',
    before: ['The email address of each person.'],
    steps: [
      'Open **Settings**, then **Team**, and press **Add person**.',
      'Choose what they do: **Staff** serve their own customers, **Front desk manager** runs the Service Desk, **Admin** can change everything.',
      'Fill in their name, job title and email. Choose their branches and services, or leave these empty for all.',
      'Press **Send invitation**. The link in the email works for 3 days.',
    ],
    test: ['When they have signed in, their name says **Active** in your team list.'],
    problems: [
      {
        q: 'The email did not arrive',
        a: 'Ask them to look in the spam folder, or press **Resend** next to their name. You can also share the invitation by WhatsApp.',
      },
      {
        q: 'Someone works other hours than the branch',
        a: 'Press **Hours** next to their name. Customers who choose this person only see those times.',
      },
      { q: 'You work alone', a: 'Skip this step. As the owner you can do everything yourself.' },
    ],
    related: ['roles', 'my-desk'],
  },
  {
    id: 'first-visit',
    title: 'Practise with one visit',
    group: 'start',
    essential: true,
    summary: 'Play the customer once, from joining to done, before a real one walks in.',
    minutes: 5,
    href: '/dashboard/service-desk',
    action: 'Open the Service Desk',
    steps: [
      'Open the **Service Desk** and press **Walk-In**.',
      'Type your own name and phone number, choose a service and press **Add to the line**.',
      'Press **Call next**. You are now the customer being called.',
      'Open the ticket and press **Start**. When the service is done, press **Complete**.',
    ],
    test: ['Your visit moves from Waiting to Done, and you get a message on every channel you switched on.'],
    problems: [
      {
        q: 'You practise while you are closed',
        a: 'That works too. The button then says **Add anyway**.',
      },
      {
        q: 'You would rather look at an example first',
        a: 'Press **Try it with sample customers** on an empty Service Desk. They get no messages, and you can remove them with one click.',
      },
    ],
    related: ['qr-poster', 'lobby-screen'],
  },
  {
    id: 'qr-poster',
    title: 'Put up your QR poster',
    group: 'start',
    essential: true,
    summary: 'Walk-ins scan it with their phone camera and get a ticket. They do not need an app.',
    minutes: 2,
    href: '/dashboard/settings/workspace?tab=info',
    action: 'Print the poster',
    steps: [
      'Open **Settings**, then **Your business**, then **QR poster**.',
      'Press **Print the poster** and put it at eye level, by the door or the front desk.',
      'For a poster of one line only, open **Settings**, then **Lines and tickets**, and press **Print QR codes**.',
    ],
    test: ['Scan the poster with your own phone and join the line. Your ticket appears on the Service Desk within seconds.'],
    problems: [
      {
        q: 'Customers see that you are closed',
        a: 'Check your opening hours, and check that walk-ins are not paused at the top of the Service Desk.',
      },
    ],
    related: ['door-tablet', 'booking-page'],
  },

  // ── How customers join and book ──────────────────────────────────────────
  {
    id: 'booking-page',
    title: 'Take bookings online',
    group: 'customers',
    summary: 'Customers choose a service, a day and a time on your own page, day and night.',
    minutes: 4,
    href: '/dashboard/services',
    action: 'Choose bookable services',
    steps: [
      'Open **Services**, choose a service and switch on **Bookable online**.',
      'Go to **Availability & Rules**. Set **Time slot size** and **Book up to (days ahead)**.',
      'May customers pick who helps them? Switch on **Customers choose their staff member**.',
      'Press **Save changes**.',
      'Press **Displays & QR** in the menu and copy the link next to **Booking portal**. Put it on your website, in your Instagram profile and in your WhatsApp profile.',
    ],
    test: ['Open the link on your phone and book a time. The booking appears under **Schedule**.'],
    problems: [
      {
        q: 'You want to approve bookings first',
        a: 'Ask Copilot to turn on approval for bookings. New bookings then wait on the Service Desk until you press **Approve**.',
      },
      {
        q: 'A customer calls to book',
        a: 'Press **New Appointment** on the Schedule. The same rules are checked, so you cannot book two people in one place by mistake.',
      },
    ],
    related: ['hours', 'questions', 'deposits-and-fees', 'waitlist-and-limits'],
  },
  {
    id: 'questions',
    title: 'Ask questions before a visit',
    group: 'customers',
    summary: 'Customers answer them when they book, so your team is prepared.',
    minutes: 3,
    href: '/dashboard/settings/workspace?tab=customer&subtab=intake',
    action: 'Add questions',
    steps: [
      'For a question everyone gets: open **Settings**, **Your business**, **Customer experience**, then **Booking and check-in**.',
      'Add the question under **Questions for every customer** and choose the type of answer.',
      'For one service only: open the service, go to **Booking Page & Catalog** and add it under **Booking questions**.',
      'Press **Save changes**.',
    ],
    test: ['Book a time on your own page. You should see the question, and the answer should be on the ticket under **Their answers**.'],
    related: ['booking-page'],
  },
  {
    id: 'door-tablet',
    title: 'Put a tablet at the door',
    group: 'customers',
    summary: 'People without a phone in hand get a ticket on a tablet, on paper too if you have a receipt printer.',
    minutes: 5,
    href: '/dashboard/settings/workspace?tab=identity',
    action: 'Switch on self check-in',
    before: ['A tablet with a web browser and Wi-Fi.', 'For paper tickets: a receipt printer that is connected to the tablet.'],
    steps: [
      'Open **Settings**, then **Your business**, and switch on **Customers check in by themselves**. Press **Save changes**.',
      'Press **Back to dashboard**, then **Displays & QR** in the menu. For paper tickets, switch on **Print a paper ticket** first.',
      'Next to **Self check-in kiosk**, copy the link and open it on the tablet.',
      'Use the full screen or kiosk mode of the tablet so visitors cannot leave the page.',
    ],
    test: ['Join the line on the tablet. The ticket appears on the Service Desk, and on paper if you use a printer.'],
    problems: [
      {
        q: 'The link stopped working',
        a: 'Copy it again from **Displays & QR**. The link holds a key that belongs to your business.',
      },
    ],
    related: ['qr-poster', 'lobby-screen'],
  },
  {
    id: 'waitlist-and-limits',
    title: 'Limit your lines and keep a waitlist',
    group: 'customers',
    summary: 'Stop a line before it gets too long, and offer cancelled times to people who are waiting for one.',
    minutes: 3,
    href: '/dashboard/settings/lines',
    action: 'Set limits',
    steps: [
      'Open **Settings**, then **Lines and tickets**, and press **Change** on a line.',
      'Fill in **Most people waiting at once** and press **Save**. After that number, customers are asked to come later or book. Your team can still add people.',
      'For people who want a time that is taken: press **Back to dashboard**, open the **Schedule**, press **Waitlist** and add them.',
      'When a booking is cancelled, the first person on the waitlist who fits gets the offer by message.',
    ],
    test: ['Set the limit to 1, add one visitor, then try to join on your phone. Set the limit back when you are done.'],
    problems: [
      {
        q: 'You want to stop walk-ins shortly before closing',
        a: 'Open **Smart rules** in the branch settings and switch on **Stop walk-ins when the wait runs past closing**.',
      },
    ],
    related: ['booking-page', 'wait-alerts'],
  },

  // ── Run the day ──────────────────────────────────────────────────────────
  {
    id: 'visit-stages',
    title: 'Guide a visit through stages',
    group: 'day',
    summary: 'For visits with more than one stop, such as nurse, doctor and pharmacy. Everyone sees who is next.',
    minutes: 5,
    href: '/dashboard/services',
    action: 'Choose a service',
    steps: [
      'Open a service and go to **Visit Flow**.',
      'Press **Ready-made stages** to start from an example for your kind of business, or press **Add stage**.',
      'Click a stage to change its name, how long it takes, who does it and what the customer reads.',
      'Drag stages into the right order. Mark a stage as **Optional** when not everyone needs it.',
      'Press **Save changes**. Visits that already started keep their old stages.',
    ],
    test: ['Add yourself as a walk-in for this service and finish the first stage. Your ticket should show the next one.'],
    problems: [
      { q: 'A service needs only one stop', a: 'Then leave the stages out. Customers are served and completed.' },
      { q: 'The plan has a limit', a: 'On Basic a service can have 3 stages. From Growth there is no limit.' },
    ],
    related: ['services', 'rooms', 'my-desk'],
  },
  {
    id: 'lobby-screen',
    title: 'Show the line on a TV',
    group: 'day',
    summary: 'The screen shows who is being helped and calls the next person out loud.',
    minutes: 5,
    href: '/dashboard/settings/integrations?tab=announcements',
    action: 'Set up the lobby screen',
    before: ['A TV with a web browser, or a TV with a small computer or stick connected to it.'],
    steps: [
      'Open **Settings**, then **Lobby screen and voice**. Choose the colours and what the screen shows.',
      'Switch on **Call people out loud** if you want a voice, and press **Listen** to hear it.',
      'Press **Save changes**.',
      'Press **Back to dashboard**, then **Displays & QR** in the menu, copy the link next to **Lobby TV** and open it on the TV.',
      'Click once on the screen so that the browser lets it play sound.',
    ],
    test: ['Add a visitor and press **Call next**. The ticket appears on the screen within seconds.'],
    problems: [
      {
        q: 'You do not want names on the wall',
        a: 'Open **Settings**, **Your business**, **Customer experience**, **Look and words**. Under **Names on the lobby screen** choose **Ticket number only**.',
      },
      { q: 'There is no sound', a: 'Check the volume of the TV and click on the page once. Browsers stay silent until someone does.' },
      { q: 'You need one screen per department', a: 'Use **One department only** in **Displays & QR**.' },
    ],
    related: ['rooms', 'first-visit'],
  },
  {
    id: 'rooms',
    title: 'Tell customers where to go',
    group: 'day',
    summary: 'Add your rooms, counters or machines. When you call someone, their phone and the TV say where to go.',
    minutes: 2,
    href: '/dashboard/settings/operations?tab=resources',
    action: 'Add rooms',
    steps: [
      'Open **Settings**, then **Rooms and equipment**, and press **Add**.',
      'Give it the name on the door, such as Room 1, and choose the branch and services. Press **Save**.',
      'On a visit, choose the room under **Room or equipment** before you call.',
    ],
    test: ['Call a test visitor with a room chosen. The lobby screen should name the room.'],
    related: ['lobby-screen', 'visit-stages'],
  },
  {
    id: 'table-finder',
    title: 'Show people their table, room or bus',
    group: 'day',
    summary: 'People scan a banner, type their name or number and see only what is theirs. For weddings, dinners, exams, trips and orders to collect.',
    minutes: 10,
    href: '/dashboard/seating',
    action: 'Open Finder',
    before: ['Your list, in Excel, Google Sheets, Word or WhatsApp. For a wedding, a column for the family is useful. For an exam, a column for the student number.'],
    steps: [
      'Open **Settings**, then **Finder**, and press **Make a finder**. Choose what it is for, and every word on the page fits: tables, rooms, buses or counters.',
      'Press **Add a list** and paste your people. Check the first few names, then add them.',
      'Does nobody have a place yet? Press **Seat them for me**. Families stay together. Or choose people and move them yourself.',
      'On the second tab, tap a table, room or bus to give it its own name, and say where people find it.',
      'Under **Banner and links**, press **Print or save as PDF**. Put it where everyone comes in.',
    ],
    test: ['Scan the banner with your own phone, type a name from your list and see the table. Type only a surname and a name with a small mistake too.'],
    problems: [
      { q: 'I have to move people on the day', a: 'Move them on your phone. The banner stays the same, and they see the new table at once.' },
      { q: 'Can people see the whole list?', a: 'No. They type a name first, and see only that person and the family. Under **Settings** you can ask for a number or a private code instead. Then the page shows no names at all.' },
      { q: 'Some people have no phone', a: 'Open the page on a tablet at the door, and use **Print the list** for the person who welcomes them.' },
      { q: 'Two people have the same name', a: 'Give each of them a family. People with the same name are asked which one they are.' },
    ],
    related: ['guest-replies', 'qr-poster'],
  },
  {
    id: 'guest-replies',
    title: 'Ask guests if they come and what they eat',
    group: 'day',
    summary: 'Guests answer for their whole family on their phone. You see who comes, and the kitchen gets one sheet with meals and allergies.',
    minutes: 5,
    href: '/dashboard/seating',
    action: 'Open Finder',
    before: ['A finder for a wedding, a party or a dinner, with your guest list in it. A column for the phone number lets you write to guests on WhatsApp.'],
    steps: [
      'Open your list, choose **Replies and meals**, and press **Ask for answers**.',
      'Say by which day you want an answer, and add the meals guests can choose from.',
      'Press **Invite** next to a guest. WhatsApp opens with the words and the link filled in, and you press send. You can also put the link on the invitation.',
      'Do you plan for a couple? Under **Banner and links**, press **Make a private link** and send it to them. They keep the guest list themselves, without an account.',
      'A few days before, press **Print for the kitchen**: meals for each table, and who has an allergy.',
    ],
    test: ['Open the page on your own phone, answer for a guest, and look at the numbers under **Replies and meals**.'],
    problems: [
      { q: 'A guest wants to change the answer', a: 'They open the same page again. After the day you chose, only you can change it: tap the guest on the list.' },
      { q: 'Can other guests see an allergy?', a: 'No. Only your team and the hosts see it. Allergies and phone numbers are erased 30 days after the event.' },
      { q: 'Guests should not see the tables yet', a: 'Under **Replies and meals**, turn on the switch that keeps the tables secret until the day before.' },
      { q: 'I have the same event again', a: 'Press **Copy** at the top of the list. The tables and the look are copied, and you decide about the guests.' },
    ],
    related: ['table-finder'],
  },
  {
    id: 'wait-alerts',
    title: 'Get a warning when someone waits too long',
    group: 'day',
    summary: 'The ticket changes colour and the team gets a notice, so nobody is forgotten.',
    minutes: 2,
    href: '/dashboard/settings/sla',
    action: 'Add an alert',
    steps: [
      'Open **Settings**, then **Waiting time alerts**, and press **Add alert**.',
      'Give it a name. Fill in when a wait is long and when the team must be told, for example 15 and 30 minutes.',
      'Leave **For every service** on, or choose the services it is for. Press **Save alert**.',
      'To get an email as well, look at **Someone waits too long** under **Alerts and reports**.',
    ],
    test: ['Set 1 and 2 minutes, add a test visitor and wait. The ticket turns amber, then red. Then set your real times.'],
    related: ['email-alerts', 'waitlist-and-limits'],
  },
  {
    id: 'email-alerts',
    title: 'Get reports and alerts by email',
    group: 'day',
    summary: 'A daily report, and an email when someone waits too long, books, cancels or is not happy. Everybody chooses their own.',
    minutes: 2,
    href: '/dashboard/settings/alerts',
    action: 'Choose your emails',
    steps: [
      'Open **Settings**, then **Alerts and reports**. Owners start with the reports and the important alerts on.',
      'Choose **Right away**, **In a daily email** or **Off** for each one. It is saved as you choose.',
      'Set the hour under **Send the daily email at**. Switch on **Quiet hours** when you do not want alerts at night.',
      'Owners and admins can choose a team member at the top and set their emails for them.',
    ],
    test: ['Press **Send example** next to an alert. It arrives within a minute.'],
    problems: [
      { q: 'I get too many emails', a: 'Choose **In a daily email**, or press the link at the bottom of an email to stop only that kind.' },
      { q: 'An example does not arrive', a: 'Look in your spam folder. The page also shows the last emails, and whether one failed.' },
    ],
    related: ['wait-alerts', 'analytics'],
  },
  {
    id: 'analytics',
    title: 'Read your numbers',
    group: 'day',
    summary: 'See how long people wait, when it is busy and how your team is doing.',
    minutes: 2,
    href: '/dashboard/analytics',
    action: 'Open Analytics',
    steps: [
      'Open **Analytics** and choose **Today**, **Week** or **Month**.',
      'Look at **Average wait** and **Busiest hours** first. The dark blocks are the hours that need more people.',
      'For a short email every morning or every Monday, open **Settings**, then **Alerts and reports**.',
    ],
    test: ['Finish one visit and open Analytics. It should count under **Visits**.'],
    problems: [
      { q: 'You want to compare branches', a: 'That is part of the Plus and Enterprise plans. The comparison is on the same page.' },
    ],
    related: ['email-alerts', 'wait-alerts', 'ratings'],
  },
  {
    id: 'copilot',
    title: 'Ask Copilot to do it for you',
    group: 'day',
    summary: 'Type what you want in your own words: a booking, a price, new opening hours.',
    minutes: 2,
    href: '/dashboard/service-desk',
    action: 'Open the dashboard',
    steps: [
      'Press **Copilot** at the top of the dashboard.',
      'Type, for example: “Book Thandi for a haircut tomorrow at 10” or “We close at 3 on Fridays”.',
      'Copilot shows what it wants to change. Press **Confirm** or **Discard**. Nothing changes before you do.',
    ],
    test: ['Ask “Who is next?”. The answer should match your Service Desk.'],
    problems: [
      { q: 'It made a change you do not want', a: 'Press **Undo change** in the same conversation.' },
      { q: 'What can it see?', a: 'Only what the person who asks may see: their own branches and pages.' },
    ],
    related: ['booking-page', 'services'],
  },

  // ── Messages to customers ────────────────────────────────────────────────
  {
    id: 'email-news',
    title: 'Send news and offers by email',
    group: 'messages',
    plan: 'Growth',
    summary: 'Write to customers who asked for it: an offer, new hours, or a friendly word to people who have not come for a while.',
    minutes: 10,
    href: '/dashboard/marketing',
    action: 'Open Email news',
    before: ['The street address of your branch. By law every email with news shows who it is from.'],
    steps: [
      'Open **Customers** and press **Email news**. Under **Joining**, switch on **Show the box**. Customers can now tick it when they book, at the tablet and on their ticket.',
      'Do people already get news from you? Under **People** press **Add a list**. Only people who agreed to it, and say how they agreed.',
      'Press **Write an email** and start from an example. Change the words and look at it on the right.',
      'Under **Who gets it** choose everyone, or for example people whose last visit was long ago.',
      'Press **Send me an example** and read it on your phone. Then press **Send**, now or at a time you choose.',
    ],
    test: ['Book a visit yourself with the box ticked, confirm it in the email, and find yourself under **People**.'],
    problems: [
      { q: 'May I write to all my customers?', a: 'No. A visit is not a yes to news. They have to tick the box or have agreed in another way. Tickets and reminders are different and always arrive.' },
      { q: 'My email waits for a look', a: 'We read a first email from a trial, and emails to a big new list, before they go out. We email you when it is done.' },
      { q: 'Sending was paused', a: 'Too many addresses did not work, or people marked an email as spam. Tickets, codes and reminders still go out. Write to us and we look at it together.' },
    ],
    related: ['messages', 'ratings'],
  },
  {
    id: 'whatsapp',
    title: 'Connect WhatsApp',
    group: 'messages',
    plan: 'Growth',
    summary: 'Tickets, reminders and “it is your turn” go out from your own business number.',
    minutes: 15,
    href: '/dashboard/settings/integrations?tab=whatsapp',
    action: 'Connect WhatsApp',
    before: [
      'A phone number for your business that is not in use on the normal WhatsApp app.',
      'A payment card for WhatsApp. They charge you directly for some messages.',
    ],
    steps: [
      'Open **Settings**, then **WhatsApp**, and choose **Official WhatsApp Business**.',
      'Follow the steps on the screen. Do you see fields for account details? Copy the three details from WhatsApp Manager and press **Check and connect**.',
      'Add a payment method in WhatsApp Manager.',
      'We send your ready-made messages to WhatsApp for approval. Until they are approved, customers get an email when you have their address.',
    ],
    test: ['Type your own number under **Phone number for a test message** and press **Send test**.'],
    problems: [
      {
        q: 'You want to try it with the phone you already use',
        a: 'Choose **QR code scan**. It is quick, but the phone must stay switched on and online, and WhatsApp may stop a number it does not trust. For a busy business we advise the official way.',
      },
      {
        q: 'Messages do not arrive',
        a: 'Open **Message log** under Settings. It shows each message and why it was not delivered.',
      },
    ],
    related: ['whatsapp-assistant', 'messages'],
  },
  {
    id: 'whatsapp-assistant',
    title: 'Let WhatsApp answer by itself',
    group: 'messages',
    plan: 'Growth',
    summary: 'Customers can join the line, book, check in and cancel in a chat, also when you are closed.',
    minutes: 4,
    href: '/dashboard/settings/integrations?tab=whatsapp',
    action: 'Set up the assistant',
    before: ['WhatsApp must be connected first.'],
    steps: [
      'Open **Settings**, then **WhatsApp**, and switch on **Answer customers automatically**.',
      'Write a short **Welcome message** and tick what customers can do.',
      'Choose who gets the chat when a customer asks for a person.',
      'Press **Save changes**.',
    ],
    test: ['Send “hi” to your business number from another phone. You should get the welcome message and the choices.'],
    problems: [
      {
        q: 'You want to answer a customer yourself',
        a: 'Open the chat in the **Inbox** and type. The assistant stays quiet in that chat for the hours you set.',
      },
    ],
    related: ['whatsapp', 'booking-page'],
  },
  {
    id: 'messages',
    title: 'Choose which messages customers get',
    group: 'messages',
    summary: 'Confirmations, reminders and receipts, by email, WhatsApp or phone alert, in your own words.',
    minutes: 4,
    href: '/dashboard/settings/integrations?tab=matrix',
    action: 'Choose messages',
    steps: [
      'Open **Settings**, then **Messages**. For each message, choose how it goes out.',
      'Press **Edit** to change the words. You see the result next to it.',
      'Set **Quiet hours** so that nobody gets a reminder at night. “It is your turn” still goes out.',
      'Open **Email** and fill in **Replies go to**, so that answers from customers reach you.',
    ],
    test: ['On the **Email** page, press **Send test** and read the email on your phone.'],
    problems: [
      {
        q: 'Emails should come from your own address',
        a: 'Choose **Your own mailbox** on the **Email** page. This works on every plan. Sending from your whole domain is part of Enterprise.',
      },
      { q: 'A customer wants no more messages', a: 'They can reply STOP on WhatsApp or use the link in the email. We then stop at once.' },
    ],
    related: ['whatsapp', 'own-address'],
  },
  {
    id: 'ratings',
    title: 'Collect ratings and Google reviews',
    group: 'messages',
    plan: 'Growth',
    summary: 'Every customer is asked for 1 to 5 stars. A low score reaches you in private, so you can put it right.',
    minutes: 3,
    href: '/dashboard/settings/workspace?tab=customer&subtab=feedback',
    action: 'Set up ratings',
    before: ['The review link of your Google business profile.'],
    steps: [
      'Open **Settings**, **Your business**, **Customer experience**, then **After the visit**.',
      'Check that **Ask customers to rate their visit** is on.',
      'Paste your link into **Google review link (optional)**. All customers get this link, whatever score they gave. Google does not allow asking only the happy ones.',
      'Press **Save changes**.',
    ],
    test: ['Finish a visit in your own name and give 2 stars. An alert appears in your **Inbox**.'],
    related: ['messages', 'google-calendar'],
  },

  // ── Payments ─────────────────────────────────────────────────────────────
  {
    id: 'online-payments',
    title: 'Let customers pay online',
    group: 'money',
    summary: 'By card or instant EFT, paid out to your own bank account.',
    minutes: 5,
    href: '/dashboard/settings/payments',
    action: 'Connect your bank account',
    before: ['Your bank account number. Outside South Africa: a Stripe account.'],
    steps: [
      'Open **Settings**, then **Payments and tax**.',
      'Choose your bank, type the account number and press **Connect bank account**. Check the name we find.',
      'Switch on **Let customers pay online**.',
      'Open each service that must be paid online and choose **Pay online** or **Customer chooses**.',
      'Fill in your business and tax details. They are printed on every receipt.',
    ],
    test: ['Book a low-priced service yourself and pay. The payment appears under **Payments**. Then refund it there.'],
    problems: [
      { q: 'You only take cash or card at the desk', a: 'Leave this off. Press **Take payment** on the visit and choose how it was paid.' },
      {
        q: 'A customer who paid cancels',
        a: 'They can cancel on their ticket. You then see **Refund to decide** under **Payments**, and choose to refund them or keep the money.',
      },
    ],
    related: ['deposits-and-fees', 'services'],
  },
  {
    id: 'deposits-and-fees',
    title: 'Ask for a deposit, or a fee when people do not come',
    group: 'money',
    summary: 'Fewer empty chairs: customers pay part of the price when they book, or a fee when they cancel late.',
    minutes: 3,
    href: '/dashboard/services',
    action: 'Choose a service',
    before: ['The service needs a price. For deposits, online payments must be on.'],
    steps: [
      'Open the service and stay on **Basics & Payments**. Scroll down to **Deposit & cancellation**.',
      'Switch on **Ask for a deposit or charge fees**.',
      'Set **Free cancellation up to (hours before)**, the fees, and **Deposit when booking (%)**.',
      'Press **Save changes**. Customers see the rules before they book.',
    ],
    test: ['Book the service on your own page. The rules should be shown before you confirm.'],
    problems: [
      {
        q: 'Who collects the fee?',
        a: 'Qmova writes the fee down under **Payments**, **Deposits and fees**. Your team collects it, or lets the customer off.',
      },
    ],
    related: ['online-payments', 'booking-page'],
  },
  {
    id: 'plan',
    title: 'Choose or change your Qmova plan',
    group: 'money',
    summary: 'The free trial lasts 14 days and needs no card. Choose a plan before it ends to keep your lines open.',
    minutes: 2,
    href: '/dashboard/settings/billing',
    action: 'See your plan',
    steps: [
      'Open **Settings**, then **Your Qmova plan**. You see your limits and how much you use.',
      'Press **Choose a plan**, compare, and pay by card or instant EFT.',
      'For your invoices, press **Billing history**.',
    ],
    test: ['The page shows your new plan and the date until which it is paid.'],
    problems: [
      { q: 'You want a bigger plan', a: 'You can move up at any time.' },
      { q: 'You want a smaller plan', a: 'It starts when the period you paid for ends. Until then you keep what you have.' },
      {
        q: 'What happens at the daily limit?',
        a: 'We warn you as you get close. At the limit, no more visits can be added for that day until you upgrade.',
      },
    ],
  },

  // ── Your team ────────────────────────────────────────────────────────────
  {
    id: 'roles',
    title: 'Decide what each person can open',
    group: 'team',
    summary: 'Hide payments from one person, or let another change settings, without making them an admin.',
    minutes: 3,
    href: '/dashboard/settings/team',
    action: 'Open your team',
    steps: [
      'Open **Settings**, then **Team**, and press **Access** next to a person.',
      'Under **Pages they can open**, tick what they need.',
      'Choose their **Branches** and **Services**. Leave these empty for all.',
      'Press **Save**. It works from their next click.',
    ],
    test: ['Ask them to refresh the page. The menu should show only what you ticked.'],
    problems: [
      { q: 'What does each role start with?', a: 'Open **What each role can do** under Settings. It shows all roles side by side.' },
      { q: 'Someone leaves', a: 'Press **Remove** next to their name. They are signed out, and their past visits stay in your numbers.' },
    ],
    related: ['team', 'my-desk'],
  },
  {
    id: 'my-desk',
    title: 'Give each job its own screen',
    group: 'team',
    summary: 'A doctor needs patient notes, a receptionist needs the line. My Desk shows each person what they need.',
    minutes: 4,
    href: '/dashboard/settings/team?tab=staff-view',
    action: 'Choose layouts',
    steps: [
      'Open **Settings**, then **My Desk layouts**, and press **Add suggested layouts**.',
      'Press **Give to staff** on a layout and choose who uses it.',
      'To move or remove parts, press **Edit layout**.',
    ],
    test: ['Press **Switch to My Desk** in the menu, or ask a colleague to sign in. The new layout opens by itself.'],
    related: ['team', 'roles'],
  },
  {
    id: 'branches',
    title: 'Add another branch',
    group: 'team',
    plan: 'Plus',
    summary: 'Each branch has its own hours, lines, team and screen. You see them all in one place.',
    minutes: 5,
    href: '/dashboard/settings/operations?tab=locations',
    action: 'Add a branch',
    steps: [
      'Open **Settings**, then **Branches**, and press **Add branch**.',
      'Fill in the name, address and opening hours, and press **Create branch**.',
      'Add the services of this branch, and choose which people work there.',
      'Use the branch name at the top of the dashboard to switch between branches.',
    ],
    test: ['Open your booking page. Customers now choose a branch first.'],
    related: ['hours', 'roles', 'analytics'],
  },

  // ── Your own look ────────────────────────────────────────────────────────
  {
    id: 'branding',
    title: 'Use your own logo and colours',
    group: 'look',
    plan: 'Growth',
    summary: 'On your booking page, tickets, emails and lobby screen.',
    minutes: 3,
    href: '/dashboard/settings/workspace?tab=customer&subtab=portal',
    action: 'Add your logo',
    before: ['Your logo as a picture. A square one works best.'],
    steps: [
      'Open **Settings**, **Your business**, **Customer experience**, then **Look and words**.',
      'Switch on **Use your own logo and colours** and press **Upload a logo**.',
      'Choose your **Brand colour**. We pick black or white text, so buttons stay easy to read.',
      'Write the first words of your booking page if you like, and press **Save changes**.',
    ],
    test: ['Open your booking page on your phone. You should see your logo and colour.'],
    problems: [
      { q: 'You want no Qmova name at all', a: 'Switch on **Hide “Powered by Qmova”** on the same page. This is part of Plus and Enterprise.' },
    ],
    related: ['own-address', 'messages'],
  },
  {
    id: 'own-address',
    title: 'Use your own web address',
    group: 'look',
    plan: 'Enterprise',
    summary: 'Customers book at book.yourbusiness.co.za, and emails can come from your own domain.',
    minutes: 15,
    href: '/dashboard/settings/workspace?tab=customer&subtab=portal',
    action: 'Connect your address',
    before: ['The sign-in of the company where you bought your domain, such as Hostinger or GoDaddy.'],
    steps: [
      'Open **Settings**, **Your business**, **Customer experience**, then **Look and words**. Go to **Your own web address**.',
      'Type the address, for example book.yourbusiness.co.za. Do not use the address of your website itself.',
      'Under **Where did you buy the domain?**, choose the company. We show you which records to copy and where.',
      'Save the records there, come back and press **Check now**. We also check every few minutes and email you when it works.',
      'For email, open **Email** under Settings and choose **Your own domain**. It works the same way.',
    ],
    test: ['Open your new address. You should see your booking page with a padlock.'],
    problems: [
      { q: 'It still says “Not connected yet”', a: 'New records can take a few hours to reach the whole internet. Check that you copied them exactly.' },
      { q: 'Do old links keep working?', a: 'Yes. Your Qmova address keeps working too.' },
    ],
    related: ['branding', 'messages'],
  },

  // ── Connect other systems ────────────────────────────────────────────────
  {
    id: 'google-calendar',
    title: 'Connect Google Calendar and Google Maps',
    group: 'connect',
    summary: 'Bookings appear in your calendar, and when you are busy in Google nobody can book that time.',
    minutes: 4,
    href: '/dashboard/settings/integrations?tab=google',
    action: 'Connect Google',
    steps: [
      'Open **Settings**, then **Google**, and press **Connect Google**. Tick every box Google shows.',
      'Choose a calendar for each branch and press **Save changes**.',
      'For a booking button on Google Maps, press **Copy link** and paste it in your Google business profile, under Bookings.',
    ],
    test: ['Make a test booking and look in your calendar. Then block an hour in Google. That hour disappears from your booking page.'],
    problems: [
      {
        q: 'Who can read the bookings?',
        a: 'Everyone who can open that calendar sees the name, the service and the notes. For patients, use a calendar that is not shared.',
      },
    ],
    related: ['booking-page', 'ratings'],
  },
  {
    id: 'single-sign-on',
    title: 'Let staff sign in with your company account',
    group: 'connect',
    summary: 'For organisations with Microsoft Entra ID, Okta, Google Workspace or another identity provider.',
    minutes: 20,
    href: '/dashboard/settings/sso',
    action: 'Set up single sign-on',
    before: ['Someone from IT who can add an application to your identity provider.'],
    steps: [
      'Open **Settings**, then **Single sign-on**. Copy the values under **Values for your identity provider** into a new OIDC or SAML application there.',
      'Fill in the details you get back, and your **Allowed email domains**.',
      'Switch on **Enable single sign-on** and press **Save**.',
      'Test one sign-in before you switch on **Require SSO (turn off password and Google sign-in)**.',
    ],
    test: ['Sign out, choose **Continue with SSO** on the sign-in page and use your work email.'],
    problems: [
      { q: 'Your identity provider is down', a: 'The owner can always sign in with a password.' },
    ],
    related: ['team', 'roles'],
  },
  {
    id: 'api',
    title: 'Connect your own software with an API key',
    group: 'connect',
    plan: 'Enterprise',
    summary: 'Read visits, bookings, services and branches, and add or cancel visits.',
    minutes: 10,
    href: '/dashboard/settings/developer',
    action: 'Create an API key',
    before: ['A developer.'],
    steps: [
      'Open **Settings**, then **API keys and activity log**.',
      'Type a name, tick only what this key needs, and press **Create key**.',
      'Copy the key at once. It is not shown again.',
      'Send it as a bearer token to https://api.qmova.yqbuddy.com/public-api/v1/visits.',
    ],
    test: ['Call the address with your key. You should get your latest visits, 50 at a time.'],
    problems: [{ q: 'A key leaked', a: 'Press **Revoke key**. It stops working at once.' }],
    related: ['webhooks'],
  },
  {
    id: 'webhooks',
    title: 'Send visit updates to another system',
    group: 'connect',
    plan: 'Plus',
    summary: 'Your other software hears about it when a visit is made, called, finished or cancelled.',
    minutes: 10,
    href: '/dashboard/settings/integrations?tab=webhooks',
    action: 'Add a webhook',
    before: ['A developer, and an address that starts with https.'],
    steps: [
      'Open **Settings**, then **Webhooks**.',
      'Fill in **Web address of the other system** and press **Add webhook**.',
      'Copy the signing secret at once. The other system uses it to check that a call really comes from us.',
    ],
    test: ['Add a test visitor. The call appears in the list as **Delivered**.'],
    problems: [
      { q: 'A call failed', a: 'We try again by ourselves, with longer and longer breaks. The list shows how often we tried.' },
    ],
    related: ['api'],
  },
];

export const helpGuide = (id: string) => HELP_GUIDES.find((g) => g.id === id);

/** Text with **labels**, cut into plain and marked parts. */
export const guideParts = (text: string): { text: string; label: boolean }[] =>
  text
    .split('**')
    .map((part, i) => ({ text: part, label: i % 2 === 1 }))
    .filter((p) => p.text);

/** Guides that mention every word somebody typed, best match first. */
export function searchGuides(query: string, guides = HELP_GUIDES): HelpGuide[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return guides;
  const score = (g: HelpGuide) => {
    const title = g.title.toLowerCase();
    const near = `${g.summary} ${g.id.replace(/-/g, ' ')}`.toLowerCase();
    const all = [near, ...g.steps, ...g.test, ...(g.before ?? []), ...(g.problems ?? []).flatMap((p) => [p.q, p.a])]
      .join(' ')
      .toLowerCase();
    return words.reduce(
      (sum, w) => (sum < 0 ? sum : title.includes(w) ? sum + 5 : near.includes(w) ? sum + 3 : all.includes(w) ? sum + 1 : -1),
      0,
    );
  };
  return guides
    .map((guide) => ({ guide, points: score(guide) }))
    .filter((g) => g.points > 0)
    .sort((a, b) => b.points - a.points)
    .map((g) => g.guide);
}
