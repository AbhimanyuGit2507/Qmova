/**
 * Industry Flow Templates — Qmova Blueprint Library
 *
 * PHILOSOPHY: Optimized for realistic physical-world behavior.
 * - Stage 0 bookend: "Booking Verification (QR Scan)" verifies identity/ticket and enforces payment if pending.
 * - Intermediate steps: realistic service actions, smart WAITING_PERIOD steps with real-time countdowns,
 *   and COLLECTION steps with QR scan verification to prevent double redemption.
 * - Final bookend: "Completed Stage" marks visit fulfilled with turnaround metrics.
 *
 * Structure: 14 broad industry verticals covering all common business operations.
 */

export interface StepTemplateData {
  stepOrder: number;
  name: string;
  description?: string;
  type: string;
  trigger: string;
  isOptional?: boolean;
  requiresQrScan?: boolean;
  requiresStaffAction?: boolean;
  deferredByDays?: number;
  deferredByHours?: number;
  entitlementUnit?: string;
  entitlementFormula?: string;
  entitlementFixed?: number;
  allowPartialRedemption?: boolean;
  preventDoubleRedemption?: boolean;
  customerInstruction?: string;
  staffInstruction?: string;
  locationDescription?: string;
  notifyCustomerOnActivation?: boolean;
  outcomeOptions?: string[];
  stepPrice?: number;
  isPriceVariable?: boolean;
  expectedDuration?: number; // In minutes
  bufferDuration?: number; // In minutes
  concurrentSlots?: number;
  orderItems?: any[];
  orderMultiSelect?: boolean;
  orderShowPrices?: boolean;
  orderCatalogId?: string;
}

export interface FlowTemplate {
  key: string;
  name: string;
  description: string;
  industry: string; // Top-level industry vertical
  businessTypes: string[]; // Matching tags for search/onboarding
  steps: StepTemplateData[];
}

export const INDUSTRY_TEMPLATES: FlowTemplate[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. HEALTHCARE & MEDICAL SERVICES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'healthcare',
    name: 'Healthcare & Medical Services',
    description:
      'Complete patient journey from verification to discharge. Covers GP clinics, hospitals, specialists, dentists, optometrists, and allied health. Includes vitals, consultation, diagnostics, lab processing, pharmacy dispensing, and aftercare.',
    industry: 'Healthcare',
    businessTypes: [
      'hospital',
      'clinic',
      'gp',
      'doctor',
      'dentist',
      'optometrist',
      'specialist',
      'physio',
      'pharmacy',
      'medical',
      'health',
    ],
    steps: [
      {
        stepOrder: 1,
        name: 'Medical Aid & Triage Vitals',
        description:
          'Nurse records vital signs and confirms medical aid cover.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'A clinical assistant will call you to verify medical aid and record your vital signs.',
        staffInstruction:
          'Record temperature, BP, pulse, and O2 saturation. Verify medical aid eligibility.',
        locationDescription: 'Triage & Nursing Station',
        outcomeOptions: [
          'Priority 1 – Emergency',
          'Priority 2 – Urgent',
          'Priority 3 – Routine',
          'Medical Aid Verified',
          'Self-Pay Co-Payment Collected',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 10,
        concurrentSlots: 2,
      },
      {
        stepOrder: 2,
        name: 'Doctor / Specialist Consultation',
        description:
          'Primary clinical examination and consultation with the doctor.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please wait in the consultation waiting area to be called by your doctor.',
        staffInstruction:
          'Conduct examination. Order diagnostics or issue prescription.',
        locationDescription: 'Consultation Suite',
        outcomeOptions: [
          'Prescription Issued – Proceed to Pharmacy',
          'Diagnostics Required – Route to Lab/X-Ray',
          'Procedure Required – Route to Treatment Room',
          'All Clear – Discharge',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 20,
        concurrentSlots: 1,
      },
      {
        stepOrder: 3,
        name: 'Diagnostic Tests & Lab Sampling',
        description:
          'Blood sample, X-ray, sonar, or other diagnostic collection.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please proceed to the diagnostic laboratory for specimen collection or imaging.',
        staffInstruction:
          'Collect blood/urine samples or perform imaging scan.',
        locationDescription: 'Diagnostic Lab / Radiology',
        outcomeOptions: [
          'Samples Collected',
          'Imaging Completed',
          'External Referral',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 15,
      },
      {
        stepOrder: 4,
        name: 'Lab & Diagnostics Processing Period',
        description:
          'Laboratory analyzes samples and prepares clinical results.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        customerInstruction:
          'Your test samples are being processed in the laboratory. Please relax while results are prepared.',
        locationDescription: 'Laboratory Processing Lab',
        notifyCustomerOnActivation: true,
        expectedDuration: 15,
      },
      {
        stepOrder: 5,
        name: 'Results Review & Treatment Plan',
        description:
          'Doctor reviews diagnostic results and prescribes treatment plan.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your results are ready. Your doctor will review them with you now.',
        staffInstruction:
          'Review lab findings with patient. Prescribe medication or schedule procedure.',
        outcomeOptions: [
          'Normal – Prescribe & Discharge',
          'Abnormal – Escalate Treatment',
          'Admit Patient',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 10,
      },
      {
        stepOrder: 6,
        name: 'Treatment / Procedure Room',
        description:
          'Minor in-clinic procedure, dental treatment, dressing, or injection.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please proceed to the procedure room for your treatment.',
        staffInstruction: 'Perform procedure and log consumables used.',
        locationDescription: 'Procedure Suite',
        outcomeOptions: [
          'Completed Successfully',
          'Requires Follow-up Appointment',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 25,
      },
      {
        stepOrder: 7,
        name: 'Pharmacy & Prescription Collection',
        description:
          'Patient collects prescribed medication from the dispensary.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'prescription package',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR pass at the pharmacy counter to collect your prescribed medication.',
        staffInstruction:
          'Scan customer QR code, verify prescription items against dispense queue, and hand over medicine.',
        locationDescription: 'Dispensary Counter',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 8,
        name: 'Discharge & Aftercare Instructions',
        description:
          'Final consultation review, sick certificate, and aftercare plan handover.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please collect your sick certificate and aftercare summary before departing.',
        staffInstruction:
          'Hand over sick notes and post-care instructions. Confirm discharge.',
        outcomeOptions: [
          'Discharged – Follow-up Booked',
          'Discharged – Full Recovery',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 5,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. FOOD & BEVERAGE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'food_and_beverage',
    name: 'Food & Beverage',
    description:
      'Full culinary journey for dine-in restaurants, fast food, food trucks, and event catering. Features table assignment, interactive ordering, smart kitchen prep countdown, and QR collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Table / Seat Assignment',
        description:
          'Guest is escorted to their assigned table or counter seating.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction: 'Your table is ready! Please follow your host.',
        staffInstruction:
          'Escort guests to assigned table. Mark table as seated in management console.',
        locationDescription: 'Dining Floor / Host Stand',
        outcomeOptions: [
          'Seated at Table',
          'Seated at Bar / Counter',
          'VIP Booth',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 3,
      },
      {
        stepOrder: 2,
        name: 'Order Taking & Menu Selection',
        description:
          'Guest selects dishes from the menu and places their order.',
        type: 'ORDER',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        orderMultiSelect: true,
        orderShowPrices: true,
        orderItems: [
          {
            id: 'item_starter',
            name: 'Soup & Fresh Salad Bowl',
            category: 'Starters',
            unitPrice: 4500,
            maxQty: 5,
          },
          {
            id: 'item_main',
            name: 'Chef Special Main Plate',
            category: 'Mains',
            unitPrice: 12000,
            maxQty: 5,
          },
          {
            id: 'item_dessert',
            name: 'Artisan Dessert of the Day',
            category: 'Desserts',
            unitPrice: 3500,
            maxQty: 3,
          },
          {
            id: 'item_beverage',
            name: 'Freshly Squeezed Juice / Soft Drink',
            category: 'Beverages',
            unitPrice: 2500,
            maxQty: 10,
          },
        ],
        customerInstruction:
          'Please browse our menu, choose your dishes, and place your order.',
        staffInstruction:
          'Confirm dish selections, dietary preferences, and send order ticket to kitchen.',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 3,
        name: 'Food Preparation & Kitchen Station',
        description:
          'Kitchen is freshly preparing the culinary order with real-time wait estimation.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 8,
        customerInstruction:
          'Your food is being freshly prepared in the kitchen. We will notify you the moment your meal is ready!',
        locationDescription: 'Kitchen & Grill Station',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Food & Beverage Collection / Service',
        description:
          'Order is served to table or collected at the food pickup station.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'order',
        entitlementFixed: 1,
        allowPartialRedemption: true,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR code at the counter or to your server to receive your meal.',
        staffInstruction:
          'Scan QR code, confirm ticket order items, and hand over freshly prepared dishes.',
        locationDescription: 'Food Collection Pass / Counter',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 5,
        name: 'Catering Meal Entitlement Redemption',
        description:
          'Event catering: guests redeem their pre-allocated event meals.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'meal plate',
        entitlementFormula: 'accompanyingGuests + 1',
        allowPartialRedemption: true,
        preventDoubleRedemption: false,
        customerInstruction:
          'Present your QR at the catering station. Your allocated meal count will be verified.',
        staffInstruction:
          'Scan QR code. Dispense allocated number of plates. System records partial or full redemption.',
        locationDescription: 'Catering Buffet Marquee',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 6,
        name: 'Dessert & Additional Course Service',
        description: 'Optional dessert, tea, or second course service.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Let your server know whenever you are ready for dessert or hot beverages.',
        outcomeOptions: ['Dessert Served', 'Coffee/Tea Served', 'Declined'],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. GOVERNMENT & CIVIC SERVICES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'government_and_civic',
    name: 'Government & Civic Services',
    description:
      'Public sector service journey for licensing, home affairs, visa centers, and municipal offices. Covers pre-screening, counter biometrics, internal processing period, and document collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Document Pre-screening',
        description:
          'Officer inspects citizen identity documents and application completeness.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'An officer will inspect your original documents and certified copies.',
        staffInstruction:
          'Inspect documents against statutory checklist. Stamp approved or return with checklist.',
        locationDescription: 'Document Pre-Screening Desk',
        outcomeOptions: [
          'Documents Complete – Clear to Proceed',
          'Documents Incomplete – Missing Requirements',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 5,
      },
      {
        stepOrder: 2,
        name: 'Counter Service & Biometrics Capture',
        description:
          'Main service window: digital fingerprinting, photo capture, and data entry.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please proceed to your assigned counter window for processing and biometrics capture.',
        staffInstruction:
          'Capture fingerprints, photo, and signature. Submit application to back-office verification queue.',
        locationDescription: 'Service Windows',
        outcomeOptions: [
          'Biometrics Captured – Application Submitted',
          'Requires Senior Authorization',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 15,
      },
      {
        stepOrder: 3,
        name: 'Application Processing & Verification Period',
        description:
          'Back-office background checks, data validation, and official permit printing.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 10,
        customerInstruction:
          'Your application is undergoing official verification and document generation. Please wait in the hall.',
        locationDescription: 'Back-Office Processing Room',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Supervisor / Manager Approval',
        description:
          'Senior official signs off and seals the statutory application.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction: 'Your file is under final supervisor review.',
        staffInstruction:
          'Review file and digital signatures. Sign off and release permit for collection.',
        outcomeOptions: ['Approved & Sealed', 'Declined – Reasons Provided'],
        notifyCustomerOnActivation: false,
        expectedDuration: 5,
      },
      {
        stepOrder: 5,
        name: 'Document / Permit Collection',
        description:
          'Citizen collects official passport, license, identity card, or permit.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'official document',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR pass at the collection counter along with your original ID to receive your documents.',
        staffInstruction:
          'Scan customer QR code, verify physical ID, hand over sealed document, and obtain signature.',
        locationDescription: 'Document Issuance Counter',
        notifyCustomerOnActivation: true,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. EVENTS & INVITATIONS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'events_and_invitations',
    name: 'Events & Invitations',
    description:
      'Event guest management for galas, concerts, conferences, weddings, and school events. Covers wristband issuance, table seating, catering vouchers, and gift collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Wristband & Access Badge Issuance',
        description:
          'Guest receives access wristband, VIP lanyard, and event programme.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'wristband set',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your ticket QR code to collect your entry wristband and programme booklet.',
        staffInstruction:
          'Scan QR code. Fasten appropriate wristband (General/VIP/Student/Staff) and hand over booklet.',
        locationDescription: 'Registration & Accreditation Foyer',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 2,
        name: 'Seating & Table Assignment',
        description:
          'Usher escorts guest to their reserved auditorium seat or dining table.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'An usher will guide you to your reserved seating area.',
        staffInstruction:
          'Consult seating diagram, escort guests, and confirm table occupancy.',
        locationDescription: 'Auditorium / Dining Hall',
        outcomeOptions: [
          'Seated at Reserved Table',
          'Open Auditorium Seating',
          'VIP Box',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 5,
      },
      {
        stepOrder: 3,
        name: 'Meal / Catering Redemption',
        description:
          'Guests redeem pre-purchased catering meals or banquet plates.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'catering plate',
        entitlementFormula: 'accompanyingGuests + 1',
        allowPartialRedemption: true,
        preventDoubleRedemption: false,
        customerInstruction:
          'Present your QR pass at the catering station to redeem your included meals.',
        staffInstruction:
          'Scan QR code. View allocated plate quota and dispense meals accordingly.',
        locationDescription: 'Catering Buffet Marquee',
        notifyCustomerOnActivation: false,
      },
      {
        stepOrder: 4,
        name: 'Beverages & Bar Service',
        description: 'Redeem included welcome drinks or open bar drink tokens.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'drink token',
        entitlementFixed: 2,
        allowPartialRedemption: true,
        preventDoubleRedemption: false,
        customerInstruction:
          'Scan your QR code at the bar to redeem your included drink tokens.',
        staffInstruction:
          'Scan QR and deduct drink tokens per beverage served.',
        locationDescription: 'Bar & Refreshments Lounge',
        notifyCustomerOnActivation: false,
      },
      {
        stepOrder: 5,
        name: 'Activity & Programme Participation',
        description:
          'Guest attends performance, award ceremony, or carnival games.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        customerInstruction:
          'Enjoy the scheduled performance and stage presentations.',
        locationDescription: 'Main Stage / Activity Grounds',
        notifyCustomerOnActivation: true,
        expectedDuration: 60,
      },
      {
        stepOrder: 6,
        name: 'Gift / Goodie Bag Collection',
        description:
          'Guests collect an event gift, goodie bag, or souvenir token.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'gift bag',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR code at the gift desk as you depart to collect your event gift.',
        staffInstruction:
          'Scan QR pass to confirm redemption and hand over one gift bag.',
        locationDescription: 'Exit Hospitality Table',
        notifyCustomerOnActivation: false,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. BEAUTY & WELLNESS
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'beauty_and_wellness',
    name: 'Beauty & Wellness',
    description:
      'Client journey for salons, spas, nail bars, barbershops, and wellness clinics. Features consultation, service execution, treatment setting wait time with timer, and retail handover.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Pre-service Consultation & Style Selection',
        description:
          'Stylist or therapist consults with client on style and treatments.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your stylist will consult with you on treatment goals, color selection, and style choices.',
        staffInstruction:
          'Review style inspiration, allergies, and treatment history. Agree on service plan.',
        locationDescription: 'Stylist Chair / Consultation Suite',
        outcomeOptions: [
          'Proceed as Discussed',
          'Color Mix Selected',
          'Special Treatment Requested',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
      {
        stepOrder: 2,
        name: 'Main Treatment / Styling Service',
        description:
          'Primary haircut, coloring, massage therapy, or aesthetic procedure.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction: 'Please relax while your treatment is performed.',
        staffInstruction:
          'Perform core treatment according to agreed specification.',
        locationDescription: 'Styling Station / Spa Suite',
        outcomeOptions: ['Completed Successfully', 'Additional Add-On Added'],
        notifyCustomerOnActivation: false,
        expectedDuration: 30,
      },
      {
        stepOrder: 3,
        name: 'Chemical & Treatment Processing Period',
        description:
          'Hair color development, facial mask setting, or nail UV curing.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 15,
        customerInstruction:
          'Your color, treatment mask, or nail polish is setting. Relax with a complimentary beverage while the timer elapses.',
        locationDescription: 'Relaxation Lounge / Wash Basin',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Finish, Blow-Dry & Client Sign-off',
        description:
          'Final styling, blow-dry, mirror presentation, and client sign-off.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your stylist will provide the finishing touches and ensure you are delighted with the result.',
        staffInstruction:
          'Blow-dry and style. Present result with mirror and capture client sign-off.',
        outcomeOptions: ['Completed – Client Delighted', 'Touch-up Done'],
        notifyCustomerOnActivation: false,
        expectedDuration: 15,
      },
      {
        stepOrder: 5,
        name: 'Retail Product & Aftercare Collection',
        description: 'Client collects recommended salon aftercare products.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'product package',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR at the reception desk to collect your customized home care products.',
        staffInstruction:
          'Scan QR code and hand over packed retail items with care instructions.',
        locationDescription: 'Reception Retail Boutique',
        notifyCustomerOnActivation: true,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. HOSPITALITY & ACCOMMODATION
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'hospitality_and_accommodation',
    name: 'Hospitality & Accommodation',
    description:
      'Guest journey for hotels, lodges, B&Bs, and resorts. From verification through room keycard issuance, housekeeping preparation, breakfast vouchers, and checkout.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Room Assignment & Keycard Issuance',
        description:
          'Front desk programs room keycards and provides orientation.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'keycard set',
        entitlementFixed: 2,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR pass at the front desk to receive your programmed room keycards.',
        staffInstruction:
          'Scan customer QR code, verify room assignment, program two keycards, and provide WiFi/facilities guide.',
        locationDescription: 'Front Desk / Lobby',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 2,
        name: 'Welcome Amenity & Concierge Orientation',
        description: 'VIP welcome drink, luggage assistance, and orientation.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Enjoy our welcome refreshments while the concierge arranges luggage delivery to your room.',
        staffInstruction:
          'Coordinate luggage transfer and deliver welcome gift to room.',
        locationDescription: 'Concierge Lounge',
        notifyCustomerOnActivation: false,
        expectedDuration: 5,
      },
      {
        stepOrder: 3,
        name: 'Room Preparation & Housekeeping Inspection',
        description:
          'Housekeeping conducts final room check and amenities setup.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 10,
        customerInstruction:
          'Housekeeping is completing the final inspection of your room. You will receive notification the moment your room is unlocked.',
        locationDescription: 'Guest Room',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Breakfast / Included Dining Service',
        description:
          'Guest redeems included daily breakfast buffet or dining credit.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'breakfast voucher',
        entitlementFixed: 1,
        allowPartialRedemption: false,
        preventDoubleRedemption: false,
        customerInstruction:
          'Scan your QR pass at the restaurant entrance to enjoy your included breakfast buffet.',
        staffInstruction:
          'Scan QR code to verify breakfast inclusion and welcome guests to dining room.',
        locationDescription: 'Hotel Dining Room',
        notifyCustomerOnActivation: false,
      },
      {
        stepOrder: 5,
        name: 'Express Check-out & Luggage Handover',
        description:
          'Keycard return, incidental folio reconciliation, and departure farewell.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please return your keycards to the front desk for instant express checkout.',
        staffInstruction:
          'Receive keycards, confirm zero balance, and release card pre-authorizations.',
        outcomeOptions: [
          'Folio Settled – Keycards Returned',
          'Luggage Held in Storage',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 5,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. FINANCE & INSURANCE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'finance_and_insurance',
    name: 'Finance & Insurance',
    description:
      'Banking, credit union, and insurance journey. Features KYC compliance check, advisory consultation, automated credit underwriting period, and card/document issuance.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Identity & FICA / KYC Verification',
        description:
          'Client identity and residential proof verified under compliance rules.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please present your ID document and proof of address for compliance verification.',
        staffInstruction:
          'Scan ID and utility bill. Verify biometric match and confirm compliance clearance.',
        locationDescription: 'Compliance / Verification Counter',
        outcomeOptions: [
          'Verified – Fully Compliant',
          'Additional Documents Required',
          'Escalate to Compliance',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 5,
      },
      {
        stepOrder: 2,
        name: 'Advisory Consultation & Service Delivery',
        description:
          'Personal banker or insurance specialist consults on products and services.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your financial consultant will now assist you in the advisory office.',
        staffInstruction:
          'Conduct financial needs analysis, loan assessment, or policy review.',
        locationDescription: 'Advisory Consultation Office',
        outcomeOptions: [
          'Application Completed',
          'Policy Bound',
          'Requires Credit Assessment',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 15,
      },
      {
        stepOrder: 3,
        name: 'Credit & Compliance Assessment Period',
        description:
          'Automated credit bureau check and underwriting risk assessment.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 10,
        customerInstruction:
          'Automated underwriting and risk scoring are in progress. Track assessment progress on your phone.',
        locationDescription: 'Credit Underwriting Dept',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Manager Approval & Contract Execution',
        description:
          'Senior branch manager reviews file and executes formal agreement.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your contract is prepared for signing and manager endorsement.',
        staffInstruction:
          'Review credit score, approve terms, and obtain digital signatures on agreement.',
        outcomeOptions: [
          'Approved & Executed',
          'Declined',
          'Revisions Required',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
      {
        stepOrder: 5,
        name: 'Card, Chequebook & Document Collection',
        description:
          'Client receives issued debit/credit cards, PIN tokens, or stamped contracts.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'secure banking package',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR code at the secure dispatch desk to receive your new card and sealed documents.',
        staffInstruction:
          'Scan customer QR code, verify physical signature, and hand over sealed card package.',
        locationDescription: 'Secure Document Dispatch',
        notifyCustomerOnActivation: true,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. FITNESS & RECREATION
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'fitness_and_recreation',
    name: 'Fitness & Recreation',
    description:
      'Member journey for gym facilities, fitness studios, sports clubs, and spas. Covers locker assignment, personal workout delivery, recovery period with timer, and smoothie collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Locker & Equipment Handover',
        description:
          'Member collects RFID locker band, towel, and training gear.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'locker & towel set',
        entitlementFixed: 1,
        preventDoubleRedemption: false,
        customerInstruction:
          'Scan your QR code at the desk to receive your locker key and fresh workout towel.',
        staffInstruction:
          'Scan QR code and assign locker band. Hand over towel and equipment kit.',
        locationDescription: 'Fitness Reception & Gear Desk',
        notifyCustomerOnActivation: false,
      },
      {
        stepOrder: 2,
        name: 'Training Session / Class Delivery',
        description: 'Trainer conducts customized workout or studio class.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your personal trainer or class instructor will begin your session.',
        staffInstruction:
          'Deliver training session. Log sets, exercises, and attendance.',
        locationDescription: 'Gym Floor / Studio',
        outcomeOptions: ['Session Completed', 'Partial Workout'],
        notifyCustomerOnActivation: false,
        expectedDuration: 45,
      },
      {
        stepOrder: 3,
        name: 'Post-Workout Cool Down & Recovery Period',
        description:
          'Member cools down in sauna, steam room, or recovery lounge.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 10,
        customerInstruction:
          'Enjoy your recovery time in the sauna, hydro-pool, or stretch zone.',
        locationDescription: 'Hydro & Recovery Suite',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Post-workout Supplement & Shake Collection',
        description:
          'Member redeems included protein smoothie or electrolyte beverage.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'smoothie / beverage',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR pass at the smoothie bar to collect your post-workout protein beverage.',
        staffInstruction:
          'Scan QR pass and dispense requested protein shake or fresh juice.',
        locationDescription: 'Juice Bar / Café',
        notifyCustomerOnActivation: false,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. AUTOMOTIVE & MECHANICAL
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'automotive_and_mechanical',
    name: 'Automotive & Mechanical',
    description:
      'Vehicle servicing flow from drop-off inspection through mechanical repair waiting period with live countdown, quality check, valet, and key return.',
    industry: 'Automotive & Mechanical',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Vehicle Walkaround & Condition Inspection',
        description:
          'Service advisor inspects vehicle, notes mileage, and logs job card.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Our service advisor will inspect your vehicle and log current mileage and requested repairs.',
        staffInstruction:
          'Record scratches/dents on digital walkaround sheet. Confirm customer contact and work order.',
        locationDescription: 'Service Reception Lane',
        outcomeOptions: [
          'Inspection Signed – No Issues',
          'Existing Damage Documented',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 10,
      },
      {
        stepOrder: 2,
        name: 'Diagnostic Assessment & Quote Approval',
        description:
          'Technician diagnoses vehicle faults and customer approves work estimate.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'We are diagnosing your vehicle. You will receive an itemized quote for approval before work starts.',
        staffInstruction:
          'Run diagnostic scanner. Send digital quote for customer authorization.',
        outcomeOptions: [
          'Quote Approved – Proceed',
          'Quote Declined – Return Vehicle',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 15,
      },
      {
        stepOrder: 3,
        name: 'Workshop Service & Repair Period',
        description:
          'Technicians service vehicle on hydraulic lift with live stage tracking.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 25,
        customerInstruction:
          'Your vehicle is currently being serviced in the workshop bay. Track progress and estimated completion live on your screen.',
        locationDescription: 'Mechanical Workshop Bay',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Quality Assurance Road Test & Valet',
        description:
          'Workshop foreman tests vehicle and team performs exterior wash.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your vehicle has completed service and is undergoing a final safety road test and complimentary wash.',
        staffInstruction:
          'Perform road test, check oil levels, sign QA certificate, and complete valet wash.',
        outcomeOptions: ['QA Passed – Valet Complete', 'Rework Required'],
        notifyCustomerOnActivation: false,
        expectedDuration: 15,
      },
      {
        stepOrder: 5,
        name: 'Key Return & Vehicle Collection',
        description:
          'Customer receives keys, reviews invoice, and takes custody of vehicle.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'vehicle key set',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR pass at the collection counter to review completed work and retrieve your keys.',
        staffInstruction:
          'Scan QR pass, confirm payment settlement, hand over keys, and brief customer on warranty.',
        locationDescription: 'Customer Service Dispatch Desk',
        notifyCustomerOnActivation: false,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. LOGISTICS & SUPPLY CHAIN
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'logistics_and_supply_chain',
    name: 'Logistics & Supply Chain',
    description:
      'Logistics freight and parcel distribution flow. Covers dock assignment, loading/offloading staging period with live timer, manifest verification, and cargo collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Bay & Dock Assignment',
        description:
          'Controller routes truck or courier to assigned loading bay.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please proceed to your assigned loading dock number indicated on your screen.',
        staffInstruction:
          'Assign loading dock based on vehicle tonnage and cargo type.',
        locationDescription: 'Dispatch Gate & Yard Controller',
        notifyCustomerOnActivation: true,
        expectedDuration: 5,
      },
      {
        stepOrder: 2,
        name: 'Loading / Offloading & Staging Period',
        description:
          'Forklift crews load/offload freight with live timer on driver device.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 20,
        customerInstruction:
          'Forklift operators are loading/offloading your consignment. Track staging completion on your phone.',
        locationDescription: 'Loading Dock Bay',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 3,
        name: 'Goods Inspection & Manifest Verification',
        description:
          'Quality inspector tallies cargo count, seal numbers, and condition.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Warehouse controller is verifying manifests and inspecting cargo seals.',
        staffInstruction:
          'Tally physical boxes against waybill. Verify container seals and condition.',
        outcomeOptions: [
          'Manifest Clean – All Items Accounted',
          'Variances Noted',
          'Damaged Goods Quarantined',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
      {
        stepOrder: 4,
        name: 'Parcel & Cargo Collection',
        description:
          'Customer or courier signs and takes custody of shipment with QR scan.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'consignment package',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR code at the dispatch window to sign for and receive your shipment.',
        staffInstruction:
          'Scan customer QR code, capture digital signature, and release consignment.',
        locationDescription: 'Warehouse Collection Counter',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 5,
        name: 'Signed Waybill & Gate Clearance Pass',
        description: 'Driver receives stamped waybill and gate exit clearance.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'exit clearance pass',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Collect your signed waybill and gate exit pass before driving out.',
        staffInstruction:
          'Hand over stamped physical waybill and barcode exit pass.',
        locationDescription: 'Gate House',
        notifyCustomerOnActivation: false,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 11. EDUCATION & TRAINING
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'education_and_training',
    name: 'Education & Training',
    description:
      'Learner journey for schools, universities, colleges, and training academies. Covers academic registration, student ID card issuance, workshop/exam delivery, and graduation regalia/certificate collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Document Submission & Academic Verification',
        description:
          'Registrar validates certified academic records and course enrollment.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please submit your certified certificates and identification to the registrar desk.',
        staffInstruction:
          'Verify certified copies against student database and approve enrollment status.',
        locationDescription: 'Admissions & Registrar Foyer',
        outcomeOptions: [
          'All Documents Verified',
          'Outstanding Documents Required',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
      {
        stepOrder: 2,
        name: 'Student Card & Access Badge Issuance',
        description:
          'Learner receives their encoded photo student card and campus access pass.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'student ID card',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR pass at the card printing counter to receive your official student card.',
        staffInstruction:
          'Scan QR code, print encoded student badge, and hand over with lanyard.',
        locationDescription: 'Student Services / Card Station',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 3,
        name: 'Assessment, Exam or Workshop Delivery',
        description:
          'Student attends scheduled lecture, practical session, or examination.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        customerInstruction:
          'Please proceed to your assigned lecture room or examination hall.',
        locationDescription: 'Lecture Theatre / Exam Hall',
        notifyCustomerOnActivation: false,
        expectedDuration: 60,
      },
      {
        stepOrder: 4,
        name: 'Grading & Processing Waiting Period',
        description:
          'Examination scripts evaluated and academic transcripts generated.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 15,
        customerInstruction:
          'Assessment evaluations and official certificates are being prepared and sealed.',
        locationDescription: 'Faculty Academic Office',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 5,
        name: 'Course Materials, Certificate & Regalia Collection',
        description:
          'Student collects textbooks, framed graduation diploma, or ceremonial regalia.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'certificate & pack',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR pass to collect your graduation certificate, academic regalia, or course materials pack.',
        staffInstruction:
          'Scan QR pass, verify identity against certificate roll, and hand over package.',
        locationDescription: 'Academic Records & Regalia Office',
        notifyCustomerOnActivation: true,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 12. LEGAL & PROFESSIONAL SERVICES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'legal_and_professional',
    name: 'Legal & Professional Services',
    description:
      'Client journey for law firms, accounting practices, and consultancies. Covers intake briefing, mandate execution, legal drafting waiting period, and sealed document handover.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Initial Consultation & Briefing',
        description:
          'Partner or senior counsel meets with client to review matter briefing.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your counsel will now conduct your initial briefing in the conference room.',
        staffInstruction:
          'Review case background, check conflict of interest, and advise on legal strategy.',
        locationDescription: 'Conference Room / Partner Office',
        outcomeOptions: [
          'Proceed with Mandate',
          'Conflict of Interest – Cannot Assist',
          'Matter Concluded',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 30,
      },
      {
        stepOrder: 2,
        name: 'Mandate & Engagement Execution',
        description:
          'Client reviews and executes the engagement letter and fee schedule.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction: 'Please review and sign the engagement mandate.',
        staffInstruction:
          'Capture digital or physical signatures on engagement letter.',
        outcomeOptions: ['Engagement Signed – Proceed', 'Revisions Requested'],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
      {
        stepOrder: 3,
        name: 'Document Drafting & Case Preparation Period',
        description:
          'Legal drafting team prepares deeds, contracts, tax schedules, or court filings.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 15,
        customerInstruction:
          'Our drafting team is actively preparing and reviewing your legal contracts. Track preparation status live.',
        locationDescription: 'Legal Drafting Library',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Final Review & Notary Execution',
        description:
          'Formal notarization, commissioner of oaths stamping, and client sign-off.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction: 'Review final contracts before notary execution.',
        staffInstruction:
          'Witness signatures and affix notary/commissioner stamps.',
        outcomeOptions: [
          'Approved & Formally Executed',
          'Modifications Required',
        ],
        notifyCustomerOnActivation: true,
        expectedDuration: 15,
      },
      {
        stepOrder: 5,
        name: 'Certified Document & Seal Handover',
        description:
          'Client collects official sealed contracts, certified deeds, and case files.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'executed document bundle',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR code at reception to collect your sealed original contracts and official certificates.',
        staffInstruction:
          'Scan customer QR code, confirm invoice settlement, and hand over sealed envelope.',
        locationDescription: 'Reception & Archives Desk',
        notifyCustomerOnActivation: true,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 13. RETAIL & COMMERCE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'retail_and_commerce',
    name: 'Retail & Commerce',
    description:
      'Omnichannel retail experience for click & collect (BOPIS), in-store styling, picking/assembly waiting period with timer, and order collection.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Personal Shopping & Customer Consultation',
        description:
          'Associate assists customer with fitting, styling, or technical product demos.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'A sales specialist will assist you with sizing, styling, or product demonstrations.',
        staffInstruction: 'Assist customer with product discovery and sizing.',
        locationDescription: 'Showroom Floor / Fitting Suite',
        outcomeOptions: ['Items Selected for Purchase', 'Browse Only'],
        notifyCustomerOnActivation: true,
        expectedDuration: 15,
      },
      {
        stepOrder: 2,
        name: 'Order Picking & Assembly Period',
        description:
          'Store associates retrieve items from warehouse shelves and pack order.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 6,
        customerInstruction:
          'Store associates are gathering and packaging your items from the stockroom. Watch live preparation on your screen.',
        locationDescription: 'Stock Staging Area',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 3,
        name: 'Order / Purchase Handover',
        description:
          'Customer receives packed merchandise with QR verification scan.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'order package',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Please present your QR code at the Click & Collect desk to collect your packaged order.',
        staffInstruction:
          'Scan customer QR code, retrieve packed shopping bags, and confirm item count with customer.',
        locationDescription: 'Click & Collect Counter',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Returns, Exchanges & Warranty Verification',
        description:
          'Optional customer returns, size exchanges, or warranty registration.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Our service desk can process any returns, exchanges, or warranty registrations.',
        staffInstruction:
          'Inspect item condition and process exchange or store credit.',
        outcomeOptions: [
          'Exchange Processed',
          'Refund / Credit Issued',
          'Warranty Activated',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 10,
      },
      {
        stepOrder: 5,
        name: 'Loyalty Gift & Voucher Redemption',
        description:
          'Customer redeems reward points for promotional gifts or voucher cards.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        isOptional: true,
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'loyalty reward',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Scan your QR pass to redeem your earned loyalty gifts or promotional vouchers.',
        staffInstruction: 'Scan QR pass and hand over promotional gift.',
        locationDescription: 'Customer Service Loyalty Desk',
        notifyCustomerOnActivation: false,
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 14. CORPORATE & HUMAN RESOURCES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    key: 'corporate_and_hr',
    name: 'Corporate & Human Resources',
    description:
      'Day 1 onboarding flow for new employees and contractors. Covers HR contract signing, automated IT provisioning waiting period, hardware asset collection, and office induction.',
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
    steps: [
      {
        stepOrder: 1,
        name: 'Contract & Policy Sign-off',
        description:
          'New hire reviews and signs employment contracts, NDA, and code of conduct.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Please meet with HR to review and sign your employment contract, code of conduct, and benefit elections.',
        staffInstruction:
          'Verify banking details, tax forms, and signed employment agreement.',
        locationDescription: 'HR Onboarding Suite',
        outcomeOptions: [
          'All Documents Executed',
          'Queries – Follow-up Required',
        ],
        notifyCustomerOnActivation: false,
        expectedDuration: 15,
      },
      {
        stepOrder: 2,
        name: 'IT Provisioning & Account Configuration Period',
        description:
          'IT department provisions user credentials, email, VPN, and corporate laptop.',
        type: 'WAITING_PERIOD',
        trigger: 'AUTOMATIC',
        requiresQrScan: false,
        requiresStaffAction: false,
        expectedDuration: 12,
        customerInstruction:
          'IT Support is configuring your company laptop, cloud accounts, and security access keys. Enjoy a welcome coffee while your setup completes.',
        locationDescription: 'IT Systems Operations Lab',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 3,
        name: 'Laptop, Security Token & Asset Collection',
        description:
          'Employee collects configured laptop, security keys, and hardware assets.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'hardware asset kit',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Present your QR pass at the IT Service Desk to collect your configured laptop and hardware assets.',
        staffInstruction:
          'Scan employee QR pass, record laptop serial numbers, and have employee sign asset custody register.',
        locationDescription: 'IT Asset Dispatch Desk',
        notifyCustomerOnActivation: true,
      },
      {
        stepOrder: 4,
        name: 'Access Card & Security Badge Issuance',
        description: 'Security office issues programmed NFC building badge.',
        type: 'COLLECTION',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: true,
        requiresStaffAction: true,
        entitlementUnit: 'building access badge',
        entitlementFixed: 1,
        preventDoubleRedemption: true,
        customerInstruction:
          'Collect your programmed NFC building badge from the security desk.',
        staffInstruction:
          'Encode card for authorized floor zones and hand over.',
        locationDescription: 'Corporate Security Office',
        notifyCustomerOnActivation: false,
      },
      {
        stepOrder: 5,
        name: 'Induction Tour & Team Welcome',
        description:
          'Line manager guides new hire through team introductions and office tour.',
        type: 'SERVICE',
        trigger: 'MANUAL_STAFF',
        requiresQrScan: false,
        requiresStaffAction: true,
        customerInstruction:
          'Your line manager will now introduce you to your team and walk you through your workstation.',
        staffInstruction:
          'Introduce new hire to teammates, emergency exits, and assign onboarding buddy.',
        locationDescription: 'Department Workstation Floor',
        notifyCustomerOnActivation: false,
        expectedDuration: 30,
      },
    ],
  },
];

export function getTemplate(key: string): FlowTemplate | undefined {
  return INDUSTRY_TEMPLATES.find((t) => t.key === key);
}

export function getTemplatesByIndustry(industry: string): FlowTemplate[] {
  return INDUSTRY_TEMPLATES.filter(
    (t) => t.industry.toLowerCase() === industry.toLowerCase(),
  );
}

export function getTemplatesByBusinessType(type: string): FlowTemplate[] {
  return INDUSTRY_TEMPLATES.filter((t) =>
    t.businessTypes.some((b) => b.toLowerCase().includes(type.toLowerCase())),
  );
}
