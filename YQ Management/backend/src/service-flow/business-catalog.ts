import { FlowTemplate, INDUSTRY_TEMPLATES } from './industry-templates';

export interface ServiceDefinition {
  name: string;
  description?: string;
  expectedDuration?: number; // In minutes
  allowAppointments?: boolean;
  /** Stages this service goes through, by name. Left out: it is one stop. */
  stages?: string[];
}

export interface BusinessSubType {
  key: string;
  name: string;
  description: string;
  services: ServiceDefinition[];
  flowTemplateKey: string;
  /** Stages for a service the owner names themselves. */
  stages?: string[];
}

export interface IndustryCatalog {
  key: string;
  name: string;
  description: string;
  icon?: string;
  subTypes: BusinessSubType[];
}

export const BUSINESS_CATALOG: IndustryCatalog[] = [
  {
    key: 'healthcare',
    name: 'Healthcare & Medical Services',
    description:
      'Hospitals, clinics, dental practices, and medical facilities.',
    subTypes: [
      {
        key: 'general_practice',
        name: 'General Practice / GP',
        description:
          'Walk-in or appointment-based general medical consultations.',
        flowTemplateKey: 'healthcare',
        services: [
          {
            name: 'General Consultation',
            expectedDuration: 30,
            allowAppointments: true,
          },
          { name: 'Blood Test / Lab Work', expectedDuration: 15 },
          { name: 'Vaccination', expectedDuration: 10 },
          { name: 'Prescription Refill', expectedDuration: 10 },
        ],
      },
      {
        key: 'dental_clinic',
        name: 'Dental Clinic',
        description: 'Dental check-ups, cleanings, and procedures.',
        flowTemplateKey: 'healthcare',
        services: [
          {
            name: 'Dental Check-up',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Teeth Cleaning',
            expectedDuration: 45,
            allowAppointments: true,
          },
          { name: 'Dental X-Ray', expectedDuration: 15 },
          { name: 'Root Canal', expectedDuration: 90, allowAppointments: true },
          {
            name: 'Filling / Restoration',
            expectedDuration: 45,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'specialist_clinic',
        name: 'Specialist Clinic',
        description: 'Specialized medical care and diagnostics.',
        flowTemplateKey: 'healthcare',
        services: [
          {
            name: 'Specialist Consultation',
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Follow-up Appointment',
            expectedDuration: 20,
            allowAppointments: true,
          },
          { name: 'Diagnostic Test', expectedDuration: 30 },
        ],
      },
      {
        key: 'pharmacy',
        name: 'Pharmacy / Dispensary',
        description: 'Medication dispensing and minor health consultations.',
        flowTemplateKey: 'healthcare',
        services: [
          { name: 'Prescription Collection', expectedDuration: 5 },
          { name: 'Over-the-Counter Advice', expectedDuration: 10 },
          {
            name: 'Pharmacist Consultation',
            expectedDuration: 15,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'physio_allied',
        name: 'Physiotherapy & Allied Health',
        description:
          'Physiotherapy, chiropractic, optometry and other therapies.',
        flowTemplateKey: 'healthcare',
        services: [
          {
            name: 'Physiotherapy Session',
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'First Assessment',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Follow-up Visit',
            expectedDuration: 30,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'hospital_outpatient',
        name: 'Hospital Outpatients',
        description: 'Outpatient departments with several stops in one visit.',
        flowTemplateKey: 'healthcare',
        services: [
          {
            name: 'Outpatient Visit',
            stages: ['Nurse check', 'Doctor', 'Medicine'],
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'X-ray & Scans',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Results & Follow-up',
            expectedDuration: 20,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'optometrist',
        name: 'Optometrist',
        description: 'Eye tests, and glasses to collect a few days later.',
        flowTemplateKey: 'optometry',
        services: [
          {
            name: 'Eye Test',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Eye Test & Glasses',
            stages: ['Eye test', 'Choose frames', 'Glasses ready'],
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Contact Lens Fitting',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Glasses Collection',
            expectedDuration: 10,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'veterinary_clinic',
        name: 'Veterinary Clinic',
        description: 'Pets and their owners, booked or walked in.',
        flowTemplateKey: 'healthcare',
        services: [
          {
            name: 'Pet Consultation',
            expectedDuration: 20,
            allowAppointments: true,
          },
          {
            name: 'Pet Vaccination',
            expectedDuration: 10,
            allowAppointments: true,
          },
          {
            name: 'Drop-off for a Procedure',
            expectedDuration: 15,
            allowAppointments: true,
          },
          {
            name: 'Medicine Collection',
            expectedDuration: 5,
          },
        ],
      },
    ],
  },
  {
    key: 'food_and_beverage',
    name: 'Food & Beverage',
    description: 'Restaurants, cafes, takeaways and catering.',
    subTypes: [
      {
        key: 'dine_in_restaurant',
        name: 'Dine-in Restaurant',
        description: 'Full-service dining with table management.',
        flowTemplateKey: 'food_and_beverage',
        services: [
          {
            name: 'Table Reservation',
            expectedDuration: 90,
            allowAppointments: true,
          },
          { name: 'Walk-in Dining', expectedDuration: 60 },
          {
            name: 'Private Dining Event',
            expectedDuration: 180,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'qsr_takeaway',
        name: 'Takeaway / Fast Food',
        description: 'Quick service, fast food, and order pickup.',
        flowTemplateKey: 'food_and_beverage',
        services: [
          { name: 'Order Pickup', expectedDuration: 5 },
          {
            name: 'Walk-in Order',
            stages: ['Preparing your order', 'Ready to collect'],
            expectedDuration: 10,
          },
          {
            name: 'Drive-thru',
            stages: ['Preparing your order', 'Ready to collect'],
            expectedDuration: 5,
          },
        ],
      },
      {
        key: 'cafe_bakery',
        name: 'Cafe / Bakery',
        description: 'Coffee shops, bakeries, and light meals.',
        flowTemplateKey: 'food_and_beverage',
        services: [
          {
            name: 'Coffee / Drink Order',
            stages: ['Preparing your order', 'Ready to collect'],
            expectedDuration: 5,
          },
          {
            name: 'Pastry / Food Order',
            stages: ['Preparing your order', 'Ready to collect'],
            expectedDuration: 5,
          },
          { name: 'Dine-in Table', expectedDuration: 45 },
        ],
      },
      {
        key: 'food_truck',
        name: 'Food Truck / Market Stall',
        description: 'Order, walk around, and come back when it is ready.',
        flowTemplateKey: 'food_and_beverage',
        services: [
          {
            name: 'Food Order',
            stages: ['Order', 'Preparing your order', 'Ready to collect'],
            expectedDuration: 10,
          },
          {
            name: 'Pre-order Pickup',
            expectedDuration: 5,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
  {
    key: 'government_and_civic',
    name: 'Government & Civic',
    description: 'Public services, licensing, and civic amenities.',
    subTypes: [
      {
        key: 'licensing_center',
        name: 'Licensing & Permits Centre',
        description: 'Driver licenses, vehicle registration, and permits.',
        flowTemplateKey: 'government_and_civic',
        services: [
          {
            name: 'Driving Licence Renewal',
            stages: ['Document check', 'Photo and fingerprints', 'Counter'],
            expectedDuration: 20,
            allowAppointments: true,
          },
          {
            name: 'Vehicle Registration',
            stages: ['Document check', 'Counter'],
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Permit Application',
            stages: ['Document check', 'Counter'],
            expectedDuration: 45,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'civic_services',
        name: 'General Civic Services',
        description: 'Passports, IDs, and general inquiries.',
        flowTemplateKey: 'government_and_civic',
        services: [
          {
            name: 'ID Card Application',
            stages: ['Document check', 'Photo and fingerprints', 'Counter'],
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Passport Renewal',
            stages: ['Document check', 'Photo and fingerprints', 'Counter'],
            expectedDuration: 30,
            allowAppointments: true,
          },
          { name: 'General Inquiry', expectedDuration: 15 },
        ],
      },
      {
        key: 'visa_office',
        name: 'Visa & Passport Office',
        description: 'Applications, biometrics and collections.',
        flowTemplateKey: 'government_and_civic',
        services: [
          {
            name: 'Visa Application',
            stages: ['Document check', 'Photo and fingerprints', 'Counter'],
            expectedDuration: 30,
            allowAppointments: true,
          },
          { name: 'Biometrics', expectedDuration: 10, allowAppointments: true },
          { name: 'Passport Collection', expectedDuration: 10 },
        ],
      },
      {
        key: 'municipal_office',
        name: 'Municipal Office',
        description: 'Rates, permits and payments under one roof.',
        flowTemplateKey: 'government_and_civic',
        services: [
          {
            name: 'Accounts & Payments',
            expectedDuration: 10,
          },
          {
            name: 'Permits & Plans',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Report a Problem',
            expectedDuration: 10,
          },
        ],
      },
    ],
  },
  {
    key: 'events_and_invitations',
    name: 'Events & Invitations',
    description: 'Conferences, weddings, and ticketed events.',
    subTypes: [
      {
        key: 'conference_expo',
        name: 'Conference / Expo',
        description: 'Large scale professional events and exhibitions.',
        flowTemplateKey: 'events_and_invitations',
        services: [
          { name: 'Attendee Check-in', expectedDuration: 5 },
          { name: 'VIP Access', expectedDuration: 5 },
          { name: 'Session Entry', expectedDuration: 5 },
        ],
      },
      {
        key: 'wedding_seating',
        name: 'Wedding or dinner with table seating',
        description:
          'Guests scan the banner, type their name and see where they and their family sit.',
        flowTemplateKey: 'events_and_invitations',
        services: [
          { name: 'Guest Arrival', expectedDuration: 5 },
          {
            name: 'Dinner Guests',
            stages: ['Meal', 'Drinks', 'Gift bag'],
            expectedDuration: 5,
          },
        ],
      },
      {
        key: 'private_event',
        name: 'Private Event / Wedding',
        description: 'Guest management for private gatherings.',
        flowTemplateKey: 'events_and_invitations',
        services: [
          { name: 'Guest Check-in', expectedDuration: 5 },
          { name: 'Cloakroom Service', expectedDuration: 5 },
        ],
      },
      {
        key: 'festival_concert',
        name: 'Festival / Concert',
        description: 'A gate, wristbands and collection points.',
        flowTemplateKey: 'events_and_invitations',
        services: [
          {
            name: 'Gate Entry',
            stages: ['Wristband'],
            expectedDuration: 5,
          },
          {
            name: 'VIP Entry',
            stages: ['Wristband', 'Drinks'],
            expectedDuration: 5,
          },
        ],
      },
      {
        key: 'gala_staff_event',
        name: 'Gala, Awards or Staff Event',
        description: 'Seats, one meal, drinks and a gift per guest.',
        flowTemplateKey: 'events_and_invitations',
        services: [
          {
            name: 'Guest Arrival',
            stages: ['Find your seat', 'Meal', 'Drinks', 'Gift bag'],
            expectedDuration: 5,
          },
          {
            name: 'Staff Day Check-in',
            stages: ['Meal', 'Drinks'],
            expectedDuration: 5,
          },
        ],
      },
    ],
  },
  {
    key: 'beauty_and_wellness',
    name: 'Beauty & Wellness',
    description: 'Salons, spas, barbershops, and aesthetic clinics.',
    subTypes: [
      {
        key: 'hair_salon',
        name: 'Hair Salon',
        description: 'Haircuts, styling, and colour treatments.',
        flowTemplateKey: 'beauty_and_wellness',
        services: [
          { name: 'Haircut', expectedDuration: 45, allowAppointments: true },
          {
            name: 'Hair Colour',
            stages: [
              'Consultation',
              'Colour or treatment',
              'Colour developing',
              'Wash and finish',
            ],
            expectedDuration: 120,
            allowAppointments: true,
          },
          {
            name: 'Styling / Blowdry',
            expectedDuration: 45,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'barbershop',
        name: 'Barbershop',
        description: 'Walk-in cuts, fades and beard trims.',
        flowTemplateKey: 'beauty_and_wellness',
        services: [
          { name: 'Haircut', expectedDuration: 30, allowAppointments: true },
          { name: 'Beard Trim', expectedDuration: 15, allowAppointments: true },
          {
            name: 'Haircut & Beard',
            expectedDuration: 45,
            allowAppointments: true,
          },
          { name: 'Kids Cut', expectedDuration: 20, allowAppointments: true },
        ],
      },
      {
        key: 'nail_bar',
        name: 'Nail & Beauty Bar',
        description: 'Manicures, pedicures, lashes and waxing.',
        flowTemplateKey: 'beauty_and_wellness',
        services: [
          { name: 'Manicure', expectedDuration: 45, allowAppointments: true },
          { name: 'Gel Nails', expectedDuration: 60, allowAppointments: true },
          { name: 'Pedicure', expectedDuration: 45, allowAppointments: true },
          { name: 'Waxing', expectedDuration: 30, allowAppointments: true },
        ],
      },
      {
        key: 'skin_brow_studio',
        name: 'Brows, Lashes & Skin',
        description:
          'Short treatments back to back, often with a consent form.',
        flowTemplateKey: 'beauty_and_wellness',
        services: [
          {
            name: 'Brow Shape & Tint',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Lash Extensions',
            expectedDuration: 90,
            allowAppointments: true,
          },
          {
            name: 'Skin Treatment',
            expectedDuration: 60,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'spa_wellness',
        name: 'Spa & Wellness Centre',
        description: 'Massages, facials, and relaxation treatments.',
        flowTemplateKey: 'beauty_and_wellness',
        services: [
          {
            name: 'Massage Therapy',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Facial Treatment',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Sauna / Pool Access',
            expectedDuration: 120,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
  {
    key: 'hospitality_and_accommodation',
    name: 'Hospitality & Accommodation',
    description: 'Hotels, resorts, and short-term rentals.',
    subTypes: [
      {
        key: 'hotel_resort',
        name: 'Hotel / Resort',
        description: 'Guest check-in, concierge, and amenities.',
        flowTemplateKey: 'hospitality_and_accommodation',
        services: [
          {
            name: 'Guest Check-in',
            expectedDuration: 10,
            allowAppointments: true,
          },
          { name: 'Guest Check-out', expectedDuration: 5 },
          { name: 'Concierge Request', expectedDuration: 10 },
          {
            name: 'Spa/Gym Access',
            expectedDuration: 60,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'guest_house',
        name: 'Guest House / Lodge',
        description: 'A few rooms and a small team.',
        flowTemplateKey: 'hospitality_and_accommodation',
        services: [
          {
            name: 'Guest Check-in',
            expectedDuration: 10,
            allowAppointments: true,
          },
          {
            name: 'Guest Check-out',
            expectedDuration: 5,
          },
          {
            name: 'Activity Booking',
            expectedDuration: 60,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
  {
    key: 'finance_and_insurance',
    name: 'Finance & Insurance',
    description: 'Banks, insurance brokers, and financial advisors.',
    subTypes: [
      {
        key: 'retail_bank',
        name: 'Retail Bank Branch',
        description: 'Teller services, account opening, and loans.',
        flowTemplateKey: 'finance_and_insurance',
        services: [
          { name: 'Teller Services (Cash)', expectedDuration: 10 },
          {
            name: 'Account Opening',
            stages: ['ID check', 'Consultation', 'Sign'],
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Loan Consultation',
            stages: ['ID check', 'Consultation', 'Approval'],
            expectedDuration: 60,
            allowAppointments: true,
          },
          { name: 'Customer Service', expectedDuration: 20 },
        ],
      },
      {
        key: 'credit_lender',
        name: 'Credit Union / Lender',
        description: 'Loan meetings beside walk-in payments.',
        flowTemplateKey: 'finance_and_insurance',
        services: [
          {
            name: 'Loan Application',
            stages: ['ID check', 'Consultation', 'Approval', 'Sign'],
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Payments & Statements',
            expectedDuration: 10,
          },
          {
            name: 'Open an Account',
            expectedDuration: 30,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'insurance_agency',
        name: 'Insurance Agency',
        description: 'Policy quotes, claims, and renewals.',
        flowTemplateKey: 'finance_and_insurance',
        services: [
          {
            name: 'Policy Consultation',
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Claim Processing',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Policy Renewal',
            expectedDuration: 20,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
  {
    key: 'fitness_and_recreation',
    name: 'Fitness & Recreation',
    description: 'Gyms, studios, sports facilities, and clubs.',
    subTypes: [
      {
        key: 'gym_fitness_center',
        name: 'Gym / Fitness Centre',
        description: 'Facility access, personal training, and classes.',
        flowTemplateKey: 'fitness_and_recreation',
        services: [
          { name: 'Gym Entry', expectedDuration: 90 },
          {
            name: 'Personal Training Session',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Group Fitness Class',
            expectedDuration: 60,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'sports_facility',
        name: 'Sports Facility',
        description: 'Court rentals, swimming pools, and sports clubs.',
        flowTemplateKey: 'fitness_and_recreation',
        services: [
          {
            name: 'Court / Pitch Rental',
            expectedDuration: 60,
            allowAppointments: true,
          },
          { name: 'Pool Access', expectedDuration: 90 },
          { name: 'Equipment Rental', expectedDuration: 10 },
        ],
      },
    ],
  },
  {
    key: 'automotive_and_mechanical',
    name: 'Repairs & Automotive',
    description: 'Car services, panel shops, car washes and device repairs.',
    subTypes: [
      {
        key: 'auto_repair_shop',
        name: 'Auto Repair & Service Centre',
        description: 'Vehicle maintenance, repairs, and diagnostics.',
        stages: [
          'Vehicle check-in',
          'Diagnosis and quote',
          'Work on the car',
          'Quality check',
          'Ready for collection',
        ],
        flowTemplateKey: 'automotive_and_mechanical',
        services: [
          {
            name: 'Scheduled Maintenance',
            stages: [
              'Vehicle check-in',
              'Work on the car',
              'Quality check',
              'Ready for collection',
            ],
            expectedDuration: 120,
            allowAppointments: true,
          },
          {
            name: 'Diagnostic Check',
            stages: [
              'Vehicle check-in',
              'Diagnosis and quote',
              'Work on the car',
              'Ready for collection',
            ],
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Tyre / Oil Change',
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Vehicle Drop-off',
            expectedDuration: 10,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'panel_beater',
        name: 'Panel & Paint Shop',
        description: 'Accident repairs, panel beating and spray painting.',
        flowTemplateKey: 'automotive_and_mechanical',
        services: [
          {
            name: 'Damage Assessment',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Vehicle Drop-off',
            expectedDuration: 15,
            allowAppointments: true,
          },
          {
            name: 'Vehicle Collection',
            expectedDuration: 15,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'device_repair',
        name: 'Phone, Computer & Appliance Repair',
        description:
          'Book in a device, agree a price, and collect it when it is ready.',
        stages: [
          'Book in the device',
          'Check and quote',
          'Repair',
          'Ready to collect',
        ],
        flowTemplateKey: 'device_repair',
        services: [
          {
            name: 'Screen or Battery Replacement',
            stages: ['Book in the device', 'Repair', 'Ready to collect'],
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Fault Finding & Repair',
            stages: [
              'Book in the device',
              'Check and quote',
              'Repair',
              'Ready to collect',
            ],
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Device Collection',
            expectedDuration: 5,
          },
        ],
      },
      {
        key: 'car_wash',
        name: 'Car Wash / Detailing',
        description: 'Vehicle cleaning and detailing services.',
        flowTemplateKey: 'automotive_and_mechanical',
        services: [
          { name: 'Express Car Wash', expectedDuration: 15 },
          {
            name: 'Full Detailing',
            stages: [
              'Vehicle check-in',
              'Work on the car',
              'Ready for collection',
            ],
            expectedDuration: 180,
            allowAppointments: true,
          },
          {
            name: 'Interior Cleaning',
            expectedDuration: 45,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
  {
    key: 'logistics_and_supply_chain',
    name: 'Logistics & Supply Chain',
    description: 'Warehouses, distribution, and freight forwarders.',
    subTypes: [
      {
        key: 'warehouse_distribution',
        name: 'Warehouse & Distribution Centre',
        description: 'Loading docks, receiving, and dispatch.',
        flowTemplateKey: 'logistics_and_supply_chain',
        services: [
          {
            name: 'Inbound Delivery (Receiving)',
            stages: [
              'Go to your bay',
              'Loading or unloading',
              'Goods check',
              'Paperwork and gate pass',
            ],
            expectedDuration: 45,
            allowAppointments: true,
          },
          {
            name: 'Outbound Collection (Dispatch)',
            stages: [
              'Go to your bay',
              'Loading or unloading',
              'Goods check',
              'Paperwork and gate pass',
            ],
            expectedDuration: 45,
            allowAppointments: true,
          },
          { name: 'Driver Check-in', expectedDuration: 10 },
        ],
      },
    ],
  },
  {
    key: 'education_and_training',
    name: 'Education & Training',
    description: 'Schools, universities, and training centers.',
    subTypes: [
      {
        key: 'student_services',
        name: 'Student Services / Administration',
        description: 'Admissions, financial aid, and counseling.',
        flowTemplateKey: 'education_and_training',
        services: [
          {
            name: 'Admissions Counseling',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Financial Aid Consultation',
            expectedDuration: 30,
            allowAppointments: true,
          },
          { name: 'Student ID Collection', expectedDuration: 10 },
          {
            name: 'Academic Advising',
            expectedDuration: 30,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
  {
    key: 'legal_and_professional',
    name: 'Legal & Professional Services',
    description: 'Law firms, accountants, and consultants.',
    subTypes: [
      {
        key: 'law_firm',
        name: 'Law Firm / Legal Practice',
        description: 'Legal consultations, document signing, and meetings.',
        flowTemplateKey: 'legal_and_professional',
        services: [
          {
            name: 'Initial Consultation',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Document Signing',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Client Meeting',
            expectedDuration: 60,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'accounting_firm',
        name: 'Accounting / Tax Firm',
        description: 'Tax prep, audits, and financial planning.',
        flowTemplateKey: 'legal_and_professional',
        services: [
          {
            name: 'Tax Preparation',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Financial Planning',
            expectedDuration: 60,
            allowAppointments: true,
          },
          { name: 'Document Drop-off', expectedDuration: 10 },
        ],
      },
    ],
  },
  {
    key: 'retail_and_commerce',
    name: 'Retail & Commerce',
    description: 'Stores, boutiques, and customer service desks.',
    subTypes: [
      {
        key: 'retail_store',
        name: 'Retail Store',
        description: 'Customer service, returns, and order pickups.',
        flowTemplateKey: 'retail_and_commerce',
        services: [
          {
            name: 'Click & Collect (Order Pickup)',
            stages: ['Preparing your order', 'Ready to collect'],
            expectedDuration: 5,
          },
          { name: 'Returns & Exchanges', expectedDuration: 15 },
          { name: 'Customer Service / Complaints', expectedDuration: 20 },
        ],
      },
      {
        key: 'specialty_retail',
        name: 'Specialty Retail / Boutique',
        description: 'Personal shopping, fittings, and consultations.',
        flowTemplateKey: 'retail_and_commerce',
        services: [
          {
            name: 'Personal Shopping Appointment',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'Product Demonstration',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Fitting / Alterations',
            expectedDuration: 30,
            allowAppointments: true,
          },
        ],
      },
      {
        key: 'phone_store',
        name: 'Phone & Electronics Store',
        description:
          'Contracts, upgrades and quick questions in separate lists.',
        flowTemplateKey: 'retail_and_commerce',
        services: [
          {
            name: 'New Contract or Upgrade',
            expectedDuration: 30,
            allowAppointments: true,
          },
          {
            name: 'Set Up a Device',
            expectedDuration: 20,
            allowAppointments: true,
          },
          {
            name: 'Order Collection',
            expectedDuration: 5,
          },
        ],
      },
    ],
  },
  {
    key: 'corporate_and_hr',
    name: 'Corporate & HR',
    description: 'Offices, visitor management, and employee services.',
    subTypes: [
      {
        key: 'corporate_office',
        name: 'Corporate Office / Headquarters',
        description: 'Visitor management, interviews, and IT support.',
        flowTemplateKey: 'corporate_and_hr',
        services: [
          { name: 'Visitor Check-in', expectedDuration: 5 },
          {
            name: 'Job Interview',
            expectedDuration: 60,
            allowAppointments: true,
          },
          {
            name: 'IT Helpdesk Support',
            expectedDuration: 20,
            allowAppointments: true,
          },
          {
            name: 'HR Consultation',
            expectedDuration: 30,
            allowAppointments: true,
          },
        ],
      },
    ],
  },
];

/** The catalogue entry for a saved business type, if there is one. */
export const findSubType = (key?: string | null): BusinessSubType | undefined =>
  BUSINESS_CATALOG.flatMap((i) => i.subTypes).find((s) => s.key === key);

/**
 * The stages a service starts with, or null when it is a single stop. Uses the
 * business's own type for a name that is not in the catalogue.
 */
export function startingStages(
  businessType: string,
  serviceName: string,
): { templateKey: string; stages: string[] } | null {
  const type = findSubType(businessType);
  const known = type?.services.find((s) => s.name === serviceName);
  const stages = known ? known.stages : type?.stages;
  return type && stages?.length
    ? { templateKey: type.flowTemplateKey, stages }
    : null;
}

/** Tables, dinners and guest lists: one ticket is often for a group. */
export function startsWithPartySize(
  businessType: string,
  serviceName: string,
): boolean {
  const industry = BUSINESS_CATALOG.find((i) =>
    i.subTypes.some((s) => s.key === businessType),
  );
  return (
    ['food_and_beverage', 'events_and_invitations'].includes(
      industry?.key ?? '',
    ) &&
    /\b(tables?|din(e|ing|ner)|lunch|breakfast|brunch|seat(ing|s)?|buffet|guests?)\b/i.test(
      serviceName,
    )
  );
}
