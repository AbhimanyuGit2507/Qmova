import {
  PrismaClient,
  StepType,
  PaymentTiming,
  VisitState,
  VisitStepStatus,
  AppointmentStatus,
  VisitSource,
} from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5455/yq_queue?schema=public';

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const TENANT_ID = '773ae914-a3e8-4b44-81ae-c64d2b6eef60';
const LOCATION_ID = '0e2632d1-bb25-43d8-be82-4915b389cd2a';

// Staff IDs
const STAFF_MAKAMBENI = '282ff0d8-b8a3-473e-adda-7c34e85eb8ee';
const STAFF_NURSE = '71723feb-d504-4835-b5b2-b66c2147cde7';
const STAFF_FRONTDESK = '6e210754-652f-46c9-ab14-85e782277dc5';
const STAFF_GYNAE = '9611dc7a-977e-4705-bec9-8dcdb6c4c777';
const STAFF_DENTIST = '57ae13eb-d5ba-45a1-bc1b-6e7b6429c4f1';
const STAFF_PHYSIO = '21527aae-4cd6-421a-aa42-337f3366a82c';
const STAFF_PSYCH = '7f2540bf-4ec0-49f9-982e-1b908045ecaa';

// Service IDs
const SVC_GP = '8838de77-49da-43c8-ab64-56714dcea9c3';
const SVC_OCC = 'c0a30f85-2e71-4bc3-9130-984bcf936117';
const SVC_SCANS = '6c8532b3-5289-494a-9a0d-07d2fc8176b7';
const SVC_SPECIALIST = 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb';
const SVC_THERAPY = '4409c5d9-9cc3-4c44-8095-af6773770e3c';
const SVC_URGENT = '5c87978d-8239-4eda-bddc-6a7ee1ca1099';

// Queue IDs
const Q_GP = '43dab517-cede-486c-a394-477123611580';
const Q_OCC = '5455b321-d220-4b74-a477-ca4b918ffe6f';
const Q_SCANS = '95eff9d8-d877-4ef1-a587-cbd8cf331bbd';
const Q_SPECIALIST = '174be7f0-0741-4171-9dbd-f403ec00d3ec';
const Q_THERAPY = 'f95484af-f7cf-44be-927c-adad7b834e5d';
const Q_URGENT = '328fb30b-f3b9-4078-82a0-c4f059d0f55d';

// Step IDs
const STEP_GP_CHECKIN = '9bc59ea0-3b5f-40de-b6da-c9bf3424e186';
const STEP_GP_VITALS = '134b7b75-1da3-4db8-8091-a386feeda48c';
const STEP_GP_CONSULT = 'ff25edb3-5d1e-4e39-bcde-d74d94ff2b3b';
const STEP_GP_CHECKOUT = 'e5dda8d5-90ee-44bb-880b-b2141ab3c489';

const STEP_OCC_CHECKIN = '71a584b3-7be4-4c39-814e-06b9f4b7d990';
const STEP_OCC_SCREEN = '9b5fc038-beb6-4d71-93d4-56e356d7dbf1';
const STEP_OCC_DOCTOR = 'a8f128c0-d354-4338-a95e-9f4438be94ee';
const STEP_OCC_CERT = '169bf6c1-8316-403a-abad-e7251d54ad15';

const STEP_SCANS_CHECKIN = '3ed9c9d8-48ce-4082-b9a3-ef845434f9e6';
const STEP_SCANS_ROOM = 'fd44b0f8-5eca-4a8e-8c26-3ee198764daf';
const STEP_SCANS_RESULTS = '6a525223-2027-4f1f-ab7b-a8b3f8dd71c8';

const STEP_SPEC_CHECKIN = '1fe72de6-3306-4c0d-a9d8-072db4f9402e';
const STEP_SPEC_VITALS = 'f023e5e5-585a-4903-a165-2d74f4c988ce';
const STEP_SPEC_CONSULT = 'c193ff91-2896-450f-a736-459ff4dd76dc';
const STEP_SPEC_CHECKOUT = 'f3e18ec6-da47-4cfb-a305-56f1b5631757';

const STEP_URGENT_CHECKIN = '0278c2c9-4184-4efb-b379-7e31c6a1e636';
const STEP_URGENT_VITALS = 'ed02e498-a667-48dd-9151-eefc9096635a';
const STEP_URGENT_CONSULT = '5d56b617-3608-4167-b45e-aa69a2a1ae55';
const STEP_URGENT_CHECKOUT = '3b49c029-286c-4ea6-8f29-9e3806dc6ee6';

// Realistic South African Patients
const PATIENTS = [
  { name: 'Sipho Sithole', phone: '+27821112233', email: 's.sithole@gmail.com', idNo: '8803155029088' },
  { name: 'Lerato Molefe', phone: '+27832223344', email: 'lerato.m@telkomsa.net', idNo: '9207220087085' },
  { name: 'Kagiso Dlamini', phone: '+27843334455', email: 'kdlamini@transnet.net', idNo: '8511045234081' },
  { name: 'Nomvula Khumalo', phone: '+27854445566', email: 'nomvula.khumalo@gmail.com', idNo: '9501180123089' },
  { name: 'Tshepo Baloyi', phone: '+27865556677', email: 't.baloyi@sasol.com', idNo: '8905295345082' },
  { name: 'Bongani Khumalo', phone: '+27876667788', email: 'bonganik@gmail.com', idNo: '9109125456087' },
  { name: 'Zanele Mthembu', phone: '+27827778899', email: 'zmthembu@vodamail.co.za', idNo: '9312050234086' },
  { name: 'Mpho Ramaphosa', phone: '+27838889900', email: 'mpho.r@angloamerican.com', idNo: '8408195123084' },
  { name: 'Precious Sibanyoni', phone: '+27849990011', email: 'precious.s@gmail.com', idNo: '9604300345083' },
  { name: 'Lucas Radebe', phone: '+27851234567', email: 'lradebe@cityofjoburg.org.za', idNo: '7902145012089' },
  { name: 'Busisiwe Zulu', phone: '+27862345678', email: 'bzulu@health.gov.za', idNo: '9006110456088' },
  { name: 'David Van Der Merwe', phone: '+27873456789', email: 'david.vdm@fnb.co.za', idNo: '8204055234085' },
  { name: 'Nthabiseng Khoza', phone: '+27824567890', email: 'nkhoza@gmail.com', idNo: '9408120123087' },
  { name: 'Sibusiso Ndaba', phone: '+27835678901', email: 'sndaba@eskom.co.za', idNo: '8703255345082' },
  { name: 'Pieter Van Zyl', phone: '+27846789012', email: 'pieter.vz@standardbank.co.za', idNo: '8111195012083' },
  { name: 'Kgothatso Maluleke', phone: '+27857890123', email: 'k.maluleke@saps.gov.za', idNo: '9105085456089' },
  { name: 'Lindiwe Mokoena', phone: '+27868901234', email: 'lindi.mokoena@gmail.com', idNo: '9309270234081' },
  { name: 'Thabo Mbeki', phone: '+27879012345', email: 'tmbeki@discovery.co.za', idNo: '8601145123084' },
  { name: 'Ayanda Nkosi', phone: '+27820123456', email: 'ayanda.n@mtn.co.za', idNo: '9510030345086' },
  { name: 'Refilwe Moeketsi', phone: '+27831234567', email: 'refilwem@gmail.com', idNo: '9202280456085' },
  { name: 'Jabulani Tshabalala', phone: '+27842345678', email: 'jtshaba@picknpay.co.za', idNo: '8807165012082' },
  { name: 'Boitumelo Phiri', phone: '+27853456789', email: 'b.phiri@unisa.ac.za', idNo: '9404090123088' },
  { name: 'Keletso Mogale', phone: '+27864567890', email: 'kmogale@woolworths.co.za', idNo: '9012015234083' },
  { name: 'Andile Cele', phone: '+27875678901', email: 'acele@investec.co.za', idNo: '8908235345087' },
];

async function populateDemo() {
  console.log('🏥 Starting Macheni Health Centre 10/10 Demo Population...');

  const now = new Date();

  // 1. Update Staff Weekly Schedules for slot availability
  console.log('📅 Setting up Staff Schedules...');
  const fullWeekSchedule = {
    monday: [{ start: '08:00', end: '18:00' }],
    tuesday: [{ start: '08:00', end: '18:00' }],
    wednesday: [{ start: '08:00', end: '18:00' }],
    thursday: [{ start: '08:00', end: '18:00' }],
    friday: [{ start: '08:00', end: '18:00' }],
    saturday: [{ start: '10:00', end: '15:00' }],
    sunday: [{ start: '08:00', end: '18:00' }],
  };

  await prisma.staff.updateMany({
    where: { tenantId: TENANT_ID },
    data: { weeklySchedule: fullWeekSchedule },
  });

  // 2. Upsert Customer Records
  console.log('👥 Creating Patient Directory...');
  const customerMap: Record<string, any> = {};

  for (const p of PATIENTS) {
    let cust = await prisma.customer.findFirst({
      where: {
        tenantId: TENANT_ID,
        phone: p.phone,
      },
    });

    if (!cust) {
      cust = await prisma.customer.create({
        data: {
          tenantId: TENANT_ID,
          name: p.name,
          phone: p.phone,
          email: p.email,
          notes: `ID: ${p.idNo} • Registered at Macheni Health Centre`,
        },
      });
    } else {
      cust = await prisma.customer.update({
        where: { id: cust.id },
        data: {
          name: p.name,
          email: p.email,
        },
      });
    }
    customerMap[p.name] = cust;
  }
  console.log(`✅ ${Object.keys(customerMap).length} patient profiles ready.`);

  // 3. Clear any conflicting active visits from prior quick tests so state is pristine
  await prisma.visit.deleteMany({
    where: {
      tenantId: TENANT_ID,
      currentState: { in: ['WAITING', 'CALLED', 'IN_SERVICE'] },
    },
  });

  // 4. Create Active Visits for the Live Service Desk & TV
  console.log('⚡ Creating Active Queue Visits for Service Desk & Live TV...');

  // 4a. Ticket GP001: In consultation with Dr. George Makambeni
  const custSipho = customerMap['Sipho Sithole'];
  const start12MinAgo = new Date(now.getTime() - 12 * 60 * 1000);
  const visitGP1 = await prisma.visit.create({
    data: {
      tenantId: TENANT_ID,
      locationId: LOCATION_ID,
      customerId: custSipho.id,
      serviceId: SVC_GP,
      queueId: Q_GP,
      displayId: 'GP001',
      currentState: VisitState.IN_SERVICE,
      source: VisitSource.WALK_IN,
      priority: 0,
      assignedStaffId: STAFF_MAKAMBENI,
      waitingStart: new Date(now.getTime() - 25 * 60 * 1000),
      serviceStart: start12MinAgo,
      formResponses: {
        id_number: '8803155029088',
        payment_method: 'Medical Aid',
        medical_aid_details: 'Discovery Classic Comprehensive (902834712)',
        visit_reason: 'Chronic Medication Script Renewal',
        symptoms_notes: 'Hypertension checkup and 6-month chronic repeat prescription.',
      },
      metadata: { customerName: custSipho.name, phone: custSipho.phone },
    },
  });

  await prisma.visitStep.createMany({
    data: [
      {
        visitId: visitGP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_CHECKIN,
        stepOrder: 0,
        name: 'Check-In',
        type: StepType.CHECK_IN,
        status: VisitStepStatus.DONE,
      },
      {
        visitId: visitGP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_VITALS,
        stepOrder: 1,
        name: 'Vitals & Triage',
        type: StepType.CHECKPOINT,
        status: VisitStepStatus.DONE,
        assignedStaffId: STAFF_NURSE,
      },
      {
        visitId: visitGP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_CONSULT,
        stepOrder: 2,
        name: 'Consultation',
        type: StepType.SERVICE,
        status: VisitStepStatus.ACTIVE,
        assignedStaffId: STAFF_MAKAMBENI,
        unlockedAt: start12MinAgo,
      },
      {
        visitId: visitGP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_CHECKOUT,
        stepOrder: 3,
        name: 'Checkout & Review',
        type: StepType.CHECK_OUT,
        status: VisitStepStatus.LOCKED,
      },
    ],
  });

  // 4b. Ticket GP002: In Vitals & Triage with Sister Khumalo
  const custLerato = customerMap['Lerato Molefe'];
  const start4MinAgo = new Date(now.getTime() - 4 * 60 * 1000);
  const visitGP2 = await prisma.visit.create({
    data: {
      tenantId: TENANT_ID,
      locationId: LOCATION_ID,
      customerId: custLerato.id,
      serviceId: SVC_GP,
      queueId: Q_GP,
      displayId: 'GP002',
      currentState: VisitState.IN_SERVICE,
      source: VisitSource.WALK_IN,
      priority: 0,
      assignedStaffId: STAFF_NURSE,
      waitingStart: new Date(now.getTime() - 10 * 60 * 1000),
      serviceStart: start4MinAgo,
      formResponses: {
        id_number: '9207220087085',
        payment_method: 'Cash or Card at Clinic',
        visit_reason: 'General Consultation / Acute Illness',
        symptoms_notes: 'Throat infection, mild fever (38.2°C), and headache since yesterday.',
      },
      metadata: { customerName: custLerato.name, phone: custLerato.phone },
    },
  });

  await prisma.visitStep.createMany({
    data: [
      {
        visitId: visitGP2.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_CHECKIN,
        stepOrder: 0,
        name: 'Check-In',
        type: StepType.CHECK_IN,
        status: VisitStepStatus.DONE,
      },
      {
        visitId: visitGP2.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_VITALS,
        stepOrder: 1,
        name: 'Vitals & Triage',
        type: StepType.CHECKPOINT,
        status: VisitStepStatus.ACTIVE,
        assignedStaffId: STAFF_NURSE,
        unlockedAt: start4MinAgo,
      },
      {
        visitId: visitGP2.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_CONSULT,
        stepOrder: 2,
        name: 'Consultation',
        type: StepType.SERVICE,
        status: VisitStepStatus.LOCKED,
      },
      {
        visitId: visitGP2.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_GP_CHECKOUT,
        stepOrder: 3,
        name: 'Checkout & Review',
        type: StepType.CHECK_OUT,
        status: VisitStepStatus.LOCKED,
      },
    ],
  });

  // 4c. Ticket OC001: Waiting for Doctor Sign-Off (Screening complete)
  const custKagiso = customerMap['Kagiso Dlamini'];
  const visitOC1 = await prisma.visit.create({
    data: {
      tenantId: TENANT_ID,
      locationId: LOCATION_ID,
      customerId: custKagiso.id,
      serviceId: SVC_OCC,
      queueId: Q_OCC,
      displayId: 'OC001',
      currentState: VisitState.WAITING,
      source: VisitSource.WALK_IN,
      priority: 0,
      waitingStart: new Date(now.getTime() - 8 * 60 * 1000),
      formResponses: {
        id_number: '8511045234081',
        employer_name: 'Transnet Freight Rail',
        employee_number: 'TFR-90218',
        exam_type: 'Working at Heights / Construction Fitness',
        payment_account: 'Corporate Account (Invoiced to Employer)',
      },
      metadata: { customerName: custKagiso.name, phone: custKagiso.phone },
    },
  });

  await prisma.visitStep.createMany({
    data: [
      {
        visitId: visitOC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_OCC_CHECKIN,
        stepOrder: 0,
        name: 'Check-In',
        type: StepType.CHECK_IN,
        status: VisitStepStatus.DONE,
      },
      {
        visitId: visitOC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_OCC_SCREEN,
        stepOrder: 1,
        name: 'Screening: Vitals, Hearing & Lung',
        type: StepType.CHECKPOINT,
        status: VisitStepStatus.DONE,
        assignedStaffId: STAFF_NURSE,
      },
      {
        visitId: visitOC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_OCC_DOCTOR,
        stepOrder: 2,
        name: 'Doctor Sign-Off',
        type: StepType.SERVICE,
        status: VisitStepStatus.QUEUED,
      },
      {
        visitId: visitOC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_OCC_CERT,
        stepOrder: 3,
        name: 'Fitness Certificate Ready',
        type: StepType.CHECK_OUT,
        status: VisitStepStatus.LOCKED,
      },
    ],
  });

  // 4d. Ticket SC001: Waiting in Ultrasound Queue
  const custNomvula = customerMap['Nomvula Khumalo'];
  const visitSC1 = await prisma.visit.create({
    data: {
      tenantId: TENANT_ID,
      locationId: LOCATION_ID,
      customerId: custNomvula.id,
      serviceId: SVC_SCANS,
      queueId: Q_SCANS,
      displayId: 'SC001',
      currentState: VisitState.WAITING,
      source: VisitSource.WALK_IN,
      priority: 0,
      waitingStart: new Date(now.getTime() - 5 * 60 * 1000),
      formResponses: {
        id_number: '9501180123089',
        procedure_type: '4D Obstetric Ultrasound',
        referral_source: 'Yes - Doctor Request Form on hand',
        payment_method: 'Medical Aid',
      },
      metadata: { customerName: custNomvula.name, phone: custNomvula.phone },
    },
  });

  await prisma.visitStep.createMany({
    data: [
      {
        visitId: visitSC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SCANS_CHECKIN,
        stepOrder: 0,
        name: 'Check-In',
        type: StepType.CHECK_IN,
        status: VisitStepStatus.DONE,
      },
      {
        visitId: visitSC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SCANS_ROOM,
        stepOrder: 1,
        name: 'Scan / Sample Room',
        type: StepType.SERVICE,
        status: VisitStepStatus.QUEUED,
      },
      {
        visitId: visitSC1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SCANS_RESULTS,
        stepOrder: 2,
        name: 'Results Ready',
        type: StepType.CHECK_OUT,
        status: VisitStepStatus.LOCKED,
      },
    ],
  });

  // 4e. Ticket SP001: Waiting in Specialist Dental Queue
  const custTshepo = customerMap['Tshepo Baloyi'];
  const visitSP1 = await prisma.visit.create({
    data: {
      tenantId: TENANT_ID,
      locationId: LOCATION_ID,
      customerId: custTshepo.id,
      serviceId: SVC_SPECIALIST,
      queueId: Q_SPECIALIST,
      displayId: 'SP001',
      currentState: VisitState.WAITING,
      source: VisitSource.WALK_IN,
      priority: 0,
      waitingStart: new Date(now.getTime() - 3 * 60 * 1000),
      formResponses: {
        id_number: '8905295345082',
        specialty_chosen: 'Dental Surgeon',
        visit_type: 'First Time Specialist Visit',
        payment_method: 'Cash or Card at Clinic',
      },
      metadata: { customerName: custTshepo.name, phone: custTshepo.phone },
    },
  });

  await prisma.visitStep.createMany({
    data: [
      {
        visitId: visitSP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SPEC_CHECKIN,
        stepOrder: 0,
        name: 'Check-In',
        type: StepType.CHECK_IN,
        status: VisitStepStatus.DONE,
      },
      {
        visitId: visitSP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SPEC_VITALS,
        stepOrder: 1,
        name: 'Vitals & Triage',
        type: StepType.CHECKPOINT,
        status: VisitStepStatus.DONE,
        assignedStaffId: STAFF_NURSE,
      },
      {
        visitId: visitSP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SPEC_CONSULT,
        stepOrder: 2,
        name: 'Consultation',
        type: StepType.SERVICE,
        status: VisitStepStatus.QUEUED,
        assignedStaffId: STAFF_DENTIST,
      },
      {
        visitId: visitSP1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_SPEC_CHECKOUT,
        stepOrder: 3,
        name: 'Checkout & Review',
        type: StepType.CHECK_OUT,
        status: VisitStepStatus.LOCKED,
      },
    ],
  });

  // 4f. Ticket UR001: Urgent Emergency Care Intake (Priority High)
  const custBongani = customerMap['Bongani Khumalo'];
  const visitUR1 = await prisma.visit.create({
    data: {
      tenantId: TENANT_ID,
      locationId: LOCATION_ID,
      customerId: custBongani.id,
      serviceId: SVC_URGENT,
      queueId: Q_URGENT,
      displayId: 'UR001',
      currentState: VisitState.WAITING,
      source: VisitSource.WALK_IN,
      priority: 50, // High emergency priority
      waitingStart: new Date(now.getTime() - 1 * 60 * 1000),
      formResponses: {
        id_number: '9109125456087',
        emergency_acuity: 'Laceration / Trauma / Minor Wound',
        payment_method: 'Cash or Card at Counter',
      },
      metadata: { customerName: custBongani.name, phone: custBongani.phone },
    },
  });

  await prisma.visitStep.createMany({
    data: [
      {
        visitId: visitUR1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_URGENT_CHECKIN,
        stepOrder: 0,
        name: 'Check-In',
        type: StepType.CHECK_IN,
        status: VisitStepStatus.DONE,
      },
      {
        visitId: visitUR1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_URGENT_VITALS,
        stepOrder: 1,
        name: 'Vitals & Triage',
        type: StepType.CHECKPOINT,
        status: VisitStepStatus.QUEUED,
      },
      {
        visitId: visitUR1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_URGENT_CONSULT,
        stepOrder: 2,
        name: 'Consultation',
        type: StepType.SERVICE,
        status: VisitStepStatus.LOCKED,
      },
      {
        visitId: visitUR1.id,
        tenantId: TENANT_ID,
        templateStepId: STEP_URGENT_CHECKOUT,
        stepOrder: 3,
        name: 'Checkout & Review',
        type: StepType.CHECK_OUT,
        status: VisitStepStatus.LOCKED,
      },
    ],
  });

  console.log('✅ Active visits created (GP001 in consult, GP002 in triage, OC001 waiting, SC001 waiting, SP001 waiting, UR001 urgent waiting).');

  // 5. Populate Appointments (Today & Tomorrow)
  console.log('📅 Populating Scheduled Appointments...');
  await prisma.appointment.deleteMany({ where: { tenantId: TENANT_ID } });

  const appointmentsData = [
    // Today Afternoon
    {
      cust: customerMap['David Van Der Merwe'],
      svcId: SVC_THERAPY,
      staffId: STAFF_PSYCH,
      startOffsetHours: 1.5, // 1h 30m from now
      durationMins: 45,
      notes: 'Cognitive behavioral consultation & workplace stress management.',
    },
    {
      cust: customerMap['Busisiwe Zulu'],
      svcId: SVC_SCANS,
      staffId: STAFF_NURSE,
      startOffsetHours: 2.0,
      durationMins: 25,
      notes: 'Chest X-Ray and Full Blood Count diagnostic follow-up.',
    },
    {
      cust: customerMap['Nthabiseng Khoza'],
      svcId: SVC_GP,
      staffId: STAFF_MAKAMBENI,
      startOffsetHours: 3.0,
      durationMins: 20,
      notes: 'Pediatric vaccination (14-week schedule) and wellness check.',
    },
    // Tomorrow Morning
    {
      cust: customerMap['Zanele Mthembu'],
      svcId: SVC_GP,
      staffId: STAFF_MAKAMBENI,
      startOffsetHours: 14.0, // Tomorrow morning ~08:30
      durationMins: 20,
      notes: 'Routine GP examination and maternal health consultation.',
    },
    {
      cust: customerMap['Mpho Ramaphosa'],
      svcId: SVC_OCC,
      staffId: STAFF_MAKAMBENI,
      startOffsetHours: 15.0, // Tomorrow morning ~09:30
      durationMins: 45,
      notes: 'Annual Occupational Medical Certificate for Anglo American.',
    },
    {
      cust: customerMap['Precious Sibanyoni'],
      svcId: SVC_SPECIALIST,
      staffId: STAFF_GYNAE,
      startOffsetHours: 16.0, // Tomorrow ~10:30
      durationMins: 30,
      notes: 'Antenatal third-trimester assessment with Dr. Ndlovu.',
    },
    {
      cust: customerMap['Lucas Radebe'],
      svcId: SVC_THERAPY,
      staffId: STAFF_PHYSIO,
      startOffsetHours: 17.5, // Tomorrow ~12:00
      durationMins: 45,
      notes: 'Lumbar spine physiotherapy and posture rehabilitation.',
    },
    {
      cust: customerMap['Sibusiso Ndaba'],
      svcId: SVC_GP,
      staffId: STAFF_MAKAMBENI,
      startOffsetHours: 20.0, // Tomorrow afternoon ~14:30
      durationMins: 20,
      notes: 'Hypertension review and repeat chronic medication authorization.',
    },
  ];

  for (const appt of appointmentsData) {
    const start = new Date(now.getTime() + appt.startOffsetHours * 60 * 60 * 1000);
    const end = new Date(start.getTime() + appt.durationMins * 60 * 1000);

    const createdAppt = await prisma.appointment.create({
      data: {
        tenantId: TENANT_ID,
        locationId: LOCATION_ID,
        customerId: appt.cust.id,
        serviceId: appt.svcId,
        staffId: appt.staffId,
        scheduledStart: start,
        scheduledEnd: end,
        status: AppointmentStatus.SCHEDULED,
        bookingSource: VisitSource.APPOINTMENT,
        customerNotes: appt.notes,
      },
    });

    // Also link a scheduled visit so both views display it
    await prisma.visit.create({
      data: {
        tenantId: TENANT_ID,
        locationId: LOCATION_ID,
        customerId: appt.cust.id,
        serviceId: appt.svcId,
        appointmentId: createdAppt.id,
        scheduledTime: start,
        source: VisitSource.APPOINTMENT,
        currentState: VisitState.SCHEDULED,
        notes: appt.notes,
        metadata: {
          customerName: appt.cust.name,
          phone: appt.cust.phone,
        },
      },
    });
  }
  console.log(`✅ ${appointmentsData.length} appointments populated on calendar.`);

  // 6. Populate 45 Historical Completed Visits across the Past 7 Days
  console.log('📊 Populating Historical Completed Visits for Rich Analytics...');

  const REVIEWS = [
    { rating: 5, text: 'Dr. Makambeni is an exceptional doctor. Listened patiently and prescribed the exact treatment.' },
    { rating: 5, text: 'Sister Khumalo made my daughter feel so calm during her injections. World-class care.' },
    { rating: 5, text: 'Fastest clinic experience in Soshanguve! Got my X-ray results in under 20 minutes.' },
    { rating: 5, text: 'Company medical certificates were processed smoothly on the same day. Very professional.' },
    { rating: 4, text: 'Clean clinic and helpful reception team. Much better than sitting in public clinic queues.' },
    { rating: 5, text: 'The WhatsApp queue updates kept me informed while I waited outside in my car. Brilliant!' },
    { rating: 5, text: 'Dr. Ndlovu is so compassionate. Wonderful ultrasound appointment.' },
    { rating: 5, text: 'Friendly staff and prompt attention. Highly recommend Macheni Health Centre.' },
    { rating: 4, text: 'Great service and short wait time. Will definitely return for regular checkups.' },
    { rating: 5, text: 'Very modern clinic. Booking online was effortless.' },
  ];

  const historicalPatients = PATIENTS.slice(6);
  const svcs = [SVC_GP, SVC_OCC, SVC_SCANS, SVC_SPECIALIST, SVC_THERAPY];
  const staffList = [STAFF_MAKAMBENI, STAFF_NURSE, STAFF_GYNAE, STAFF_DENTIST, STAFF_PHYSIO];

  // Distribute over past 7 days
  for (let day = 1; day <= 7; day++) {
    // 6 visits per day
    for (let v = 0; v < 6; v++) {
      const pIdx = (day * 6 + v) % historicalPatients.length;
      const p = historicalPatients[pIdx];
      const cust = customerMap[p.name];
      const svcId = svcs[v % svcs.length];
      const staffId = staffList[v % staffList.length];

      // Time of day between 08:30 and 16:30
      const hour = 8 + Math.floor((v * 1.5) + (day % 2));
      const minute = (v * 17) % 60;

      const visitDate = new Date(now);
      visitDate.setDate(now.getDate() - day);
      visitDate.setHours(hour, minute, 0, 0);

      const waitMins = 8 + ((day * 3 + v * 2) % 10); // 8 to 17 mins
      const durationMins = 15 + ((day * 2 + v * 4) % 18); // 15 to 32 mins

      const waitStart = new Date(visitDate);
      const sStart = new Date(waitStart.getTime() + waitMins * 60 * 1000);
      const sEnd = new Date(sStart.getTime() + durationMins * 60 * 1000);

      const review = REVIEWS[(day + v) % REVIEWS.length];

      await prisma.visit.create({
        data: {
          tenantId: TENANT_ID,
          locationId: LOCATION_ID,
          customerId: cust.id,
          serviceId: svcId,
          assignedStaffId: staffId,
          source: v % 3 === 0 ? VisitSource.APPOINTMENT : VisitSource.WALK_IN,
          currentState: VisitState.COMPLETED,
          createdAt: waitStart,
          actualArrival: waitStart,
          checkInTime: waitStart,
          waitingStart: waitStart,
          serviceStart: sStart,
          serviceEnd: sEnd,
          completedAt: sEnd,
          rating: review.rating,
          feedbackText: review.text,
          metadata: {
            customerName: cust.name,
            phone: cust.phone,
          },
        },
      });
    }
  }

  console.log('✅ 42 historical completed visits with ratings and feedback populated.');
  console.log('🎉 10/10 Pitch-Ready Demo Environment Complete!');
}

populateDemo()
  .catch((err) => {
    console.error('❌ Error populating demo data:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
