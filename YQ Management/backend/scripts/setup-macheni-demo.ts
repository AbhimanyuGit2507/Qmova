import { PrismaClient, StepType, StepTrigger, PaymentTiming, Role, OperatingMode } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5455/yq_queue?schema=public';

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function seedMacheni() {
  console.log('🚀 Starting Macheni Health Centre Demo Provisioning...');

  const passwordHash = await bcrypt.hash('Macheni123!', 10);
  const oneYearFromNow = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  // 1. Clean up old tenant if exists to avoid conflicts
  const existingTenant = await prisma.tenant.findUnique({
    where: { subdomain: 'macheni' },
    select: { id: true },
  });

  if (existingTenant) {
    console.log('Cleaning up existing "macheni" tenant...');
    await prisma.tenant.delete({
      where: { id: existingTenant.id },
    });
  }

  // 2. Fetch Growth Plan ID
  const growthPlan = await prisma.plan.findFirst({
    where: {
      OR: [
        { type: 'GROWTH' },
        { name: { contains: 'Growth', mode: 'insensitive' } },
      ],
    },
  });

  const planId = growthPlan ? growthPlan.id : '1c451872-fcb8-47c0-8610-cfa3dd093aff';

  // 3. Create Tenant with exact footer contact info & branding
  const tenant = await prisma.tenant.create({
    data: {
      name: 'Macheni Health Centre',
      subdomain: 'macheni',
      businessType: 'hospital',
      operatingMode: OperatingMode.JOURNEY,
      appointmentApprovalMode: 'AUTO',
      supportEmail: 'practicemanager@drmakambeni.co.za',
      supportPhone: '012 703 8123',
      setupComplete: true,
      branding: {
        enabled: true,
        primaryColor: '#4E8C3E',
        secondaryColor: '#D16838',
        accentColor: '#D16838',
        textColor: '#FFFFFF',
        tagline: 'We Care',
        leadPractitioner: 'Dr. George S. Makambeni (MBChB, DOHM, CTFA)',
        website: 'https://drmakambeni.co.za/index2.html',
        corporateArm: 'Macheni Occ Medicare CC',
        phone: '012 703 8123',
        altPhone: '087 077 0779',
        supportEmail: 'practicemanager@drmakambeni.co.za',
        generalEmail: 'info@drmakambeni.co.za',
        address: 'No 26 Block H, Commisioner Str, Soshanguve, Pretoria, 0152',
        operatingHours: 'Sunday–Fri: 08:00 – 18:00 | Saturday: 10:00 – 15:00',
        currency: 'ZAR',
        currencySymbol: 'R',
        timezone: 'Africa/Johannesburg',
      },
      customerExperience: {
        portal: {
          welcomeTitle: 'Macheni Health Centre',
          welcomeMessage: 'Welcome to Macheni Health Centre • "We Care". Check in for your visit or book an appointment online.',
          supportContact: '012 703 8123 | practicemanager@drmakambeni.co.za',
        },
        tvBanner: 'Macheni Health Centre • "We Care" • Track your live queue on WhatsApp',
        smartTvBanner: 'Macheni Health Centre • "We Care" • Track your live queue on WhatsApp',
        tvPrivacyMode: 'FULL_NAME',
        tvVoiceLang: 'en-ZA',
      },
    },
  });

  console.log(`✅ Tenant created: ${tenant.name} (${tenant.id})`);

  // 4. Provision Growth Subscription
  await prisma.subscription.create({
    data: {
      tenantId: tenant.id,
      planId: planId,
      status: 'ACTIVE',
      currentPeriodStart: new Date(),
      currentPeriodEnd: oneYearFromNow,
      renewalDate: oneYearFromNow,
      billingInterval: 'monthly',
      metadata: {
        tierName: 'Growth (Busy Venue)',
        features: {
          tvDisplay: true,
          textToSpeech: true,
          whatsappChat: true,
          customBranding: true,
          reviewAuditing: true,
          whatsappChatbot: true,
        },
      },
    },
  });

  // 5. Create Users (with isDemo: true for seamless direct password login)
  const userManager = await prisma.user.create({
    data: {
      email: 'practicemanager@drmakambeni.co.za',
      name: 'Practice Manager (Front Desk)',
      role: Role.OWNER,
      password: passwordHash,
      phone: '012 703 8123',
      tenantId: tenant.id,
      isDemo: true,
      demoExpiresAt: oneYearFromNow,
      personalSettings: {
        onboardingCompleted: true,
        theme: 'dark',
      },
      allowedPages: [
        'service-desk',
        'my-desk',
        'scan',
        'inbox',
        'appointments',
        'journeys',
        'queues',
        'people',
        'analytics',
        'settings',
        'settings-workspace',
        'settings-operations',
        'settings-team',
        'settings-billing',
        'settings-integrations',
        'settings-payments',
      ],
    },
  });

  const userDoctor = await prisma.user.create({
    data: {
      email: 'dr.makambeni@drmakambeni.co.za',
      name: 'Dr. George S. Makambeni',
      role: Role.ADMIN,
      password: passwordHash,
      phone: '012 703 8123',
      description: 'Lead GP & Occupational Health Doctor (MBChB, DOHM, CTFA)',
      tenantId: tenant.id,
      isDemo: true,
      demoExpiresAt: oneYearFromNow,
      personalSettings: {
        onboardingCompleted: true,
        theme: 'dark',
      },
      allowedPages: [
        'service-desk',
        'my-desk',
        'scan',
        'inbox',
        'appointments',
        'journeys',
        'queues',
        'people',
        'analytics',
        'settings',
      ],
    },
  });

  const userNurse = await prisma.user.create({
    data: {
      email: 'nurse@drmakambeni.co.za',
      name: 'Sister N. Khumalo (Triage Nurse)',
      role: Role.STAFF,
      password: passwordHash,
      phone: '087 077 0779',
      description: 'Clinical Triage, Diagnostics & Occupational Screening Nurse',
      tenantId: tenant.id,
      isDemo: true,
      demoExpiresAt: oneYearFromNow,
      personalSettings: {
        onboardingCompleted: true,
        theme: 'dark',
      },
      allowedPages: ['service-desk', 'my-desk', 'scan'],
    },
  });

  console.log('✅ Created 3 user accounts: Practice Manager, Dr. Makambeni, Nurse Khumalo');

  // 6. Create Location (Soshanguve Block H) with Exact Operating Hours
  const businessHoursConfig = {
    monday: [{ start: '08:00', end: '18:00' }],
    tuesday: [{ start: '08:00', end: '18:00' }],
    wednesday: [{ start: '08:00', end: '18:00' }],
    thursday: [{ start: '08:00', end: '18:00' }],
    friday: [{ start: '08:00', end: '18:00' }],
    saturday: [{ start: '10:00', end: '15:00' }],
    sunday: [{ start: '08:00', end: '18:00' }], // Sunday-Fri 8 AM - 6 PM from clinic footer
  };

  const location = await prisma.location.create({
    data: {
      tenantId: tenant.id,
      name: 'Macheni Health Centre — Soshanguve Block H',
      address: 'No 26 Block H, Commisioner Str, Soshanguve',
      city: 'Pretoria',
      timezone: 'Africa/Johannesburg',
      businessHours: businessHoursConfig,
      buildingMap: {
        smartTvBanner: 'Macheni Health Centre • "We Care" • Track your live queue on WhatsApp',
        voiceAccent: 'en-ZA',
        tvPairingCode: 'MCH-01',
      },
    },
  });

  console.log(`✅ Location created: ${location.name}`);

  // 7. Create Staff Records
  const staffMakambeni = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      userId: userDoctor.id,
      name: 'Dr. George S. Makambeni',
      title: 'Lead GP & Occupational Health Doctor (MBChB, DOHM, CTFA)',
      email: 'dr.makambeni@drmakambeni.co.za',
      phone: '012 703 8123',
      color: '#4E8C3E',
      status: 'ACTIVE',
    },
  });

  const staffNurse = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      userId: userNurse.id,
      name: 'Sister N. Khumalo',
      title: 'Clinical Triage & Screening Nurse',
      email: 'nurse@drmakambeni.co.za',
      phone: '087 077 0779',
      color: '#D16838',
      status: 'ACTIVE',
    },
  });

  const staffFrontDesk = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      userId: userManager.id,
      name: 'Front Desk Reception',
      title: 'Patient Intake & Queue Coordinator',
      email: 'practicemanager@drmakambeni.co.za',
      phone: '012 703 8123',
      color: '#2563EB',
      status: 'ACTIVE',
    },
  });

  const staffGynae = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      name: 'Dr. P. Ndlovu',
      title: 'Consultant Gynaecologist',
      color: '#9333EA',
      status: 'ACTIVE',
    },
  });

  const staffDentist = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      name: 'Dr. T. Mokoena',
      title: 'Dental Surgeon',
      color: '#0D9488',
      status: 'ACTIVE',
    },
  });

  const staffPhysio = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      name: 'Ms. L. Sithole',
      title: 'Physiotherapist',
      color: '#EA580C',
      status: 'ACTIVE',
    },
  });

  const staffPsych = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      name: 'Mr. K. Dlamini',
      title: 'Clinical Psychologist',
      color: '#0284C7',
      status: 'ACTIVE',
    },
  });

  // 8. Customized Booking Questions per Service
  const gpBookingQuestions = [
    {
      id: 'id_number',
      type: 'text',
      label: 'ID Number / Passport Number',
      required: true,
      system: false,
    },
    {
      id: 'payment_method',
      type: 'dropdown',
      label: 'Payment Method',
      required: true,
      options: ['Medical Aid', 'Cash or Card at Clinic', 'EFT / Instant Payment'],
      system: false,
    },
    {
      id: 'medical_aid_details',
      type: 'text',
      label: 'Medical Aid Scheme & Number (e.g. Discovery, Bonitas, GEMS, or N/A)',
      required: false,
      system: false,
    },
    {
      id: 'visit_reason',
      type: 'dropdown',
      label: 'Primary Reason for Visit',
      required: true,
      options: [
        'General Consultation / Acute Illness',
        'Chronic Medication Script Renewal',
        'Vaccination / Immunization',
        'Maternal / Antenatal Checkup',
        'Other Symptoms / Review',
      ],
      system: false,
    },
    {
      id: 'symptoms_notes',
      type: 'textarea',
      label: 'Brief Description of Symptoms / Medical Concern (Optional)',
      required: false,
      system: false,
    },
  ];

  const occupationalBookingQuestions = [
    {
      id: 'id_number',
      type: 'text',
      label: 'ID Number / Passport Number',
      required: true,
      system: false,
    },
    {
      id: 'employer_name',
      type: 'text',
      label: 'Employer / Company Name',
      required: true,
      system: false,
    },
    {
      id: 'employee_number',
      type: 'text',
      label: 'Employee / Staff Clock Number (Optional)',
      required: false,
      system: false,
    },
    {
      id: 'exam_type',
      type: 'dropdown',
      label: 'Occupational Medical Examination Type',
      required: true,
      options: [
        'Pre-Employment Medical',
        'Periodic / Annual Medical',
        'Exit Medical Examination',
        'Working at Heights / Construction Fitness',
        'Food Handler Medical Assessment',
        'Driver / PrDP Medical',
      ],
      system: false,
    },
    {
      id: 'payment_account',
      type: 'dropdown',
      label: 'Billing Account Responsible',
      required: true,
      options: [
        'Corporate Account (Invoiced to Employer)',
        'Employee Self-Pay (Cash / Card)',
      ],
      system: false,
    },
  ];

  const scansBookingQuestions = [
    {
      id: 'id_number',
      type: 'text',
      label: 'ID Number / Passport Number',
      required: true,
      system: false,
    },
    {
      id: 'procedure_type',
      type: 'dropdown',
      label: 'Investigation / Scan Required',
      required: true,
      options: [
        '2D Ultrasound Scan',
        '4D Obstetric Ultrasound',
        'Digital X-Ray (Chest / Spine / Limbs)',
        '12-Lead Resting ECG',
        'Full Blood Count / Biometric Lab Draw',
      ],
      system: false,
    },
    {
      id: 'referral_source',
      type: 'dropdown',
      label: 'Do you have a Doctor\'s Referral / Request Form?',
      required: true,
      options: [
        'Yes - Doctor Request Form on hand',
        'No - Self-referral / Health Check',
      ],
      system: false,
    },
    {
      id: 'payment_method',
      type: 'dropdown',
      label: 'Payment Method',
      required: true,
      options: ['Medical Aid', 'Cash or Card at Clinic'],
      system: false,
    },
  ];

  const specialistBookingQuestions = [
    {
      id: 'id_number',
      type: 'text',
      label: 'ID Number / Passport Number',
      required: true,
      system: false,
    },
    {
      id: 'specialty_chosen',
      type: 'dropdown',
      label: 'Clinical Specialty',
      required: true,
      options: [
        'Gynaecology & Obstetrics',
        'Dental Surgeon',
        'Optometry (Vision & Eye Care)',
        'Podiatry (Foot & Ankle)',
      ],
      system: false,
    },
    {
      id: 'visit_type',
      type: 'dropdown',
      label: 'Consultation Type',
      required: true,
      options: [
        'First Time Specialist Visit',
        'Follow-up Consultation',
        'Procedure / Minor Surgery Booking',
      ],
      system: false,
    },
    {
      id: 'payment_method',
      type: 'dropdown',
      label: 'Payment Method',
      required: true,
      options: ['Medical Aid', 'Cash or Card at Clinic'],
      system: false,
    },
  ];

  const therapyBookingQuestions = [
    {
      id: 'id_number',
      type: 'text',
      label: 'ID Number / Passport Number',
      required: true,
      system: false,
    },
    {
      id: 'therapy_discipline',
      type: 'dropdown',
      label: 'Therapy Discipline Needed',
      required: true,
      options: [
        'Physiotherapy (Injury / Pain / Mobility)',
        'Clinical Psychology (Mental Health & Counselling)',
        'Occupational Therapy',
        'Social Work & Psycho-social Support',
        'Audio & Speech Therapy',
      ],
      system: false,
    },
    {
      id: 'condition_summary',
      type: 'textarea',
      label: 'Brief Description of Injury, Symptoms, or Referral Reason',
      required: false,
      system: false,
    },
    {
      id: 'payment_method',
      type: 'dropdown',
      label: 'Payment Method',
      required: true,
      options: ['Medical Aid', 'Cash or Card at Clinic'],
      system: false,
    },
  ];

  const urgentBookingQuestions = [
    {
      id: 'id_number',
      type: 'text',
      label: 'ID Number / Passport Number',
      required: true,
      system: false,
    },
    {
      id: 'emergency_acuity',
      type: 'dropdown',
      label: 'Presenting Emergency Concern',
      required: true,
      options: [
        'Severe Acute Pain / High Fever',
        'Laceration / Trauma / Minor Wound',
        'Acute Asthma / Breathing Difficulty',
        'Suspected Fracture / Dislocation',
        'General Acute Illness',
      ],
      system: false,
    },
    {
      id: 'payment_method',
      type: 'dropdown',
      label: 'Payment Method',
      required: true,
      options: ['Cash or Card at Counter', 'Medical Aid Emergency Auth'],
      system: false,
    },
  ];

  // 9. Service Definitions with Reasonable Market Prices in ZAR Cents
  const servicesData = [
    {
      key: 'gp',
      name: 'GP / Family Doctor',
      description: 'Comprehensive general outpatient consultations, script renewals, routine checkups, and vaccinations.',
      expectedDuration: 20,
      appointmentGranularityMins: 15,
      allowAppointments: true,
      basePrice: 45000, // R450
      paymentMode: 'OPTIONAL_PREPAY',
      allowOfflinePayment: true,
      enableCatalog: true,
      formConfig: gpBookingQuestions,
      flowType: 1,
      staffIds: [staffMakambeni.id, staffNurse.id, staffFrontDesk.id],
      catalog: [
        { name: 'Standard Consultation', unitPrice: 45000, description: 'Routine GP medical examination and script' },
        { name: 'Chronic Script Renewal', unitPrice: 30000, description: 'Repeat consultation for ongoing prescription renewals' },
        { name: 'Vaccinations', unitPrice: 35000, description: 'Seasonal and required immunization administration' },
        { name: 'Maternal Checkup', unitPrice: 45000, description: 'Antenatal and post-natal maternal health review' },
      ],
    },
    {
      key: 'occupational',
      name: 'Company Medicals (Occupational Health)',
      description: 'Mandatory workplace medicals, audio/lung screening, fit-for-work certificates, and periodic employee assessments.',
      expectedDuration: 45,
      appointmentGranularityMins: 30,
      allowAppointments: true,
      basePrice: 0,
      paymentMode: 'OPTIONAL_PREPAY',
      allowOfflinePayment: true,
      enableCatalog: true,
      formConfig: occupationalBookingQuestions,
      flowType: 2,
      staffIds: [staffMakambeni.id, staffNurse.id],
      catalog: [
        { name: 'Pre-Employment Medical', unitPrice: 85000, description: 'Baseline health evaluation & occupational fitness testing' },
        { name: 'Periodic / Annual Medical', unitPrice: 75000, description: 'Annual regulatory workplace screening and health tracking' },
        { name: 'Exit Medical Examination', unitPrice: 65000, description: 'End-of-service health audit & certificate of exit fitness' },
        { name: 'Working at Heights Medical', unitPrice: 95000, description: 'Rigorous cardiovascular, vertigo, and visual fitness screening' },
        { name: 'Food Handler Medical Assessment', unitPrice: 55000, description: 'Hygiene, skin, and communicable infection clearance' },
      ],
    },
    {
      key: 'scans',
      name: 'Scans, X-Rays & Lab Tests',
      description: 'On-site diagnostic radiology, ultrasound imaging, cardiac ECG, blood draws, and biometric testing.',
      expectedDuration: 25,
      appointmentGranularityMins: 15,
      allowAppointments: true,
      basePrice: 0,
      paymentMode: 'OPTIONAL_PREPAY',
      allowOfflinePayment: true,
      enableCatalog: true,
      formConfig: scansBookingQuestions,
      flowType: 3,
      staffIds: [staffNurse.id, staffMakambeni.id],
      catalog: [
        { name: '2D Ultrasound Scan', unitPrice: 60000, description: 'Diagnostic abdominal, pelvic, or routine obstetric sonography' },
        { name: '4D High-Definition Ultrasound', unitPrice: 95000, description: 'High-definition 4D obstetric and fetal imaging' },
        { name: 'On-Site Digital X-Ray', unitPrice: 50000, description: 'Digital radiological examination of chest, spine, or limbs' },
        { name: 'Cardiac 12-Lead Resting ECG', unitPrice: 65000, description: 'Resting 12-lead electrocardiogram analysis' },
        { name: 'Bloods & Biometric Screening', unitPrice: 40000, description: 'Full lipid profile, glucose, vitals, and lab draw' },
      ],
    },
    {
      key: 'specialists',
      name: 'Specialist Doctors',
      description: 'Consultant appointments including Gynaecologist, Dentist, Optometrist, and Podiatrist.',
      expectedDuration: 30,
      appointmentGranularityMins: 30,
      allowAppointments: true,
      allowProviderSelection: true,
      basePrice: 0,
      paymentMode: 'OPTIONAL_PREPAY',
      allowOfflinePayment: true,
      enableCatalog: true,
      formConfig: specialistBookingQuestions,
      flowType: 1,
      staffIds: [staffGynae.id, staffDentist.id, staffMakambeni.id],
      catalog: [
        { name: 'Gynaecologist Consultation', unitPrice: 85000, description: 'Specialist obstetrics and gynaecological assessment' },
        { name: 'Dentist Consultation & Exam', unitPrice: 55000, description: 'Dental examination, clean, cavity care, and restoration' },
        { name: 'Optometrist Eye Examination', unitPrice: 40000, description: 'Visual acuity, refraction, and optical health screening' },
        { name: 'Podiatrist Foot Consultation', unitPrice: 55000, description: 'Lower limb, ankle, and foot pathology management' },
      ],
    },
    {
      key: 'therapy',
      name: 'Therapy & Counselling',
      description: 'Rehabilitative care, physiotherapy, mental health counselling, and speech/language therapy.',
      expectedDuration: 45,
      appointmentGranularityMins: 30,
      allowAppointments: true,
      allowProviderSelection: true,
      basePrice: 0,
      paymentMode: 'OPTIONAL_PREPAY',
      allowOfflinePayment: true,
      enableCatalog: true,
      formConfig: therapyBookingQuestions,
      flowType: 1,
      staffIds: [staffPhysio.id, staffPsych.id],
      catalog: [
        { name: 'Physiotherapy (45m Session)', unitPrice: 55000, description: 'Musculoskeletal rehabilitation, pain relief, and mobility therapy' },
        { name: 'Clinical Psychologist (50m Consultation)', unitPrice: 95000, description: 'In-depth psychological assessment and psychotherapy session' },
        { name: 'Occupational Therapy (45m Session)', unitPrice: 55000, description: 'Functional independence and workplace adaptation therapy' },
        { name: 'Social Worker Counselling', unitPrice: 45000, description: 'Family support, psycho-social counselling, and community guidance' },
        { name: 'Audio & Speech Therapy', unitPrice: 60000, description: 'Hearing tests, speech rehabilitation, and language coaching' },
      ],
    },
    {
      key: 'urgent',
      name: 'Urgent / Emergency Care',
      description: 'Immediate priority intake for acute symptoms, lacerations, trauma, and rapid medical stabilization.',
      expectedDuration: 30,
      appointmentGranularityMins: 15,
      allowAppointments: false, // Walk-In Only
      basePrice: 50000, // R500
      paymentMode: 'PAY_AT_SERVICE',
      requiresPayment: true,
      allowOfflinePayment: true,
      enableCatalog: false,
      formConfig: urgentBookingQuestions,
      flowType: 1,
      staffIds: [staffNurse.id, staffMakambeni.id],
      catalog: [],
    },
  ];

  // Helper flow step definitions
  const getFlowSteps = (flowType: number) => {
    if (flowType === 2) {
      // Flow 2 — Company Medical
      return [
        { stepOrder: 0, name: 'Check-In', description: 'Patient arrival, ID check, and company verification.', type: StepType.CHECK_IN, trigger: StepTrigger.AUTOMATIC, expectedDuration: 5 },
        { stepOrder: 1, name: 'Screening: Vitals, Hearing & Lung', description: 'Occupational nurse conducts vitals, audiometry, and spirometry testing.', type: StepType.CHECKPOINT, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 15 },
        { stepOrder: 2, name: 'Doctor Sign-Off', description: 'Medical officer physical examination, review of screening results, and sign-off.', type: StepType.SERVICE, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 15 },
        { stepOrder: 3, name: 'Fitness Certificate Ready', description: 'Fit-for-work certificate issued, employer report archived, and checkout.', type: StepType.CHECK_OUT, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 5 },
      ];
    }
    if (flowType === 3) {
      // Flow 3 — Scans & Lab Fast-Track
      return [
        { stepOrder: 0, name: 'Check-In', description: 'Diagnostic arrival, booking check, and preparation.', type: StepType.CHECK_IN, trigger: StepTrigger.AUTOMATIC, expectedDuration: 5 },
        { stepOrder: 1, name: 'Scan / Sample Room', description: 'Ultrasound imaging, X-ray imaging, ECG trace, or blood sample collection.', type: StepType.SERVICE, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 15 },
        { stepOrder: 2, name: 'Results Ready', description: 'Radiology/lab report finalized, digital delivery, and checkout.', type: StepType.CHECK_OUT, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 5 },
      ];
    }
    // Flow 1 — Standard Clinic Visit
    return [
      { stepOrder: 0, name: 'Check-In', description: 'Patient intake, registration, and medical aid confirmation.', type: StepType.CHECK_IN, trigger: StepTrigger.AUTOMATIC, expectedDuration: 5 },
      { stepOrder: 1, name: 'Vitals & Triage', description: 'Blood pressure, glucose, temperature, pulse, and triage acuity assessment.', type: StepType.CHECKPOINT, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 8 },
      { stepOrder: 2, name: 'Consultation', description: 'Clinical evaluation, diagnosis, procedure, and prescription writing.', type: StepType.SERVICE, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 20 },
      { stepOrder: 3, name: 'Checkout & Review', description: 'Prescription collection, payment/receipt settlement, and feedback review.', type: StepType.CHECK_OUT, trigger: StepTrigger.MANUAL_STAFF, expectedDuration: 5 },
    ];
  };

  for (const sDef of servicesData) {
    // 9a. Create Service
    const service = await prisma.service.create({
      data: {
        tenantId: tenant.id,
        locationId: location.id,
        name: sDef.name,
        description: sDef.description,
        expectedDuration: sDef.expectedDuration,
        appointmentGranularityMins: sDef.appointmentGranularityMins,
        allowAppointments: sDef.allowAppointments,
        allowProviderSelection: (sDef as any).allowProviderSelection || false,
        basePrice: sDef.basePrice,
        priceCurrency: 'ZAR',
        paymentMode: sDef.paymentMode,
        requiresPayment: (sDef as any).requiresPayment || false,
        allowOfflinePayment: sDef.allowOfflinePayment,
        useLocationHours: true,
        enableCatalog: sDef.enableCatalog,
        formConfig: sDef.formConfig,
        staff: {
          connect: sDef.staffIds.map((id) => ({ id })),
        },
      },
    });

    console.log(`  ➔ Service: ${service.name} (R${(sDef.basePrice / 100).toFixed(0)})`);

    // 9b. Create Queue for Service
    await prisma.queue.create({
      data: {
        tenantId: tenant.id,
        locationId: location.id,
        name: `${sDef.name} Queue`,
        status: 'ACTIVE',
        tokenDisplayConfig: {
          prefix: sDef.name.substring(0, 2).toUpperCase(),
          voiceEnabled: true,
        },
        services: {
          connect: { id: service.id },
        },
      },
    });

    // 9c. Create Catalog & Items if enabled
    if (sDef.enableCatalog && sDef.catalog.length > 0) {
      const catalog = await prisma.serviceCatalog.create({
        data: {
          tenantId: tenant.id,
          serviceId: service.id,
          name: `${sDef.name} Catalog`,
          currency: 'ZAR',
          isActive: true,
        },
      });

      for (let i = 0; i < sDef.catalog.length; i++) {
        const item = sDef.catalog[i];
        await prisma.serviceCatalogItem.create({
          data: {
            catalogId: catalog.id,
            name: item.name,
            description: item.description,
            unitPrice: item.unitPrice,
            currency: 'ZAR',
            isAvailable: true,
            sortOrder: i + 1,
          },
        });
      }
      console.log(`     Catalog created with ${sDef.catalog.length} items`);
    }

    // 9d. Create ServiceFlow & Steps for this Service
    const steps = getFlowSteps(sDef.flowType);
    const flowName =
      sDef.flowType === 2
        ? 'Company Medical Flow'
        : sDef.flowType === 3
        ? 'Scans & Lab Fast-Track Flow'
        : 'Standard Clinic Visit Flow';

    const flow = await prisma.serviceFlow.create({
      data: {
        tenantId: tenant.id,
        serviceId: service.id,
        name: flowName,
        description: `Dedicated clinical flow for ${sDef.name}`,
        paymentTiming: PaymentTiming.NONE,
      },
    });

    for (const step of steps) {
      await prisma.flowStepTemplate.create({
        data: {
          flowId: flow.id,
          stepOrder: step.stepOrder,
          name: step.name,
          description: step.description,
          type: step.type,
          trigger: step.trigger,
          expectedDuration: step.expectedDuration,
          category: step.type === StepType.CHECK_IN || step.type === StepType.CHECK_OUT ? 'bookend' : 'clinical',
        },
      });
    }
  }

  // 10. Also create 3 tenant-level Standalone Journey Flows (for Journeys canvas overview)
  const masterFlows = [
    {
      name: 'Flow 1 — Standard Clinic Visit',
      description: 'Used by GP, Specialist Doctors, Therapy & Counselling, and Urgent Care.',
      steps: getFlowSteps(1),
    },
    {
      name: 'Flow 2 — Company Medical',
      description: 'Used by Occupational Health & Corporate Medical Examinations.',
      steps: getFlowSteps(2),
    },
    {
      name: 'Flow 3 — Scans & Lab Fast-Track',
      description: 'Used by Radiology, Sonography, ECG, and Biometrics.',
      steps: getFlowSteps(3),
    },
  ];

  for (const mf of masterFlows) {
    const masterFlow = await prisma.serviceFlow.create({
      data: {
        tenantId: tenant.id,
        name: mf.name,
        description: mf.description,
        paymentTiming: PaymentTiming.NONE,
      },
    });

    for (const step of mf.steps) {
      await prisma.flowStepTemplate.create({
        data: {
          flowId: masterFlow.id,
          stepOrder: step.stepOrder,
          name: step.name,
          description: step.description,
          type: step.type,
          trigger: step.trigger,
          expectedDuration: step.expectedDuration,
          category: step.type === StepType.CHECK_IN || step.type === StepType.CHECK_OUT ? 'bookend' : 'clinical',
        },
      });
    }
  }

  console.log('\n======================================================');
  console.log('🎉 MACHENI HEALTH CENTRE DEMO ENVIRONMENT PROVISIONED!');
  console.log('======================================================');
  console.log('Tenant Name:       Macheni Health Centre');
  console.log('Subdomain:         macheni');
  console.log('Plan Tier:         Growth (Busy Venue) - Active');
  console.log('Location:          Macheni Health Centre — Soshanguve Block H');
  console.log('Operating Hours:   Sunday–Fri 08:00–18:00 | Sat 10:00–15:00');
  console.log('\n--- DEMO USER CREDENTIALS ---');
  console.log('1. Practice Manager (Main Admin / Owner):');
  console.log('   Email:    practicemanager@drmakambeni.co.za');
  console.log('   Password: Macheni123!');
  console.log('   Role:     OWNER (Full workspace access)');
  console.log('\n2. Dr. George S. Makambeni (Lead Doctor):');
  console.log('   Email:    dr.makambeni@drmakambeni.co.za');
  console.log('   Password: Macheni123!');
  console.log('   Role:     ADMIN');
  console.log('\n3. Sister N. Khumalo (Triage Nurse):');
  console.log('   Email:    nurse@drmakambeni.co.za');
  console.log('   Password: Macheni123!');
  console.log('   Role:     STAFF (Service Desk / My Station)');
  console.log('======================================================\n');
}

seedMacheni()
  .catch((err) => {
    console.error('❌ Failed to provision demo:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
