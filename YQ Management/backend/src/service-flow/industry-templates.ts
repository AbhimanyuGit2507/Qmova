/**
 * The ready-made stages for each industry.
 *
 * Customers read these names on their ticket, so they are short and plain, and
 * each one is something a person really does. A stage ends when staff say so:
 * only a stage that is purely a matter of time (hair colour developing) runs on
 * a timer. Rooms and desks are left for the business to fill in.
 */

export interface StepTemplateData {
  stepOrder: number;
  name: string;
  description?: string;
  type: string;
  trigger: string;
  isOptional?: boolean;
  /** Job titles that do this stage. Ignored while nobody on the team has one. */
  allowedStaffRoles?: string[];
  requiresQrScan?: boolean;
  requiresStaffAction?: boolean;
  entitlementUnit?: string;
  entitlementFormula?: string;
  entitlementFixed?: number;
  allowPartialRedemption?: boolean;
  preventDoubleRedemption?: boolean;
  customerInstruction?: string;
  staffInstruction?: string;
  notifyCustomerOnActivation?: boolean;
  outcomeOptions?: string[];
  /** Results that send the visit somewhere other than the next stage, by stage name. */
  goTo?: Record<string, string>;
  expectedDuration?: number; // In minutes
  orderItems?: any[];
  orderMultiSelect?: boolean;
  orderShowPrices?: boolean;
}

export interface FlowTemplate {
  key: string;
  name: string;
  description: string;
  industry: string; // Top-level industry vertical
  businessTypes: string[]; // Matching tags for search/onboarding
  steps: StepTemplateData[];
}

type Stage = Omit<StepTemplateData, 'stepOrder'>;

/** Work done by staff, who finish the stage themselves. */
const work = (
  name: string,
  minutes: number,
  customerInstruction: string,
  staffInstruction: string,
  more: Partial<Stage> = {},
): Stage => ({
  name,
  type: 'SERVICE',
  trigger: 'MANUAL_STAFF',
  requiresQrScan: false,
  requiresStaffAction: true,
  notifyCustomerOnActivation: false,
  expectedDuration: minutes,
  customerInstruction,
  staffInstruction,
  ...more,
});

/** Something handed to the customer, who is told when it is ready. */
const handOver = (
  name: string,
  entitlementUnit: string,
  customerInstruction: string,
  staffInstruction: string,
  more: Partial<Stage> = {},
): Stage => ({
  name,
  type: 'COLLECTION',
  trigger: 'MANUAL_STAFF',
  requiresQrScan: false,
  requiresStaffAction: true,
  notifyCustomerOnActivation: true,
  entitlementUnit,
  entitlementFixed: 1,
  preventDoubleRedemption: true,
  customerInstruction,
  staffInstruction,
  ...more,
});

const optional = { isOptional: true };
/** Handed out once per guest, so the pass is scanned. */
const scanned = { requiresQrScan: true };

const inOrder = (stages: Stage[]): StepTemplateData[] =>
  stages.map((s, i) => ({ ...s, stepOrder: i + 1 }));

export const INDUSTRY_TEMPLATES: FlowTemplate[] = [
  {
    key: 'healthcare',
    name: 'Healthcare & Medical Services',
    description:
      "From the nurse to the doctor, tests and medicine. Remove the stages you don't need.",
    industry: 'Healthcare',
    businessTypes: [
      'hospital',
      'clinic',
      'gp',
      'doctor',
      'dentist',
      'specialist',
      'physio',
      'pharmacy',
      'medical',
      'health',
    ],
    steps: inOrder([
      work(
        'Nurse check',
        10,
        'A nurse will check your blood pressure, temperature and weight.',
        'Record the vital signs. Tell the doctor straight away if anything looks urgent.',
        { allowedStaffRoles: ['Nurse'] },
      ),
      work(
        'Doctor',
        20,
        'The doctor will see you now.',
        'Examine the patient and write up your notes.',
        { allowedStaffRoles: ['Doctor'] },
      ),
      work(
        'Tests',
        15,
        'Please go for your test or scan. Staff will show you where.',
        'Take the samples or do the scan.',
        optional,
      ),
      work(
        'Results',
        10,
        'The doctor will go through your results with you.',
        'Go through the results and agree what happens next.',
        { ...optional, allowedStaffRoles: ['Doctor'] },
      ),
      work(
        'Treatment',
        25,
        'Please go to the treatment room.',
        'Do the treatment and note what you used.',
        optional,
      ),
      handOver(
        'Medicine',
        'medicine packet',
        'Your medicine is ready. Please collect it at the dispensary.',
        'Check the name and the prescription, then hand over the medicine.',
        optional,
      ),
    ]),
  },
  {
    key: 'food_and_beverage',
    name: 'Food & Beverage',
    description:
      'Take the order, prepare it, and tell the customer when it is ready.',
    industry: 'Food & Beverage',
    businessTypes: [
      'restaurant',
      'fastfood',
      'fast food',
      'cafe',
      'cafeteria',
      'catering',
      'food truck',
      'diner',
      'bistro',
      'bakery',
      'canteen',
    ],
    steps: inOrder([
      work(
        'Your table',
        5,
        'Your table is ready. Please follow your host.',
        'Seat the guests and give them a menu.',
        optional,
      ),
      {
        ...work(
          'Order',
          5,
          'Choose what you would like.',
          'Check the order with the customer.',
          optional,
        ),
        type: 'ORDER',
        orderMultiSelect: true,
        orderShowPrices: true,
        orderItems: [
          {
            id: 'item_main',
            name: 'Example main',
            price: 12000,
            currency: 'ZAR',
          },
          {
            id: 'item_drink',
            name: 'Example drink',
            price: 3000,
            currency: 'ZAR',
          },
        ],
      },
      work(
        'Preparing your order',
        10,
        'We are preparing your order. We will let you know when it is ready.',
        'Finish this stage when the order is ready to hand over.',
      ),
      handOver(
        'Ready to collect',
        'order',
        'Your order is ready. Please collect it at the counter.',
        'Check the ticket number and hand over the order.',
      ),
    ]),
  },
  {
    key: 'government_and_civic',
    name: 'Government & Civic Services',
    description:
      'Check the papers, take the photo and fingerprints, and hand over the document.',
    industry: 'Government & Civic',
    businessTypes: [
      'government',
      'gov',
      'visa',
      'embassy',
      'post office',
      'licensing',
      'dmv',
      'municipal',
      'civic',
      'home affairs',
      'social services',
      'public sector',
      'tax office',
    ],
    steps: inOrder([
      work(
        'Document check',
        5,
        'Please have your ID and forms ready to show.',
        'Check that every form and copy is there before the customer goes on.',
        { outcomeOptions: ['All in order', 'Something is missing'] },
      ),
      work(
        'Photo and fingerprints',
        10,
        'Please go to the photo and fingerprint station.',
        'Take the photo, fingerprints and signature.',
        optional,
      ),
      work(
        'Counter',
        15,
        'Please go to the counter.',
        'Capture the application and take any fee.',
      ),
      work(
        'Approval',
        10,
        'Your application is being checked.',
        'Check the file and approve it, or say what is missing.',
        optional,
      ),
      handOver(
        'Collect your document',
        'document',
        'Your document is ready. Please bring your ID.',
        'Check the ID, then hand over the document.',
        optional,
      ),
    ]),
  },
  {
    key: 'events_and_invitations',
    name: 'Events & Invitations',
    description: 'Welcome guests and hand out what each one is entitled to.',
    industry: 'Events & Invitations',
    businessTypes: [
      'event',
      'wedding',
      'party',
      'graduation',
      'conference',
      'gala',
      'concert',
      'exhibition',
      'birthday',
      'corporate event',
      'sports event',
      'festival',
    ],
    steps: inOrder([
      handOver(
        'Wristband',
        'wristband',
        'Welcome! Please collect your wristband at the entrance.',
        'Scan the pass and hand over the wristband.',
        scanned,
      ),
      work(
        'Find your seat',
        5,
        'A host will show you to your seat.',
        'Show the guest to their seat.',
        optional,
      ),
      handOver(
        'Meal',
        'meal',
        'Show your pass to collect your meal.',
        'Scan the pass and serve one meal.',
        { ...optional, ...scanned, allowPartialRedemption: true },
      ),
      handOver(
        'Drinks',
        'drink',
        'Show your pass at the bar.',
        'Scan the pass and serve the drink.',
        {
          ...optional,
          ...scanned,
          entitlementFixed: 2,
          allowPartialRedemption: true,
        },
      ),
      handOver(
        'Gift bag',
        'gift bag',
        'Please collect your gift bag before you leave.',
        'Scan the pass and hand over one gift bag.',
        { ...optional, ...scanned },
      ),
    ]),
  },
  {
    key: 'beauty_and_wellness',
    name: 'Beauty & Wellness',
    description:
      'For longer visits such as colour. A simple cut or treatment needs no stages.',
    industry: 'Beauty & Wellness',
    businessTypes: [
      'salon',
      'barbershop',
      'barber',
      'spa',
      'nail',
      'nails',
      'massage',
      'beauty',
      'lash',
      'brow',
      'tattoo',
      'tanning',
      'grooming',
      'wellness',
    ],
    steps: inOrder([
      work(
        'Consultation',
        10,
        'Your stylist will talk through what you would like.',
        'Agree the look, the products and the price.',
      ),
      work(
        'Colour or treatment',
        45,
        'Sit back and relax.',
        'Apply the colour or do the treatment.',
      ),
      {
        ...work(
          'Colour developing',
          35,
          'Your colour is developing. We will come and check on you.',
          'Check the colour. You can finish early if it is ready.',
          optional,
        ),
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresStaffAction: false,
      },
      work(
        'Wash and finish',
        30,
        'Time to wash, dry and style.',
        'Wash, dry and style. Add any products sold to the bill.',
      ),
    ]),
  },
  {
    key: 'hospitality_and_accommodation',
    name: 'Hospitality & Accommodation',
    description: 'Get the room ready, hand over the key, and check guests out.',
    industry: 'Hospitality & Accommodation',
    businessTypes: [
      'hotel',
      'guesthouse',
      'lodge',
      'bnb',
      'b&b',
      'resort',
      'motel',
      'accommodation',
      'hostel',
      'conference hotel',
      'boutique hotel',
    ],
    steps: inOrder([
      work(
        'Getting your room ready',
        20,
        'We are getting your room ready. We will let you know when you can go up.',
        'Finish this stage when the room is clean and checked.',
        optional,
      ),
      handOver(
        'Room key',
        'room key',
        'Your room is ready. Please collect your key at reception.',
        'Check the booking and ID, then hand over the key.',
      ),
      handOver(
        'Breakfast',
        'breakfast',
        'Show your pass at breakfast.',
        'Scan the pass and seat the guest.',
        { ...optional, ...scanned },
      ),
      work(
        'Check-out',
        5,
        'Please return your key at reception.',
        'Take back the key and settle the bill.',
      ),
    ]),
  },
  {
    key: 'finance_and_insurance',
    name: 'Finance & Insurance',
    description: 'Check the ID, advise the client, approve and sign.',
    industry: 'Finance & Insurance',
    businessTypes: [
      'bank',
      'banking',
      'insurance',
      'forex',
      'financial',
      'broker',
      'investment',
      'microfinance',
      'credit union',
      'building society',
    ],
    steps: inOrder([
      work(
        'ID check',
        5,
        'Please have your ID and proof of address ready.',
        'Check the ID and proof of address.',
      ),
      work(
        'Consultation',
        30,
        'A consultant will see you now.',
        'Go through the options and complete the application.',
      ),
      work(
        'Approval',
        15,
        'Your application is being checked.',
        'Check the application and record the decision.',
        { ...optional, outcomeOptions: ['Approved', 'Declined'] },
      ),
      work(
        'Sign',
        10,
        'Please come and sign your documents.',
        'Go through the documents and get them signed.',
        optional,
      ),
      handOver(
        'Collect card or documents',
        'package',
        'Your card or documents are ready. Please bring your ID.',
        'Check the ID, then hand over the package.',
        optional,
      ),
    ]),
  },
  {
    key: 'fitness_and_recreation',
    name: 'Fitness & Recreation',
    description: 'Hand out lockers or equipment and run the session.',
    industry: 'Fitness & Recreation',
    businessTypes: [
      'gym',
      'fitness',
      'swimming pool',
      'tennis',
      'squash',
      'yoga',
      'crossfit',
      'sports center',
      'recreation',
      'personal training',
      'pilates',
    ],
    steps: inOrder([
      handOver(
        'Locker and towel',
        'locker and towel',
        'Please collect your locker key and towel.',
        'Hand over the locker key and towel.',
        optional,
      ),
      work(
        'Session',
        60,
        'Your session is starting.',
        'Run the session and finish this stage at the end.',
      ),
      work(
        'Return equipment',
        5,
        'Please hand in your equipment before you leave.',
        'Check that everything came back.',
        optional,
      ),
    ]),
  },
  {
    key: 'automotive_and_mechanical',
    name: 'Car Service & Repair',
    description:
      'From handing in the car to collecting the keys, with a quote the customer agrees to.',
    industry: 'Repairs & Automotive',
    businessTypes: [
      'automotive',
      'mechanic',
      'car service',
      'panel beating',
      'tyre',
      'fitment',
      'auto electric',
      'dealership',
      'car wash',
      'motor',
    ],
    steps: inOrder([
      work(
        'Vehicle check-in',
        10,
        'We will look around the car with you and note what you need done.',
        'Note the mileage, any marks and what the customer asked for.',
      ),
      work(
        'Diagnosis and quote',
        30,
        'We are checking your car. We will agree the price with you before we start.',
        'Add the work and parts to the bill, then agree the price with the customer.',
        {
          ...optional,
          outcomeOptions: ['Quote approved', 'Quote declined'],
          goTo: { 'Quote declined': 'Ready for collection' },
        },
      ),
      work(
        'Work on the car',
        90,
        "We are working on your car. You don't have to wait here.",
        'Do the agreed work. Add any extra parts to the bill first.',
      ),
      work(
        'Quality check',
        15,
        'We are testing your car before we hand it back.',
        'Test drive the car and check the work.',
        {
          ...optional,
          outcomeOptions: ['Passed', 'Needs more work'],
          goTo: { 'Needs more work': 'Work on the car' },
        },
      ),
      handOver(
        'Ready for collection',
        'set of keys',
        'Your car is ready. Please collect your keys at the front desk.',
        'Go through the work done, then hand over the keys. If they turned the quote down, ask the front desk to change the bill.',
      ),
    ]),
  },
  {
    key: 'device_repair',
    name: 'Phone, Computer & Appliance Repair',
    description:
      'From booking in the device to collection, with a price the customer agrees to.',
    industry: 'Repairs & Automotive',
    businessTypes: [
      'phone repair',
      'cellphone repair',
      'device repair',
      'laptop repair',
      'computer repair',
      'appliance repair',
    ],
    steps: inOrder([
      work(
        'Book in the device',
        5,
        'We will look at your device with you and write down what is wrong.',
        'Note the serial number, any marks and what the customer told you. Ask them to back up their data.',
      ),
      work(
        'Check and quote',
        20,
        'We are checking your device. We will agree the price with you before we start.',
        'Find the fault, add parts and work to the bill, then agree the price with the customer.',
        {
          ...optional,
          outcomeOptions: ['Quote approved', 'Quote declined'],
          goTo: { 'Quote declined': 'Ready to collect' },
        },
      ),
      work(
        'Repair',
        60,
        "We are working on your device. You don't have to wait here.",
        'Do the repair, then test the screen, sound, camera and charging. Tell the customer if a part must be ordered.',
      ),
      handOver(
        'Ready to collect',
        'device',
        'Your device is ready. Please collect it at the counter.',
        'Check the ticket, show the customer that it works, then hand it over.',
      ),
    ]),
  },
  {
    key: 'optometry',
    name: 'Optometry',
    description:
      'Test the eyes, choose frames, and tell the customer when the glasses are ready.',
    industry: 'Healthcare',
    businessTypes: [
      'optometry',
      'optometrist',
      'optician',
      'eye clinic',
      'eye test',
    ],
    steps: inOrder([
      work(
        'Eye test',
        25,
        'The optometrist will see you now.',
        'Test the eyes and write up the prescription.',
      ),
      work(
        'Choose frames',
        20,
        'Take your time to choose frames. Our team will measure you for lenses.',
        'Help with frames, take the measurements and place the order.',
        optional,
      ),
      handOver(
        'Glasses ready',
        'pair of glasses',
        'Your glasses are ready. Please come in so that we can fit them.',
        'Check the lenses against the prescription, then fit the glasses.',
        optional,
      ),
    ]),
  },
  {
    key: 'logistics_and_supply_chain',
    name: 'Logistics & Supply Chain',
    description: 'From the gate to the bay, loading, checks and the gate pass.',
    industry: 'Logistics & Supply Chain',
    businessTypes: [
      'logistics',
      'warehouse',
      'freight',
      'courier',
      'parcel',
      'distribution',
      'supply chain',
      'postal',
      'shipping',
    ],
    steps: inOrder([
      work(
        'Go to your bay',
        5,
        'Please drive to the bay you have been given.',
        'Give the driver a bay and check the seal.',
        { notifyCustomerOnActivation: true },
      ),
      work(
        'Loading or unloading',
        40,
        'Your truck is being loaded or unloaded. Please stay in the waiting area.',
        'Finish this stage when the last pallet is done.',
      ),
      work(
        'Goods check',
        10,
        'We are checking the goods against your paperwork.',
        'Count the goods against the delivery note.',
        { outcomeOptions: ['All correct', 'Short or damaged'] },
      ),
      handOver(
        'Paperwork and gate pass',
        'gate pass',
        'Your paperwork is ready. Please collect it before you leave.',
        'Sign the delivery note and hand over the gate pass.',
      ),
    ]),
  },
  {
    key: 'education_and_training',
    name: 'Education & Training',
    description:
      'Check documents, meet the student, and hand over cards or certificates.',
    industry: 'Education & Training',
    businessTypes: [
      'school',
      'university',
      'college',
      'training',
      'exam center',
      'library',
      'tutoring',
      'education',
      'academic',
      'tvet',
    ],
    steps: inOrder([
      work(
        'Document check',
        10,
        'Please have your ID and results ready.',
        'Check the ID, results and forms.',
      ),
      work(
        'Meeting',
        30,
        'Please go in for your meeting.',
        'Meet the student and note what was agreed.',
        optional,
      ),
      handOver(
        'Student card',
        'student card',
        'Your student card is ready.',
        'Check the ID, then hand over the card.',
        optional,
      ),
      handOver(
        'Certificate or books',
        'certificate or book pack',
        'Your certificate or books are ready to collect.',
        'Check the name, then hand them over.',
        optional,
      ),
    ]),
  },
  {
    key: 'legal_and_professional',
    name: 'Legal & Professional Services',
    description: 'From the first meeting to signed documents.',
    industry: 'Legal & Professional Services',
    businessTypes: [
      'law',
      'legal',
      'accounting',
      'auditing',
      'tax',
      'consulting',
      'architect',
      'engineer',
      'notary',
      'attorney',
      'financial advisor',
      'professional services',
    ],
    steps: inOrder([
      work(
        'Consultation',
        45,
        'Please go in for your consultation.',
        'Talk through the matter and note the next steps.',
      ),
      work(
        'Preparing your documents',
        30,
        'We are preparing your documents.',
        'Finish this stage when the documents are ready to sign.',
        optional,
      ),
      work(
        'Review and sign',
        15,
        'Your documents are ready to read and sign.',
        'Go through the documents and get them signed.',
        optional,
      ),
      handOver(
        'Collect documents',
        'set of documents',
        'Your copies are ready to collect.',
        'Hand over the signed copies.',
        optional,
      ),
    ]),
  },
  {
    key: 'retail_and_commerce',
    name: 'Retail & Commerce',
    description: 'Prepare the order and hand it over.',
    industry: 'Retail & Commerce',
    businessTypes: [
      'retail',
      'ecommerce',
      'click and collect',
      'department store',
      'fashion',
      'electronics',
      'supermarket',
      'pharmacy retail',
      'hardware',
      'home',
    ],
    steps: inOrder([
      work(
        'Preparing your order',
        10,
        'We are getting your order ready. We will let you know when you can collect it.',
        'Pick and pack the order, then finish this stage.',
      ),
      handOver(
        'Ready to collect',
        'order',
        'Your order is ready. Please collect it at the counter.',
        'Check the ticket number and hand over the order.',
      ),
    ]),
  },
  {
    key: 'corporate_and_hr',
    name: 'Corporate & Human Resources',
    description:
      'Welcome a new employee: contract, laptop, access card and a tour.',
    industry: 'Corporate & HR',
    businessTypes: [
      'corporate',
      'hr',
      'office',
      'enterprise',
      'induction',
      'onboarding',
      'visitor management',
      'facilities',
    ],
    steps: inOrder([
      work(
        'Sign your contract',
        15,
        'HR will go through your contract with you.',
        'Go through the contract and policies and get them signed.',
      ),
      work(
        'Accounts and laptop',
        20,
        'IT is setting up your accounts.',
        'Set up the accounts and hand over the laptop.',
      ),
      handOver(
        'Access card',
        'access card',
        'Your access card is ready at security.',
        'Take the photo and hand over the card.',
      ),
      work(
        'Office tour',
        30,
        'Someone from your team will show you around.',
        'Introduce the team and show the building.',
        optional,
      ),
    ]),
  },
];

export function getTemplate(key: string): FlowTemplate | undefined {
  return INDUSTRY_TEMPLATES.find((t) => t.key === key);
}
