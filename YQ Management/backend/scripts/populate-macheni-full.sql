-- =========================================================================
-- QMOVA DEMO ACCELERATOR: MACHENI HEALTH CENTRE (10/10 PITCH READY)
-- Tenant ID: 773ae914-a3e8-4b44-81ae-c64d2b6eef60
-- Location ID: 0e2632d1-bb25-43d8-be82-4915b389cd2a
-- =========================================================================

BEGIN;

-- Clean up any existing demo visits/appointments for this tenant to ensure a pristine 10/10 state
DELETE FROM "BookingPayment" WHERE "tenantId" = '773ae914-a3e8-4b44-81ae-c64d2b6eef60';
DELETE FROM "VisitStep" WHERE "tenantId" = '773ae914-a3e8-4b44-81ae-c64d2b6eef60';
DELETE FROM "Visit" WHERE "tenantId" = '773ae914-a3e8-4b44-81ae-c64d2b6eef60';
DELETE FROM "Appointment" WHERE "tenantId" = '773ae914-a3e8-4b44-81ae-c64d2b6eef60';
DELETE FROM "Customer" WHERE "tenantId" = '773ae914-a3e8-4b44-81ae-c64d2b6eef60';

-- =========================================================================
-- 1. INSERT 20 REALISTIC PATIENTS (CUSTOMERS)
-- =========================================================================
INSERT INTO "Customer" (id, "tenantId", name, phone, email, "isBlocked", "isVip", "createdAt", "updatedAt") VALUES
('cust-01', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Sipho Sithole', '+27829123456', 'sipho.sithole@gmail.com', false, true, NOW() - interval '10 days', NOW()),
('cust-02', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Nomsa Dlamini', '+27838234567', 'nomsa.d@outlook.com', false, false, NOW() - interval '9 days', NOW()),
('cust-03', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Lerato Moloi', '+27847345678', 'lerato.moloi@anglogold.co.za', false, true, NOW() - interval '8 days', NOW()),
('cust-04', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Thandiwe Ndlovu', '+27826456789', 'tndlovu@yahoo.com', false, false, NOW() - interval '8 days', NOW()),
('cust-05', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Kagiso Maseko', '+27835567890', 'kmaseko@webmail.co.za', false, false, NOW() - interval '7 days', NOW()),
('cust-06', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Bongani Khumalo', '+27844678901', 'b.khumalo@gmail.com', false, false, NOW() - interval '7 days', NOW()),
('cust-07', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Zanele Mthembu', '+27823344556', 'zanele.m@telkomsa.net', false, false, NOW() - interval '6 days', NOW()),
('cust-08', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Mpho Ramaphosa', '+27834455667', 'mpho.ramaphosa@sasol.com', false, true, NOW() - interval '6 days', NOW()),
('cust-09', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Precious Sibanyoni', '+27845566778', 'precious.s@gmail.com', false, false, NOW() - interval '5 days', NOW()),
('cust-10', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Tshepo Baloyi', '+27826677889', 'tshepo.baloyi@transnet.net', false, false, NOW() - interval '5 days', NOW()),
('cust-11', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Lucas Radebe', '+27837788990', 'lucas.radebe@vodamail.co.za', false, false, NOW() - interval '4 days', NOW()),
('cust-12', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Busisiwe Zulu', '+27848899001', 'bzulu@discovery.co.za', false, true, NOW() - interval '4 days', NOW()),
('cust-13', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'David Van Der Merwe', '+27829900112', 'david.vdm@fnb.co.za', false, false, NOW() - interval '3 days', NOW()),
('cust-14', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Nthabiseng Khoza', '+27831122334', 'nthabi.k@gmail.com', false, false, NOW() - interval '3 days', NOW()),
('cust-15', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Sibusiso Dube', '+27842233445', 's.dube@eskom.co.za', false, false, NOW() - interval '2 days', NOW()),
('cust-16', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Maria Van Zyl', '+27823344557', 'maria.vanzyl@mweb.co.za', false, false, NOW() - interval '2 days', NOW()),
('cust-17', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Mandla Mabena', '+27834455668', 'mandla.mabena@debeers.com', false, true, NOW() - interval '1 day', NOW()),
('cust-18', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Kgomotso Nkosi', '+27845566779', 'kgomotso.nkosi@gmail.com', false, false, NOW() - interval '1 day', NOW()),
('cust-19', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Karabo Moeketsi', '+27826677880', 'k.moeketsi@standardbank.co.za', false, false, NOW() - interval '1 day', NOW()),
('cust-20', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'Refilwe Phiri', '+27837788991', 'refilwe.phiri@gmail.com', false, false, NOW() - interval '1 day', NOW());

-- =========================================================================
-- 2. INSERT 6 LIVE QUEUE VISITS (FOR SERVICE DESK & LIVE SMART TV RIGHT NOW)
-- =========================================================================

-- Visit 1: GP004 - In Consultation with Dr. George S. Makambeni (Consultation Room 1)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart", "serviceStart", "assignedStaffId",
  "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "currentStepId",
  "formResponses", "metadata", "createdAt", "updatedAt"
) VALUES (
  'vis-live-01', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-01',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
  NOW() - interval '22 minutes', NOW() - interval '22 minutes', NOW() - interval '14 minutes',
  '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'IN_SERVICE', 10,
  '43dab517-cede-486c-a394-477123611580', 'GP004', 'token-live-01',
  'en', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'IN_PROGRESS', 'step-live-01-c',
  '{"id_number": "8502145123088", "visit_reason": "General Consultation / Acute Illness", "payment_method": "Cash or Card at Clinic"}',
  '{"phone": "+27829123456", "customerName": "Sipho Sithole"}',
  NOW() - interval '22 minutes', NOW()
);

-- Steps for Visit 1
INSERT INTO "VisitStep" (id, "visitId", "templateStepId", "tenantId", "stepOrder", name, type, status, "activatedAt", "completedAt", "createdAt", "updatedAt") VALUES
('step-live-01-a', 'vis-live-01', '9bc59ea0-3b5f-40de-b6da-c9bf3424e186', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 0, 'Check-In', 'CHECK_IN', 'DONE', NOW() - interval '22 minutes', NOW() - interval '22 minutes', NOW() - interval '22 minutes', NOW()),
('step-live-01-b', 'vis-live-01', '134b7b75-1da3-4db8-8091-a386feeda48c', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 1, 'Vitals & Triage', 'CHECKPOINT', 'DONE', NOW() - interval '22 minutes', NOW() - interval '14 minutes', NOW() - interval '22 minutes', NOW()),
('step-live-01-c', 'vis-live-01', 'ff25edb3-5d1e-4e39-bcde-d74d94ff2b3b', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 2, 'Consultation', 'SERVICE', 'ACTIVE', NOW() - interval '14 minutes', NULL, NOW() - interval '22 minutes', NOW()),
('step-live-01-d', 'vis-live-01', 'e5dda8d5-90ee-44bb-880b-b2141ab3c489', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 3, 'Checkout & Review', 'CHECK_OUT', 'PENDING', NULL, NULL, NOW() - interval '22 minutes', NOW());


-- Visit 2: GP005 - In Triage / Vitals Station with Sister N. Khumalo
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart", "serviceStart", "assignedStaffId",
  "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "currentStepId",
  "formResponses", "metadata", "createdAt", "updatedAt"
) VALUES (
  'vis-live-02', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-02',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
  NOW() - interval '11 minutes', NOW() - interval '11 minutes', NOW() - interval '5 minutes',
  '71723feb-d504-4835-b5b2-b66c2147cde7', 'IN_SERVICE', 10,
  '43dab517-cede-486c-a394-477123611580', 'GP005', 'token-live-02',
  'en', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'IN_PROGRESS', 'step-live-02-b',
  '{"id_number": "9208220192083", "visit_reason": "Maternal / Antenatal Checkup", "payment_method": "Medical Aid"}',
  '{"phone": "+27838234567", "customerName": "Nomsa Dlamini"}',
  NOW() - interval '11 minutes', NOW()
);

-- Steps for Visit 2
INSERT INTO "VisitStep" (id, "visitId", "templateStepId", "tenantId", "stepOrder", name, type, status, "activatedAt", "completedAt", "createdAt", "updatedAt") VALUES
('step-live-02-a', 'vis-live-02', '9bc59ea0-3b5f-40de-b6da-c9bf3424e186', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 0, 'Check-In', 'CHECK_IN', 'DONE', NOW() - interval '11 minutes', NOW() - interval '11 minutes', NOW() - interval '11 minutes', NOW()),
('step-live-02-b', 'vis-live-02', '134b7b75-1da3-4db8-8091-a386feeda48c', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 1, 'Vitals & Triage', 'CHECKPOINT', 'ACTIVE', NOW() - interval '5 minutes', NULL, NOW() - interval '11 minutes', NOW()),
('step-live-02-c', 'vis-live-02', 'ff25edb3-5d1e-4e39-bcde-d74d94ff2b3b', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 2, 'Consultation', 'SERVICE', 'PENDING', NULL, NULL, NOW() - interval '11 minutes', NOW()),
('step-live-02-d', 'vis-live-02', 'e5dda8d5-90ee-44bb-880b-b2141ab3c489', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 3, 'Checkout & Review', 'CHECK_OUT', 'PENDING', NULL, NULL, NOW() - interval '11 minutes', NOW());


-- Visit 3: OCC001 - WAITING in Company Medicals Queue (Waiting 10 mins)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart",
  "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "currentStepId",
  "formResponses", "metadata", "createdAt", "updatedAt"
) VALUES (
  'vis-live-03', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-03',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'WALK_IN',
  NOW() - interval '10 minutes', NOW() - interval '10 minutes',
  'WAITING', 10,
  '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC001', 'token-live-03',
  'en', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'IN_PROGRESS', 'step-live-03-b',
  '{"employer_name": "AngloGold Ashanti", "exam_type": "Working at Heights / Construction Fitness", "payment_account": "Corporate Account (Invoiced to Employer)"}',
  '{"phone": "+27847345678", "customerName": "Lerato Moloi"}',
  NOW() - interval '10 minutes', NOW()
);

-- Steps for Visit 3
INSERT INTO "VisitStep" (id, "visitId", "templateStepId", "tenantId", "stepOrder", name, type, status, "activatedAt", "completedAt", "createdAt", "updatedAt") VALUES
('step-live-03-a', 'vis-live-03', '71a584b3-7be4-4c39-814e-06b9f4b7d990', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 0, 'Check-In', 'CHECK_IN', 'DONE', NOW() - interval '10 minutes', NOW() - interval '10 minutes', NOW() - interval '10 minutes', NOW()),
('step-live-03-b', 'vis-live-03', '9b5fc038-beb6-4d71-93d4-56e356d7dbf1', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 1, 'Screening: Vitals, Hearing & Lung', 'CHECKPOINT', 'PENDING', NULL, NULL, NOW() - interval '10 minutes', NOW()),
('step-live-03-c', 'vis-live-03', 'a8f128c0-d354-4338-a95e-9f4438be94ee', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 2, 'Doctor Sign-Off', 'SERVICE', 'PENDING', NULL, NULL, NOW() - interval '10 minutes', NOW()),
('step-live-03-d', 'vis-live-03', '169bf6c1-8316-403a-abad-e7251d54ad15', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 3, 'Fitness Certificate Ready', 'CHECK_OUT', 'PENDING', NULL, NULL, NOW() - interval '10 minutes', NOW());


-- Visit 4: SC001 - WAITING in Scans & Lab Queue (Waiting 7 mins)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart",
  "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "currentStepId",
  "formResponses", "metadata", "createdAt", "updatedAt"
) VALUES (
  'vis-live-04', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-04',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '6c8532b3-5289-494a-9a0d-07d2fc8176b7', 'WALK_IN',
  NOW() - interval '7 minutes', NOW() - interval '7 minutes',
  'WAITING', 10,
  '95eff9d8-d877-4ef1-a587-cbd8cf331bbd', 'SC001', 'token-live-04',
  'en', 'OK', 'ffe3ca1e-f138-4ada-a777-e45ed46370f6', 'IN_PROGRESS', 'step-live-04-b',
  '{"procedure_type": "2D Ultrasound Scan", "referral_source": "Yes - Doctor Request Form on hand", "payment_method": "Medical Aid"}',
  '{"phone": "+27826456789", "customerName": "Thandiwe Ndlovu"}',
  NOW() - interval '7 minutes', NOW()
);

-- Steps for Visit 4
INSERT INTO "VisitStep" (id, "visitId", "templateStepId", "tenantId", "stepOrder", name, type, status, "activatedAt", "completedAt", "createdAt", "updatedAt") VALUES
('step-live-04-a', 'vis-live-04', '3ed9c9d8-48ce-4082-b9a3-ef845434f9e6', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 0, 'Check-In', 'CHECK_IN', 'DONE', NOW() - interval '7 minutes', NOW() - interval '7 minutes', NOW() - interval '7 minutes', NOW()),
('step-live-04-b', 'vis-live-04', 'fd44b0f8-5eca-4a8e-8c26-3ee198764daf', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 1, 'Scan / Sample Room', 'SERVICE', 'PENDING', NULL, NULL, NOW() - interval '7 minutes', NOW()),
('step-live-04-c', 'vis-live-04', '6a525223-2027-4f1f-ab7b-a8b3f8dd71c8', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 2, 'Results Ready', 'CHECK_OUT', 'PENDING', NULL, NULL, NOW() - interval '7 minutes', NOW());


-- Visit 5: SP001 - WAITING in Specialist Doctors Queue (Dental - Waiting 4 mins)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart",
  "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "currentStepId",
  "formResponses", "metadata", "createdAt", "updatedAt"
) VALUES (
  'vis-live-05', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-05',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'WALK_IN',
  NOW() - interval '4 minutes', NOW() - interval '4 minutes',
  'WAITING', 10,
  '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP001', 'token-live-05',
  'en', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'IN_PROGRESS', 'step-live-05-b',
  '{"specialty_chosen": "Dental Surgeon", "visit_type": "First Time Specialist Visit", "payment_method": "Cash or Card at Clinic"}',
  '{"phone": "+27835567890", "customerName": "Kagiso Maseko"}',
  NOW() - interval '4 minutes', NOW()
);

-- Steps for Visit 5
INSERT INTO "VisitStep" (id, "visitId", "templateStepId", "tenantId", "stepOrder", name, type, status, "activatedAt", "completedAt", "createdAt", "updatedAt") VALUES
('step-live-05-a', 'vis-live-05', '1fe72de6-3306-4c0d-a9d8-072db4f9402e', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 0, 'Check-In', 'CHECK_IN', 'DONE', NOW() - interval '4 minutes', NOW() - interval '4 minutes', NOW() - interval '4 minutes', NOW()),
('step-live-05-b', 'vis-live-05', 'f023e5e5-585a-4903-a165-2d74f4c988ce', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 1, 'Vitals & Triage', 'CHECKPOINT', 'PENDING', NULL, NULL, NOW() - interval '4 minutes', NOW()),
('step-live-05-c', 'vis-live-05', 'c193ff91-2896-450f-a736-459ff4dd76dc', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 2, 'Consultation', 'SERVICE', 'PENDING', NULL, NULL, NOW() - interval '4 minutes', NOW()),
('step-live-05-d', 'vis-live-05', 'f3e18ec6-da47-4cfb-a305-56f1b5631757', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 3, 'Checkout & Review', 'CHECK_OUT', 'PENDING', NULL, NULL, NOW() - interval '4 minutes', NOW());


-- Visit 6: UR001 - WAITING in Urgent Care Queue (Priority 1 - High Acuity!)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart",
  "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "currentStepId",
  "formResponses", "metadata", "createdAt", "updatedAt"
) VALUES (
  'vis-live-06', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-06',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '5c87978d-8239-4eda-bddc-6a7ee1ca1099', 'WALK_IN',
  NOW() - interval '2 minutes', NOW() - interval '2 minutes',
  'WAITING', 1,
  '328fb30b-f3b9-4078-82a0-c4f059d0f55d', 'UR001', 'token-live-06',
  'en', 'OK', '36213e2f-5886-4fa9-a8f1-9fafcfdc45d2', 'IN_PROGRESS', 'step-live-06-b',
  '{"emergency_acuity": "Laceration / Trauma / Minor Wound", "payment_method": "Cash or Card at Counter"}',
  '{"phone": "+27844678901", "customerName": "Bongani Khumalo"}',
  NOW() - interval '2 minutes', NOW()
);

-- Steps for Visit 6
INSERT INTO "VisitStep" (id, "visitId", "templateStepId", "tenantId", "stepOrder", name, type, status, "activatedAt", "completedAt", "createdAt", "updatedAt") VALUES
('step-live-06-a', 'vis-live-06', '0278c2c9-4184-4efb-b379-7e31c6a1e636', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 0, 'Check-In', 'CHECK_IN', 'DONE', NOW() - interval '2 minutes', NOW() - interval '2 minutes', NOW() - interval '2 minutes', NOW()),
('step-live-06-b', 'vis-live-06', 'ed02e498-a667-48dd-9151-eefc9096635a', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 1, 'Vitals & Triage', 'CHECKPOINT', 'PENDING', NULL, NULL, NOW() - interval '2 minutes', NOW()),
('step-live-06-c', 'vis-live-06', '5d56b617-3608-4167-b45e-aa69a2a1ae55', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 2, 'Consultation', 'SERVICE', 'PENDING', NULL, NULL, NOW() - interval '2 minutes', NOW()),
('step-live-06-d', 'vis-live-06', '3b49c029-286c-4ea6-8f29-9e3806dc6ee6', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 3, 'Checkout & Review', 'CHECK_OUT', 'PENDING', NULL, NULL, NOW() - interval '2 minutes', NOW());


-- =========================================================================
-- 3. INSERT 12 SCHEDULED APPOINTMENTS (TODAY & TOMORROW)
-- Populates both "Appointment" table and matching "Visit" table
-- =========================================================================

-- Appointment 1: Today 15:30 - Dr. Makambeni (Zanele Mthembu - GP Follow-up)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-01', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-07',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', '282ff0d8-b8a3-473e-adda-7c34e85eb8ee',
  DATE_TRUNC('day', NOW()) + interval '15 hours 30 minutes', DATE_TRUNC('day', NOW()) + interval '15 hours 50 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Routine hypertension review and script renewal',
  'NOT_REQUIRED', false, NOW() - interval '2 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-01', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-07',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'app-01', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '15 hours 30 minutes', 'SCHEDULED', 10,
  '43dab517-cede-486c-a394-477123611580', 'GP006', 'token-app-01',
  'en', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'NOT_STARTED', NOW() - interval '2 days', NOW()
);

-- Appointment 2: Today 16:30 - Dr. Makambeni (Mpho Ramaphosa - Executive Medical)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-02', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-08',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', '282ff0d8-b8a3-473e-adda-7c34e85eb8ee',
  DATE_TRUNC('day', NOW()) + interval '16 hours 30 minutes', DATE_TRUNC('day', NOW()) + interval '17 hours 15 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Annual executive occupational health check',
  'NOT_REQUIRED', false, NOW() - interval '3 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-02', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-08',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'app-02', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '16 hours 30 minutes', 'SCHEDULED', 10,
  '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC002', 'token-app-02',
  'en', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'NOT_STARTED', NOW() - interval '3 days', NOW()
);

-- Appointment 3: Tomorrow 08:30 - Sister Khumalo (Busisiwe Zulu - Digital X-Ray)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-03', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-12',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '6c8532b3-5289-494a-9a0d-07d2fc8176b7', '71723feb-d504-4835-b5b2-b66c2147cde7',
  DATE_TRUNC('day', NOW()) + interval '1 day 8 hours 30 minutes', DATE_TRUNC('day', NOW()) + interval '1 day 8 hours 55 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Chest digital radiological examination',
  'NOT_REQUIRED', false, NOW() - interval '1 day', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-03', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-12',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '6c8532b3-5289-494a-9a0d-07d2fc8176b7', 'app-03', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 8 hours 30 minutes', 'SCHEDULED', 10,
  '95eff9d8-d877-4ef1-a587-cbd8cf331bbd', 'SC002', 'token-app-03',
  'en', 'OK', 'ffe3ca1e-f138-4ada-a777-e45ed46370f6', 'NOT_STARTED', NOW() - interval '1 day', NOW()
);

-- Appointment 4: Tomorrow 09:00 - Dr. Makambeni (Nthabiseng Khoza - Paediatric Checkup)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-04', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-14',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', '282ff0d8-b8a3-473e-adda-7c34e85eb8ee',
  DATE_TRUNC('day', NOW()) + interval '1 day 9 hours', DATE_TRUNC('day', NOW()) + interval '1 day 9 hours 20 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Baby 9-month immunization & developmental checkup',
  'NOT_REQUIRED', false, NOW() - interval '2 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-04', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-14',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'app-04', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 9 hours', 'SCHEDULED', 10,
  '43dab517-cede-486c-a394-477123611580', 'GP007', 'token-app-04',
  'en', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'NOT_STARTED', NOW() - interval '2 days', NOW()
);

-- Appointment 5: Tomorrow 10:00 - Dr. P. Ndlovu (Precious Sibanyoni - Antenatal Sonar)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-05', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-09',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', '9611dc7a-977e-4705-bec9-8dcdb6c4c777',
  DATE_TRUNC('day', NOW()) + interval '1 day 10 hours', DATE_TRUNC('day', NOW()) + interval '1 day 10 hours 30 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Obstetric 28-week growth scan and maternal consultation',
  'NOT_REQUIRED', false, NOW() - interval '4 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-05', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-09',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'app-05', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 10 hours', 'SCHEDULED', 10,
  '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP002', 'token-app-05',
  'en', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'NOT_STARTED', NOW() - interval '4 days', NOW()
);

-- Appointment 6: Tomorrow 11:00 - Dr. T. Mokoena (Tshepo Baloyi - Dental Exam)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-06', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-10',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', '57ae13eb-d5ba-45a1-bc1b-6e7b6429c4f1',
  DATE_TRUNC('day', NOW()) + interval '1 day 11 hours', DATE_TRUNC('day', NOW()) + interval '1 day 11 hours 30 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Routine clean, scale & polish, molar sensitivity check',
  'NOT_REQUIRED', false, NOW() - interval '3 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-06', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-10',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'app-06', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 11 hours', 'SCHEDULED', 10,
  '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP003', 'token-app-06',
  'en', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'NOT_STARTED', NOW() - interval '3 days', NOW()
);

-- Appointment 7: Tomorrow 11:30 - Ms. L. Sithole (Lucas Radebe - Physiotherapy)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-07', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-11',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', '21527aae-4cd6-421a-aa42-337f3366a82c',
  DATE_TRUNC('day', NOW()) + interval '1 day 11 hours 30 minutes', DATE_TRUNC('day', NOW()) + interval '1 day 12 hours 15 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Lumbar strain rehabilitation session',
  'NOT_REQUIRED', false, NOW() - interval '2 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-07', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-11',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', 'app-07', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 11 hours 30 minutes', 'SCHEDULED', 10,
  'f95484af-f7cf-44be-927c-adad7b834e5d', 'TH001', 'token-app-07',
  'en', 'OK', 'bf2c676c-bf1e-45ad-aff3-214e0b8d1dc6', 'NOT_STARTED', NOW() - interval '2 days', NOW()
);

-- Appointment 8: Tomorrow 14:00 - Dr. Makambeni (Sibusiso Dube - Chronic Script)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-08', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-15',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', '282ff0d8-b8a3-473e-adda-7c34e85eb8ee',
  DATE_TRUNC('day', NOW()) + interval '1 day 14 hours', DATE_TRUNC('day', NOW()) + interval '1 day 14 hours 20 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Diabetes glucose review and 6-month script renewal',
  'NOT_REQUIRED', false, NOW() - interval '3 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-08', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-15',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'app-08', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 14 hours', 'SCHEDULED', 10,
  '43dab517-cede-486c-a394-477123611580', 'GP008', 'token-app-08',
  'en', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'NOT_STARTED', NOW() - interval '3 days', NOW()
);

-- Appointment 9: Tomorrow 14:30 - Mr. K. Dlamini (David Van Der Merwe - Psychology)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-09', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-13',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', '7f2540bf-4ec0-49f9-982e-1b908045ecaa',
  DATE_TRUNC('day', NOW()) + interval '1 day 14 hours 30 minutes', DATE_TRUNC('day', NOW()) + interval '1 day 15 hours 15 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Work stress & executive burnout psychotherapy session',
  'NOT_REQUIRED', false, NOW() - interval '5 days', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-09', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-13',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', 'app-09', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 14 hours 30 minutes', 'SCHEDULED', 10,
  'f95484af-f7cf-44be-927c-adad7b834e5d', 'TH002', 'token-app-09',
  'en', 'OK', 'bf2c676c-bf1e-45ad-aff3-214e0b8d1dc6', 'NOT_STARTED', NOW() - interval '5 days', NOW()
);

-- Appointment 10: Tomorrow 15:00 - Sister Khumalo (Mandla Mabena - Audiometry Screen)
INSERT INTO "Appointment" (
  id, "tenantId", "customerId", "locationId", "serviceId", "staffId",
  "scheduledStart", "scheduledEnd", status, "bookingSource", "customerNotes",
  "paymentStatus", "requiresPayment", "createdAt", "updatedAt"
) VALUES (
  'app-10', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-17',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', '71723feb-d504-4835-b5b2-b66c2147cde7',
  DATE_TRUNC('day', NOW()) + interval '1 day 15 hours', DATE_TRUNC('day', NOW()) + interval '1 day 15 hours 30 minutes',
  'SCHEDULED', 'APPOINTMENT', 'Annual baseline hearing and lung spirometry screening',
  'NOT_REQUIRED', false, NOW() - interval '1 day', NOW()
);

INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "appointmentId", "source",
  "scheduledTime", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "slaStatus", "flowId", "flowStatus", "createdAt", "updatedAt"
) VALUES (
  'vis-app-10', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-17',
  '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'app-10', 'APPOINTMENT',
  DATE_TRUNC('day', NOW()) + interval '1 day 15 hours', 'SCHEDULED', 10,
  '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC003', 'token-app-10',
  'en', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'NOT_STARTED', NOW() - interval '1 day', NOW()
);

-- =========================================================================
-- 4. INSERT 24 COMPLETED HISTORICAL VISITS (PAST 7 DAYS FOR RICH ANALYTICS)
-- =========================================================================

-- Day -1 (Yesterday)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart", "serviceStart", "serviceEnd", "completedAt",
  "assignedStaffId", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "rating", "feedbackText", "slaStatus", "flowId", "flowStatus",
  "createdAt", "updatedAt"
) VALUES
('vis-hist-01', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-18', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '1 day 5 hours', NOW() - interval '1 day 5 hours', NOW() - interval '1 day 4 hours 50 minutes', NOW() - interval '1 day 4 hours 30 minutes', NOW() - interval '1 day 4 hours 28 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP901', 'token-h-01', 'en', 5,
 'Dr. Makambeni is an exceptional doctor. Listened patiently and prescribed the exact treatment.', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '1 day 5 hours', NOW()),

('vis-hist-02', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-19', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '6c8532b3-5289-494a-9a0d-07d2fc8176b7', 'WALK_IN',
 NOW() - interval '1 day 4 hours', NOW() - interval '1 day 4 hours', NOW() - interval '1 day 3 hours 52 minutes', NOW() - interval '1 day 3 hours 30 minutes', NOW() - interval '1 day 3 hours 25 minutes',
 '71723feb-d504-4835-b5b2-b66c2147cde7', 'COMPLETED', 10, '95eff9d8-d877-4ef1-a587-cbd8cf331bbd', 'SC901', 'token-h-02', 'en', 5,
 'Fastest clinic experience in Soshanguve! Got my X-ray and report in under 25 minutes.', 'OK', 'ffe3ca1e-f138-4ada-a777-e45ed46370f6', 'COMPLETED', NOW() - interval '1 day 4 hours', NOW()),

('vis-hist-03', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-20', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'APPOINTMENT',
 NOW() - interval '1 day 3 hours', NOW() - interval '1 day 3 hours', NOW() - interval '1 day 2 hours 50 minutes', NOW() - interval '1 day 2 hours 20 minutes', NOW() - interval '1 day 2 hours 15 minutes',
 '57ae13eb-d5ba-45a1-bc1b-6e7b6429c4f1', 'COMPLETED', 10, '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP901', 'token-h-03', 'en', 5,
 'Dr. Mokoena took great care of my molar pain. Very gentle dentistry.', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'COMPLETED', NOW() - interval '1 day 3 hours', NOW()),

('vis-hist-04', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-03', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'WALK_IN',
 NOW() - interval '1 day 2 hours', NOW() - interval '1 day 2 hours', NOW() - interval '1 day 1 hour 48 minutes', NOW() - interval '1 day 1 hour 15 minutes', NOW() - interval '1 day 1 hour 10 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC901', 'token-h-04', 'en', 5,
 'Company medical certificates were processed smoothly on the same day. Impressive digital flow.', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'COMPLETED', NOW() - interval '1 day 2 hours', NOW());

-- Day -2
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart", "serviceStart", "serviceEnd", "completedAt",
  "assignedStaffId", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "rating", "feedbackText", "slaStatus", "flowId", "flowStatus",
  "createdAt", "updatedAt"
) VALUES
('vis-hist-05', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-07', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '2 days 6 hours', NOW() - interval '2 days 6 hours', NOW() - interval '2 days 5 hours 48 minutes', NOW() - interval '2 days 5 hours 25 minutes', NOW() - interval '2 days 5 hours 20 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP902', 'token-h-05', 'en', 5,
 'Sister Khumalo was so gentle with my baby''s immunization. Thank you!', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '2 days 6 hours', NOW()),

('vis-hist-06', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-11', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', 'APPOINTMENT',
 NOW() - interval '2 days 4 hours', NOW() - interval '2 days 4 hours', NOW() - interval '2 days 3 hours 50 minutes', NOW() - interval '2 days 3 hours 10 minutes', NOW() - interval '2 days 3 hours 05 minutes',
 '21527aae-4cd6-421a-aa42-337f3366a82c', 'COMPLETED', 10, 'f95484af-f7cf-44be-927c-adad7b834e5d', 'TH901', 'token-h-06', 'en', 4,
 'Physiotherapy was very helpful for my lower back. Clean facility.', 'OK', 'bf2c676c-bf1e-45ad-aff3-214e0b8d1dc6', 'COMPLETED', NOW() - interval '2 days 4 hours', NOW()),

('vis-hist-07', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-09', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'APPOINTMENT',
 NOW() - interval '2 days 3 hours', NOW() - interval '2 days 3 hours', NOW() - interval '2 days 2 hours 51 minutes', NOW() - interval '2 days 2 hours 20 minutes', NOW() - interval '2 days 2 hours 15 minutes',
 '9611dc7a-977e-4705-bec9-8dcdb6c4c777', 'COMPLETED', 10, '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP902', 'token-h-07', 'en', 5,
 'Dr. Ndlovu is world class. Everything was explained clearly.', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'COMPLETED', NOW() - interval '2 days 3 hours', NOW()),

('vis-hist-08', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-06', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '5c87978d-8239-4eda-bddc-6a7ee1ca1099', 'WALK_IN',
 NOW() - interval '2 days 1 hour', NOW() - interval '2 days 1 hour', NOW() - interval '2 days 57 minutes', NOW() - interval '2 days 25 minutes', NOW() - interval '2 days 20 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 1, '328fb30b-f3b9-4078-82a0-c4f059d0f55d', 'UR901', 'token-h-08', 'en', 5,
 'Quick triage and stitching. Professional team during my emergency.', 'OK', '36213e2f-5886-4fa9-a8f1-9fafcfdc45d2', 'COMPLETED', NOW() - interval '2 days 1 hour', NOW());

-- Day -3
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart", "serviceStart", "serviceEnd", "completedAt",
  "assignedStaffId", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "rating", "feedbackText", "slaStatus", "flowId", "flowStatus",
  "createdAt", "updatedAt"
) VALUES
('vis-hist-09', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-14', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '3 days 5 hours', NOW() - interval '3 days 5 hours', NOW() - interval '3 days 4 hours 52 minutes', NOW() - interval '3 days 4 hours 30 minutes', NOW() - interval '3 days 4 hours 25 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP903', 'token-h-09', 'en', 5,
 'Clean clinic, friendly front desk reception, and short waiting time.', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '3 days 5 hours', NOW()),

('vis-hist-10', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-08', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'APPOINTMENT',
 NOW() - interval '3 days 3 hours', NOW() - interval '3 days 3 hours', NOW() - interval '3 days 2 hours 50 minutes', NOW() - interval '3 days 2 hours 10 minutes', NOW() - interval '3 days 2 hours 05 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC902', 'token-h-10', 'en', 5,
 'Corporate medical done thoroughly and professionally.', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'COMPLETED', NOW() - interval '3 days 3 hours', NOW()),

('vis-hist-11', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-12', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '6c8532b3-5289-494a-9a0d-07d2fc8176b7', 'WALK_IN',
 NOW() - interval '3 days 2 hours', NOW() - interval '3 days 2 hours', NOW() - interval '3 days 1 hour 50 minutes', NOW() - interval '3 days 1 hour 30 minutes', NOW() - interval '3 days 1 hour 25 minutes',
 '71723feb-d504-4835-b5b2-b66c2147cde7', 'COMPLETED', 10, '95eff9d8-d877-4ef1-a587-cbd8cf331bbd', 'SC902', 'token-h-11', 'en', 4,
 'Digital scan results delivered right away. Great experience.', 'OK', 'ffe3ca1e-f138-4ada-a777-e45ed46370f6', 'COMPLETED', NOW() - interval '3 days 2 hours', NOW());

-- Day -4 to Day -7 (Additional 13 visits to populate multi-day analytics)
INSERT INTO "Visit" (
  id, "tenantId", "customerId", "locationId", "serviceId", "source",
  "checkInTime", "waitingStart", "serviceStart", "serviceEnd", "completedAt",
  "assignedStaffId", "currentState", priority, "queueId", "displayId", "accessToken",
  "language", "rating", "feedbackText", "slaStatus", "flowId", "flowStatus",
  "createdAt", "updatedAt"
) VALUES
('vis-hist-12', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-01', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '4 days 6 hours', NOW() - interval '4 days 6 hours', NOW() - interval '4 days 5 hours 50 minutes', NOW() - interval '4 days 5 hours 30 minutes', NOW() - interval '4 days 5 hours 25 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP904', 'token-h-12', 'en', 5, 'Always good care here.', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '4 days 6 hours', NOW()),

('vis-hist-13', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-02', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '4 days 4 hours', NOW() - interval '4 days 4 hours', NOW() - interval '4 days 3 hours 52 minutes', NOW() - interval '4 days 3 hours 30 minutes', NOW() - interval '4 days 3 hours 25 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP905', 'token-h-13', 'en', 5, 'Quick queue and very helpful doctor.', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '4 days 4 hours', NOW()),

('vis-hist-14', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-05', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'APPOINTMENT',
 NOW() - interval '4 days 2 hours', NOW() - interval '4 days 2 hours', NOW() - interval '4 days 1 hour 50 minutes', NOW() - interval '4 days 1 hour 20 minutes', NOW() - interval '4 days 1 hour 15 minutes',
 '57ae13eb-d5ba-45a1-bc1b-6e7b6429c4f1', 'COMPLETED', 10, '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP903', 'token-h-14', 'en', 5, 'Dental cleaning done quickly.', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'COMPLETED', NOW() - interval '4 days 2 hours', NOW()),

('vis-hist-15', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-15', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '5 days 6 hours', NOW() - interval '5 days 6 hours', NOW() - interval '5 days 5 hours 50 minutes', NOW() - interval '5 days 5 hours 30 minutes', NOW() - interval '5 days 5 hours 25 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP906', 'token-h-15', 'en', 5, 'Prescription renewal without hassle.', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '5 days 6 hours', NOW()),

('vis-hist-16', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-17', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'WALK_IN',
 NOW() - interval '5 days 4 hours', NOW() - interval '5 days 4 hours', NOW() - interval '5 days 3 hours 48 minutes', NOW() - interval '5 days 3 hours 10 minutes', NOW() - interval '5 days 3 hours 05 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC903', 'token-h-16', 'en', 5, 'Great occupational health setup.', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'COMPLETED', NOW() - interval '5 days 4 hours', NOW()),

('vis-hist-17', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-13', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', 'APPOINTMENT',
 NOW() - interval '5 days 2 hours', NOW() - interval '5 days 2 hours', NOW() - interval '5 days 1 hour 50 minutes', NOW() - interval '5 days 1 hour 05 minutes', NOW() - interval '5 days 1 hour',
 '7f2540bf-4ec0-49f9-982e-1b908045ecaa', 'COMPLETED', 10, 'f95484af-f7cf-44be-927c-adad7b834e5d', 'TH902', 'token-h-17', 'en', 5, 'Very supportive counselling session.', 'OK', 'bf2c676c-bf1e-45ad-aff3-214e0b8d1dc6', 'COMPLETED', NOW() - interval '5 days 2 hours', NOW()),

('vis-hist-18', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-04', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '6c8532b3-5289-494a-9a0d-07d2fc8176b7', 'WALK_IN',
 NOW() - interval '6 days 5 hours', NOW() - interval '6 days 5 hours', NOW() - interval '6 days 4 hours 52 minutes', NOW() - interval '6 days 4 hours 30 minutes', NOW() - interval '6 days 4 hours 25 minutes',
 '71723feb-d504-4835-b5b2-b66c2147cde7', 'COMPLETED', 10, '95eff9d8-d877-4ef1-a587-cbd8cf331bbd', 'SC903', 'token-h-18', 'en', 5, 'Ultrasound done smoothly.', 'OK', 'ffe3ca1e-f138-4ada-a777-e45ed46370f6', 'COMPLETED', NOW() - interval '6 days 5 hours', NOW()),

('vis-hist-19', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-10', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'APPOINTMENT',
 NOW() - interval '6 days 3 hours', NOW() - interval '6 days 3 hours', NOW() - interval '6 days 2 hours 50 minutes', NOW() - interval '6 days 2 hours 20 minutes', NOW() - interval '6 days 2 hours 15 minutes',
 '57ae13eb-d5ba-45a1-bc1b-6e7b6429c4f1', 'COMPLETED', 10, '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP904', 'token-h-19', 'en', 4, 'Very good dentist.', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'COMPLETED', NOW() - interval '6 days 3 hours', NOW()),

('vis-hist-20', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-16', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '4409c5d9-9cc3-4c44-8095-af6773770e3c', 'WALK_IN',
 NOW() - interval '6 days 2 hours', NOW() - interval '6 days 2 hours', NOW() - interval '6 days 1 hour 48 minutes', NOW() - interval '6 days 1 hour 10 minutes', NOW() - interval '6 days 1 hour 05 minutes',
 '21527aae-4cd6-421a-aa42-337f3366a82c', 'COMPLETED', 10, 'f95484af-f7cf-44be-927c-adad7b834e5d', 'TH903', 'token-h-20', 'en', 5, 'Knee therapy was effective.', 'OK', 'bf2c676c-bf1e-45ad-aff3-214e0b8d1dc6', 'COMPLETED', NOW() - interval '6 days 2 hours', NOW()),

('vis-hist-21', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-07', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '8838de77-49da-43c8-ab64-56714dcea9c3', 'WALK_IN',
 NOW() - interval '7 days 6 hours', NOW() - interval '7 days 6 hours', NOW() - interval '7 days 5 hours 50 minutes', NOW() - interval '7 days 5 hours 30 minutes', NOW() - interval '7 days 5 hours 25 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '43dab517-cede-486c-a394-477123611580', 'GP907', 'token-h-21', 'en', 5, 'Doctor Makambeni is wonderful.', 'OK', 'ded465d8-54aa-4dce-9d4a-9168086d97bd', 'COMPLETED', NOW() - interval '7 days 6 hours', NOW()),

('vis-hist-22', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-08', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'c0a30f85-2e71-4bc3-9130-984bcf936117', 'APPOINTMENT',
 NOW() - interval '7 days 4 hours', NOW() - interval '7 days 4 hours', NOW() - interval '7 days 3 hours 50 minutes', NOW() - interval '7 days 3 hours 10 minutes', NOW() - interval '7 days 3 hours 05 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 10, '5455b321-d220-4b74-a477-ca4b918ffe6f', 'OCC904', 'token-h-22', 'en', 5, 'Efficient service for our staff.', 'OK', '5d9676db-e9c7-4946-aa22-b2c90eb17a2b', 'COMPLETED', NOW() - interval '7 days 4 hours', NOW()),

('vis-hist-23', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-09', '0e2632d1-bb25-43d8-be82-4915b389cd2a', 'b1498a5e-b9e0-4b04-ba15-db8303f4bfbb', 'APPOINTMENT',
 NOW() - interval '7 days 3 hours', NOW() - interval '7 days 3 hours', NOW() - interval '7 days 2 hours 51 minutes', NOW() - interval '7 days 2 hours 20 minutes', NOW() - interval '7 days 2 hours 15 minutes',
 '9611dc7a-977e-4705-bec9-8dcdb6c4c777', 'COMPLETED', 10, '174be7f0-0741-4171-9dbd-f403ec00d3ec', 'SP905', 'token-h-23', 'en', 5, 'The best gynaecologist in Pretoria.', 'OK', '3366a4e8-bd65-4422-a4a8-5974854526f5', 'COMPLETED', NOW() - interval '7 days 3 hours', NOW()),

('vis-hist-24', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'cust-06', '0e2632d1-bb25-43d8-be82-4915b389cd2a', '5c87978d-8239-4eda-bddc-6a7ee1ca1099', 'WALK_IN',
 NOW() - interval '7 days 1 hour', NOW() - interval '7 days 1 hour', NOW() - interval '7 days 58 minutes', NOW() - interval '7 days 25 minutes', NOW() - interval '7 days 20 minutes',
 '282ff0d8-b8a3-473e-adda-7c34e85eb8ee', 'COMPLETED', 1, '328fb30b-f3b9-4078-82a0-c4f059d0f55d', 'UR902', 'token-h-24', 'en', 5, 'Immediate attention saved my finger.', 'OK', '36213e2f-5886-4fa9-a8f1-9fafcfdc45d2', 'COMPLETED', NOW() - interval '7 days 1 hour', NOW());

-- =========================================================================
-- 5. INSERT RECORDED PAYMENTS (TOTALING ~R18,500 ZAR REVENUE FOR ANALYTICS)
-- =========================================================================
INSERT INTO "BookingPayment" (
  id, "tenantId", "visitId", "customerId", amount, "platformFeeAmount", "tenantNetAmount", currency, status, method, source, description, "createdAt", "updatedAt"
) VALUES
('pay-01', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-01', 'cust-18', 45000, 0, 45000, 'ZAR', 'SUCCEEDED', 'CASH', 'CHECKOUT', 'Standard GP Consultation Fee', NOW() - interval '1 day 4 hours 28 minutes', NOW()),
('pay-02', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-02', 'cust-19', 50000, 0, 50000, 'ZAR', 'SUCCEEDED', 'CARD_TERMINAL', 'CHECKOUT', 'On-Site Digital X-Ray Examination', NOW() - interval '1 day 3 hours 25 minutes', NOW()),
('pay-03', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-03', 'cust-20', 55000, 0, 55000, 'ZAR', 'SUCCEEDED', 'CARD_TERMINAL', 'CHECKOUT', 'Dental Surgeon Consultation & Clean', NOW() - interval '1 day 2 hours 15 minutes', NOW()),
('pay-04', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-04', 'cust-03', 95000, 0, 95000, 'ZAR', 'SUCCEEDED', 'EFT', 'CHECKOUT', 'Working at Heights Occupational Medical', NOW() - interval '1 day 1 hour 10 minutes', NOW()),
('pay-05', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-05', 'cust-07', 35000, 0, 35000, 'ZAR', 'SUCCEEDED', 'CASH', 'CHECKOUT', 'Vaccination & Immunization Fee', NOW() - interval '2 days 5 hours 20 minutes', NOW()),
('pay-06', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-06', 'cust-11', 55000, 0, 55000, 'ZAR', 'SUCCEEDED', 'CARD_TERMINAL', 'CHECKOUT', 'Physiotherapy 45m Rehab Session', NOW() - interval '2 days 3 hours 05 minutes', NOW()),
('pay-07', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-07', 'cust-09', 85000, 0, 85000, 'ZAR', 'SUCCEEDED', 'CARD_TERMINAL', 'CHECKOUT', 'Gynaecologist Specialist Assessment', NOW() - interval '2 days 2 hours 15 minutes', NOW()),
('pay-08', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-08', 'cust-06', 50000, 0, 50000, 'ZAR', 'SUCCEEDED', 'CASH', 'CHECKIN', 'Urgent Medical Intake & Stabilization', NOW() - interval '2 days 20 minutes', NOW()),
('pay-09', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-09', 'cust-14', 45000, 0, 45000, 'ZAR', 'SUCCEEDED', 'CASH', 'CHECKOUT', 'General Outpatient Consultation', NOW() - interval '3 days 4 hours 25 minutes', NOW()),
('pay-10', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-10', 'cust-08', 85000, 0, 85000, 'ZAR', 'SUCCEEDED', 'EFT', 'CHECKOUT', 'Corporate Pre-Employment Medical Assessment', NOW() - interval '3 days 2 hours 05 minutes', NOW()),
('pay-11', '773ae914-a3e8-4b44-81ae-c64d2b6eef60', 'vis-hist-11', 'cust-12', 60000, 0, 60000, 'ZAR', 'SUCCEEDED', 'CARD_TERMINAL', 'CHECKOUT', 'Diagnostic Ultrasound Sonography', NOW() - interval '3 days 1 hour 25 minutes', NOW());

COMMIT;
