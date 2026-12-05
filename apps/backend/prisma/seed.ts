import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });
dotenv.config();
import {
  AccountStatus,
  AiRequestStatus,
  AiReviewDecision,
  AssociateVerificationStatus,
  BookingStatus,
  CarePackType,
  CarePlanStatus,
  DocumentReviewStatus,
  Gender,
  MedicationIntakeStatus,
  MobilityLevel,
  NotificationChannel,
  PaymentStatus,
  Prisma,
  PrismaClient,
  UserRole,
  VerificationDocumentType,
  VisitLocationEventType,
  VisitSlotWindow,
  VisitStatus,
} from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

// Deterministic UUIDs for idempotent re-seeding across all child entities
const IDS = {
  users: {
    admin: '10000000-0000-4000-8000-000000000001',
    customerRohan: '10000000-0000-4000-8000-000000000002',
    associatePriya: '10000000-0000-4000-8000-000000000003',
    associateAmit: '10000000-0000-4000-8000-000000000004',
  },
  profiles: {
    customerRohan: '20000000-0000-4000-8000-000000000001',
    associatePriya: '20000000-0000-4000-8000-000000000002',
    associateAmit: '20000000-0000-4000-8000-000000000003',
    familyMemberMadhukar: '20000000-0000-4000-8000-000000000004',
    addressKothrud: '20000000-0000-4000-8000-000000000005',
  },
  services: {
    wellness2h: '30000000-0000-4000-8000-000000000001',
    companionship4h: '30000000-0000-4000-8000-000000000002',
    recovery6h: '30000000-0000-4000-8000-000000000003',
    monthly3Pack: '30000000-0000-4000-8000-000000000004',
  },
  carePlan: {
    activePlan: '40000000-0000-4000-8000-000000000001',
    taskVitals: '40000000-0000-4000-8000-000000000002',
    taskMeds: '40000000-0000-4000-8000-000000000003',
    taskMobility: '40000000-0000-4000-8000-000000000004',
  },
  bookings: {
    recurrenceGroupDec: '50000000-0000-4000-8000-000000000099',
    pastCompleted: '50000000-0000-4000-8000-000000000001',
    upcomingVisit2: '50000000-0000-4000-8000-000000000002',
    upcomingVisit3: '50000000-0000-4000-8000-000000000003',
  },
  visits: {
    pastCompleted: '60000000-0000-4000-8000-000000000001',
    upcomingVisit2: '60000000-0000-4000-8000-000000000002',
    upcomingVisit3: '60000000-0000-4000-8000-000000000003',
  },
  billing: {
    paymentDec: '70000000-0000-4000-8000-000000000001',
    invoiceDec: '70000000-0000-4000-8000-000000000002',
  },
  ai: {
    requestPast: '80000000-0000-4000-8000-000000000001',
    summaryPast: '80000000-0000-4000-8000-000000000002',
    reviewPast: '80000000-0000-4000-8000-000000000003',
  },
};

async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function seedDatabase(): Promise<void> {
  const [adminHash, customerHash, associateHash] = await Promise.all([
    hashPassword('Admin@12345'),
    hashPassword('Customer@12345'),
    hashPassword('Associate@12345'),
  ]);

  // 1. Users (Admin, Customer, 2 Associates)
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@carebridge.in' },
    update: {
      fullName: 'Ananya Deshpande (Ops Lead)',
      phone: '+919820000001',
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
    },
    create: {
      id: IDS.users.admin,
      email: 'admin@carebridge.in',
      phone: '+919820000001',
      passwordHash: adminHash,
      fullName: 'Ananya Deshpande (Ops Lead)',
      role: UserRole.ADMIN,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
    },
  });

  const rohanUser = await prisma.user.upsert({
    where: { email: 'rohan.sharma@example.com' },
    update: {
      fullName: 'Rohan Sharma',
      phone: '+919822011101',
      passwordHash: customerHash,
      role: UserRole.CUSTOMER,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
    },
    create: {
      id: IDS.users.customerRohan,
      email: 'rohan.sharma@example.com',
      phone: '+919822011101',
      passwordHash: customerHash,
      fullName: 'Rohan Sharma',
      role: UserRole.CUSTOMER,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
    },
  });

  const priyaUser = await prisma.user.upsert({
    where: { email: 'priya.nair@carebridge.in' },
    update: {
      fullName: 'Priya Nair',
      phone: '+919822022201',
      passwordHash: associateHash,
      role: UserRole.ASSOCIATE,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
    },
    create: {
      id: IDS.users.associatePriya,
      email: 'priya.nair@carebridge.in',
      phone: '+919822022201',
      passwordHash: associateHash,
      fullName: 'Priya Nair',
      role: UserRole.ASSOCIATE,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
    },
  });

  const amitUser = await prisma.user.upsert({
    where: { email: 'amit.kulkarni@carebridge.in' },
    update: {
      fullName: 'Amit Kulkarni',
      phone: '+919822022202',
      passwordHash: associateHash,
      role: UserRole.ASSOCIATE,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
    },
    create: {
      id: IDS.users.associateAmit,
      email: 'amit.kulkarni@carebridge.in',
      phone: '+919822022202',
      passwordHash: associateHash,
      fullName: 'Amit Kulkarni',
      role: UserRole.ASSOCIATE,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
    },
  });

  // Notification preferences for seeded users
  for (const user of [adminUser, rohanUser, priyaUser, amitUser]) {
    await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        pushEnabled: true,
        smsEnabled: true,
        emailEnabled: true,
        sosVoiceEnabled: true,
      },
    });
  }

  // 2. Customer & Associate Profiles
  const rohanCustomer = await prisma.customerProfile.upsert({
    where: { userId: rohanUser.id },
    update: {
      emergencyAlternatePhone: '+919822011102',
      billingName: 'Rohan Sharma',
      preferredLanguage: 'English',
      deletedAt: null,
    },
    create: {
      id: IDS.profiles.customerRohan,
      userId: rohanUser.id,
      emergencyAlternatePhone: '+919822011102',
      billingName: 'Rohan Sharma',
      preferredLanguage: 'English',
      notes: 'Lives in Bengaluru; checks in on father in Kothrud, Pune.',
    },
  });

  const priyaProfile = await prisma.associateProfile.upsert({
    where: { userId: priyaUser.id },
    update: {
      verificationStatus: AssociateVerificationStatus.APPROVED,
      isAvailableForWork: true,
      preferredAreas: ['Kothrud', 'Karve Nagar', 'Deccan', 'Prabhat Road'],
      languagesSpoken: ['Marathi', 'Hindi', 'English', 'Malayalam'],
      specializations: ['Vitals Monitoring', 'Diabetes Care', 'Medication Audits', 'Mobility Support'],
      yearsExperience: 6,
      policeVerificationRef: 'PUNE-PCC-2026-08421',
      ratingAverage: new Prisma.Decimal('4.92'),
      completedVisitsCount: 48,
      deletedAt: null,
    },
    create: {
      id: IDS.profiles.associatePriya,
      userId: priyaUser.id,
      verificationStatus: AssociateVerificationStatus.APPROVED,
      isAvailableForWork: true,
      preferredAreas: ['Kothrud', 'Karve Nagar', 'Deccan', 'Prabhat Road'],
      languagesSpoken: ['Marathi', 'Hindi', 'English', 'Malayalam'],
      specializations: ['Vitals Monitoring', 'Diabetes Care', 'Medication Audits', 'Mobility Support'],
      yearsExperience: 6,
      bio: 'Trained geriatric care specialist with 6 years of elder wellness experience across West Pune.',
      policeVerificationRef: 'PUNE-PCC-2026-08421',
      ratingAverage: new Prisma.Decimal('4.92'),
      completedVisitsCount: 48,
    },
  });

  const amitProfile = await prisma.associateProfile.upsert({
    where: { userId: amitUser.id },
    update: {
      verificationStatus: AssociateVerificationStatus.DOCUMENTS_SUBMITTED,
      isAvailableForWork: false,
      preferredAreas: ['Baner', 'Aundh', 'Pashan'],
      languagesSpoken: ['Marathi', 'Hindi', 'English'],
      specializations: ['Companionship', 'Post-Hospital Mobility'],
      yearsExperience: 2,
      deletedAt: null,
    },
    create: {
      id: IDS.profiles.associateAmit,
      userId: amitUser.id,
      verificationStatus: AssociateVerificationStatus.DOCUMENTS_SUBMITTED,
      isAvailableForWork: false,
      preferredAreas: ['Baner', 'Aundh', 'Pashan'],
      languagesSpoken: ['Marathi', 'Hindi', 'English'],
      specializations: ['Companionship', 'Post-Hospital Mobility'],
      yearsExperience: 2,
      bio: 'Caregiver awaiting Pune Police Clearance verification.',
    },
  });

  // Associate documents & verification records
  await prisma.associateDocument.upsert({
    where: { id: '21000000-0000-4000-8000-000000000001' },
    update: { status: DocumentReviewStatus.VERIFIED, reviewedById: adminUser.id },
    create: {
      id: '21000000-0000-4000-8000-000000000001',
      associateId: priyaProfile.id,
      docType: VerificationDocumentType.POLICE_CLEARANCE,
      storageKey: `associates/${priyaProfile.id}/police-clearance-sample.pdf`,
      mimeType: 'application/pdf',
      fileSizeBytes: 245760,
      status: DocumentReviewStatus.VERIFIED,
      reviewedById: adminUser.id,
      reviewedAt: new Date('2026-11-01T10:00:00Z'),
    },
  });

  await prisma.associateDocument.upsert({
    where: { id: '21000000-0000-4000-8000-000000000002' },
    update: { status: DocumentReviewStatus.PENDING },
    create: {
      id: '21000000-0000-4000-8000-000000000002',
      associateId: amitProfile.id,
      docType: VerificationDocumentType.AADHAAR,
      storageKey: `associates/${amitProfile.id}/aadhaar-front-sample.jpg`,
      mimeType: 'image/jpeg',
      fileSizeBytes: 184320,
      status: DocumentReviewStatus.PENDING,
    },
  });

  await prisma.associateVerification.upsert({
    where: { id: '22000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '22000000-0000-4000-8000-000000000001',
      associateId: priyaProfile.id,
      stage: 'FINAL_APPROVAL',
      status: AssociateVerificationStatus.APPROVED,
      policeClearanceRef: 'PUNE-PCC-2026-08421',
      reviewedById: adminUser.id,
      reviewNotes: 'All documents, training certificate, and Pune PCC verified.',
      decidedAt: new Date('2026-11-01T11:00:00Z'),
    },
  });

  await prisma.associateVerification.upsert({
    where: { id: '22000000-0000-4000-8000-000000000002' },
    update: {},
    create: {
      id: '22000000-0000-4000-8000-000000000002',
      associateId: amitProfile.id,
      stage: 'DOCUMENT_INTAKE',
      status: AssociateVerificationStatus.DOCUMENTS_SUBMITTED,
      reviewNotes: 'Awaiting Police Clearance Certificate upload and ops review.',
    },
  });

  // Priya weekly availability (Mon-Sat 08:00-19:00)
  for (let day = 1; day <= 6; day += 1) {
    const availId = `23000000-0000-4000-8000-00000000000${day}`;
    await prisma.associateAvailability.upsert({
      where: { id: availId },
      update: { isAvailable: true, startTime: '08:00', endTime: '19:00' },
      create: {
        id: availId,
        associateId: priyaProfile.id,
        dayOfWeek: day,
        startTime: '08:00',
        endTime: '19:00',
        isAvailable: true,
        note: 'West Pune standard shift',
      },
    });
  }

  // 3. Family Member (Elderly Parent in Pune with Preferred Associate = Priya Nair)
  const madhukarMember = await prisma.familyMember.upsert({
    where: { id: IDS.profiles.familyMemberMadhukar },
    update: {
      preferredAssociateId: priyaProfile.id,
      localEmergencyContactName: 'Suresh Joshi (Next-door Neighbor)',
      localEmergencyContactPhone: '+919822033301',
      localEmergencyContactRelation: 'Neighbor',
      primaryPhysicianName: 'Dr. Kavita Gokhale',
      primaryPhysicianPhone: '+919822044401',
      medicalConditionsSummary: 'Stage 1 Hypertension, Type 2 Diabetes (controlled), mild knee osteoarthritis.',
      allergies: ['Sulfa drugs', 'Dust pollen'],
      deletedAt: null,
    },
    create: {
      id: IDS.profiles.familyMemberMadhukar,
      customerId: rohanCustomer.id,
      preferredAssociateId: priyaProfile.id,
      fullName: 'Madhukar Sharma',
      age: 76,
      gender: Gender.MALE,
      relationshipToCustomer: 'Father',
      mobilityLevel: MobilityLevel.ASSISTED,
      localEmergencyContactName: 'Suresh Joshi (Next-door Neighbor)',
      localEmergencyContactPhone: '+919822033301',
      localEmergencyContactRelation: 'Neighbor',
      primaryPhysicianName: 'Dr. Kavita Gokhale',
      primaryPhysicianPhone: '+919822044401',
      medicalConditionsSummary: 'Stage 1 Hypertension, Type 2 Diabetes (controlled), mild knee osteoarthritis.',
      allergies: ['Sulfa drugs', 'Dust pollen'],
      preferredLanguage: 'Marathi',
    },
  });

  const kothrudAddress = await prisma.customerAddress.upsert({
    where: { id: IDS.profiles.addressKothrud },
    update: {
      latitude: new Prisma.Decimal('18.5074000'),
      longitude: new Prisma.Decimal('73.8077000'),
      isPrimary: true,
      deletedAt: null,
    },
    create: {
      id: IDS.profiles.addressKothrud,
      customerId: rohanCustomer.id,
      familyMemberId: madhukarMember.id,
      label: 'Father Home — Kothrud',
      addressLine1: 'Flat 402, Gulmohar Residency, Paud Road',
      addressLine2: 'Near MIT College Gate',
      locality: 'Kothrud',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411038',
      latitude: new Prisma.Decimal('18.5074000'),
      longitude: new Prisma.Decimal('73.8077000'),
      accessNotes: 'Lift available up to 4th floor. Security gate code shared via app.',
      isPrimary: true,
    },
  });

  // 4. Care Services (4 required services)
  const servicesData = [
    {
      id: IDS.services.wellness2h,
      code: 'ESSENTIAL_WELLNESS_2H',
      name: 'Essential Wellness Check-in',
      description: '2-hour periodic wellness check-in covering vitals measurement, scheduled medication box audit, hydration check, and family handover summary.',
      carePackType: CarePackType.SINGLE_VISIT,
      visitsIncluded: 1,
      durationMinutes: 120,
      basePrice: new Prisma.Decimal('999.00'),
      taxRatePercent: new Prisma.Decimal('18.00'),
      sacCode: '999319',
    },
    {
      id: IDS.services.companionship4h,
      code: 'COMPANIONSHIP_MOBILITY_4H',
      name: 'Companionship & Mobility Care',
      description: '4-hour visit combining vitals & medication audit with assisted walks, reading/conversation, light meal prep check, and respite care.',
      carePackType: CarePackType.SINGLE_VISIT,
      visitsIncluded: 1,
      durationMinutes: 240,
      basePrice: new Prisma.Decimal('1799.00'),
      taxRatePercent: new Prisma.Decimal('18.00'),
      sacCode: '999319',
    },
    {
      id: IDS.services.recovery6h,
      code: 'POST_HOSPITAL_RECOVERY_6H',
      name: 'Post-Hospital Recovery Support',
      description: '6-hour extended non-clinical recovery support, discharge routine adherence documentation, vitals tracking, and caregiver respite.',
      carePackType: CarePackType.SINGLE_VISIT,
      visitsIncluded: 1,
      durationMinutes: 360,
      basePrice: new Prisma.Decimal('2699.00'),
      taxRatePercent: new Prisma.Decimal('18.00'),
      sacCode: '999319',
    },
    {
      id: IDS.services.monthly3Pack,
      code: 'MONTHLY_3_VISIT_PACK',
      name: 'Monthly 3-Visit Wellness Pack',
      description: 'CareBridge flagship monthly bundle: 3 structured 2-hour visits spaced every 10 days with continuity-matched associate and 15-day Gap Snapshot.',
      carePackType: CarePackType.MONTHLY_3_VISITS,
      visitsIncluded: 3,
      durationMinutes: 120,
      basePrice: new Prisma.Decimal('2699.00'),
      taxRatePercent: new Prisma.Decimal('18.00'),
      sacCode: '999319',
    },
  ];

  for (const svc of servicesData) {
    await prisma.careService.upsert({
      where: { code: svc.code },
      update: svc,
      create: svc,
    });
  }

  // 5. Active CarePlan & Tasks
  const carePlan = await prisma.carePlan.upsert({
    where: { id: IDS.carePlan.activePlan },
    update: { status: CarePlanStatus.ACTIVE, deletedAt: null },
    create: {
      id: IDS.carePlan.activePlan,
      customerId: rohanCustomer.id,
      familyMemberId: madhukarMember.id,
      careServiceId: IDS.services.monthly3Pack,
      title: 'Bi-Weekly Wellness & Diabetes Monitoring Plan',
      goalsSummary: 'Track fasting/random glucose, morning BP, pill organizer refill status, and 15-min balcony walk.',
      scheduleNotes: '3 visits per month (roughly 1st, 11th, and 22nd) between 08:00 and 11:00 IST.',
      scheduledMedicationsJson: [
        { name: 'Telmisartan', dosage: '40 mg', schedule: 'Morning after breakfast' },
        { name: 'Metformin SR', dosage: '500 mg', schedule: 'Morning & Night after meals' },
        { name: 'Atorvastatin', dosage: '10 mg', schedule: 'Bedtime' },
      ],
      status: CarePlanStatus.ACTIVE,
      startDate: new Date('2026-11-01'),
    },
  });

  const planTasks = [
    {
      id: IDS.carePlan.taskVitals,
      title: 'Measure resting BP, Pulse, SpO2 & Random Glucose',
      instructions: 'Wait 5 minutes seated before taking BP reading on left arm.',
      category: 'VITALS',
      sortOrder: 1,
    },
    {
      id: IDS.carePlan.taskMeds,
      title: 'Audit 14-day pill organizer & document intake',
      instructions: 'Check strip expiry dates and count remaining tablets for refill alerts.',
      category: 'MEDICATION_AUDIT',
      sortOrder: 2,
    },
    {
      id: IDS.carePlan.taskMobility,
      title: 'Assisted 15-minute corridor/terrace walk & hydration check',
      instructions: 'Ensure supportive footwear and confirm 2 glasses of water intake.',
      category: 'COMPANIONSHIP',
      sortOrder: 3,
    },
  ];

  for (const task of planTasks) {
    await prisma.carePlanTask.upsert({
      where: { id: task.id },
      update: { title: task.title, instructions: task.instructions, sortOrder: task.sortOrder },
      create: {
        id: task.id,
        carePlanId: carePlan.id,
        title: task.title,
        instructions: task.instructions,
        category: task.category,
        isMandatory: true,
        sortOrder: task.sortOrder,
      },
    });
  }

  // 6. Bookings & Visits (Monthly 3-Visit Pack: 1 past completed + 2 upcoming)
  // Pack total: 2699.00 subtotal + 485.82 tax (18%) = 3184.82 -> per-visit allocation recorded cleanly
  const pastBooking = await prisma.booking.upsert({
    where: { bookingNumber: 'CB-202612-0001' },
    update: {},
    create: {
      id: IDS.bookings.pastCompleted,
      bookingNumber: 'CB-202612-0001',
      customerId: rohanCustomer.id,
      familyMemberId: madhukarMember.id,
      addressId: kothrudAddress.id,
      careServiceId: IDS.services.monthly3Pack,
      carePlanId: carePlan.id,
      recurrenceGroupId: IDS.bookings.recurrenceGroupDec,
      carePackType: CarePackType.MONTHLY_3_VISITS,
      packCycleMonth: '2026-12',
      status: BookingStatus.COMPLETED,
      scheduledDate: new Date('2026-12-01'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
      specialInstructions: 'Please check Metformin strip count before leaving.',
      subtotalAmount: new Prisma.Decimal('899.67'),
      taxAmount: new Prisma.Decimal('161.94'),
      totalAmount: new Prisma.Decimal('1061.61'),
    },
  });

  const upcomingBooking2 = await prisma.booking.upsert({
    where: { bookingNumber: 'CB-202612-0002' },
    update: {},
    create: {
      id: IDS.bookings.upcomingVisit2,
      bookingNumber: 'CB-202612-0002',
      customerId: rohanCustomer.id,
      familyMemberId: madhukarMember.id,
      addressId: kothrudAddress.id,
      careServiceId: IDS.services.monthly3Pack,
      carePlanId: carePlan.id,
      recurrenceGroupId: IDS.bookings.recurrenceGroupDec,
      carePackType: CarePackType.MONTHLY_3_VISITS,
      packCycleMonth: '2026-12',
      status: BookingStatus.ASSIGNED,
      scheduledDate: new Date('2026-12-12'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
      specialInstructions: 'Verify if Metformin SR refill arrived from Apollo Pharmacy.',
      subtotalAmount: new Prisma.Decimal('899.67'),
      taxAmount: new Prisma.Decimal('161.94'),
      totalAmount: new Prisma.Decimal('1061.61'),
    },
  });

  const upcomingBooking3 = await prisma.booking.upsert({
    where: { bookingNumber: 'CB-202612-0003' },
    update: {},
    create: {
      id: IDS.bookings.upcomingVisit3,
      bookingNumber: 'CB-202612-0003',
      customerId: rohanCustomer.id,
      familyMemberId: madhukarMember.id,
      addressId: kothrudAddress.id,
      careServiceId: IDS.services.monthly3Pack,
      carePlanId: carePlan.id,
      recurrenceGroupId: IDS.bookings.recurrenceGroupDec,
      carePackType: CarePackType.MONTHLY_3_VISITS,
      packCycleMonth: '2026-12',
      status: BookingStatus.ASSIGNED,
      scheduledDate: new Date('2026-12-23'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
      subtotalAmount: new Prisma.Decimal('899.66'),
      taxAmount: new Prisma.Decimal('161.94'),
      totalAmount: new Prisma.Decimal('1061.60'),
    },
  });

  // Assignments matching Preferred Associate Priya Nair
  const assignments = [
    { id: '51000000-0000-4000-8000-000000000001', bookingId: pastBooking.id },
    { id: '51000000-0000-4000-8000-000000000002', bookingId: upcomingBooking2.id },
    { id: '51000000-0000-4000-8000-000000000003', bookingId: upcomingBooking3.id },
  ];
  for (const a of assignments) {
    await prisma.bookingAssignment.upsert({
      where: { id: a.id },
      update: {},
      create: {
        id: a.id,
        bookingId: a.bookingId,
        associateId: priyaProfile.id,
        assignedById: adminUser.id,
        isPreferredMatch: true,
        isActive: true,
        assignmentNote: 'Continuity match: Family preferred associate Priya Nair.',
      },
    });
  }

  // Booking status history for past booking
  await prisma.bookingStatusHistory.upsert({
    where: { id: '52000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '52000000-0000-4000-8000-000000000001',
      bookingId: pastBooking.id,
      fromStatus: BookingStatus.ASSIGNED,
      toStatus: BookingStatus.COMPLETED,
      changedById: priyaUser.id,
      reason: 'Associate checked out and submitted handover note.',
    },
  });

  // Visits (1 completed + 2 scheduled/assigned)
  const pastVisit = await prisma.visit.upsert({
    where: { id: IDS.visits.pastCompleted },
    update: {},
    create: {
      id: IDS.visits.pastCompleted,
      bookingId: pastBooking.id,
      familyMemberId: madhukarMember.id,
      associateId: priyaProfile.id,
      status: VisitStatus.COMPLETED,
      scheduledDate: new Date('2026-12-01'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
      checkedInAt: new Date('2026-12-01T08:12:00+05:30'),
      checkedOutAt: new Date('2026-12-01T10:15:00+05:30'),
      handoverNoteForNext:
        'Mr. Sharma was cheerful and walked 15 mins with cane support. Metformin SR 500mg has ~5 days supply left — reminded Rohan for refill before Dec 12 visit.',
      summaryReportText:
        'Routine wellness check-in completed smoothly. Resting vitals were within expected baseline (BP 128/80, SpO2 98%). Morning medications were taken on schedule; Metformin SR refill flagged for family.',
      isReportPublished: true,
      publishedAt: new Date('2026-12-01T11:30:00+05:30'),
    },
  });

  await prisma.visit.upsert({
    where: { id: IDS.visits.upcomingVisit2 },
    update: {},
    create: {
      id: IDS.visits.upcomingVisit2,
      bookingId: upcomingBooking2.id,
      familyMemberId: madhukarMember.id,
      associateId: priyaProfile.id,
      status: VisitStatus.ASSIGNED,
      scheduledDate: new Date('2026-12-12'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
    },
  });

  await prisma.visit.upsert({
    where: { id: IDS.visits.upcomingVisit3 },
    update: {},
    create: {
      id: IDS.visits.upcomingVisit3,
      bookingId: upcomingBooking3.id,
      familyMemberId: madhukarMember.id,
      associateId: priyaProfile.id,
      status: VisitStatus.ASSIGNED,
      scheduledDate: new Date('2026-12-23'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
    },
  });

  // Past Visit Observations: Tasks, Locations, Vitals, Medication Documentation, Note, AI Summary
  await prisma.visitTask.upsert({
    where: { id: '61000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '61000000-0000-4000-8000-000000000001',
      visitId: pastVisit.id,
      carePlanTaskId: IDS.carePlan.taskVitals,
      title: 'Measure resting BP, Pulse, SpO2 & Random Glucose',
      isCompleted: true,
      completedAt: new Date('2026-12-01T08:30:00+05:30'),
      sortOrder: 1,
    },
  });

  await prisma.visitLocation.upsert({
    where: { id: '62000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '62000000-0000-4000-8000-000000000001',
      visitId: pastVisit.id,
      eventType: VisitLocationEventType.CHECK_IN,
      latitude: new Prisma.Decimal('18.5074500'),
      longitude: new Prisma.Decimal('73.8077400'),
      accuracyMeters: new Prisma.Decimal('14.50'),
      distanceFromHomeM: new Prisma.Decimal('7.10'),
      isWithinGeofence: true,
      recordedAt: new Date('2026-12-01T08:12:00+05:30'),
    },
  });

  await prisma.visitLocation.upsert({
    where: { id: '62000000-0000-4000-8000-000000000002' },
    update: {},
    create: {
      id: '62000000-0000-4000-8000-000000000002',
      visitId: pastVisit.id,
      eventType: VisitLocationEventType.CHECK_OUT,
      latitude: new Prisma.Decimal('18.5074200'),
      longitude: new Prisma.Decimal('73.8077100'),
      accuracyMeters: new Prisma.Decimal('12.00'),
      distanceFromHomeM: new Prisma.Decimal('2.45'),
      isWithinGeofence: true,
      recordedAt: new Date('2026-12-01T10:15:00+05:30'),
    },
  });

  await prisma.vitalRecord.upsert({
    where: { id: '63000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '63000000-0000-4000-8000-000000000001',
      visitId: pastVisit.id,
      familyMemberId: madhukarMember.id,
      recordedById: priyaUser.id,
      systolicBp: 128,
      diastolicBp: 80,
      heartRateBpm: 74,
      spo2Percent: 98,
      temperatureC: new Prisma.Decimal('36.7'),
      bloodGlucoseMgDl: new Prisma.Decimal('134.00'),
      weightKg: new Prisma.Decimal('69.50'),
      notes: 'Post-breakfast reading taken 90 mins after light poha.',
      recordedAt: new Date('2026-12-01T08:35:00+05:30'),
    },
  });

  await prisma.medicationRecord.upsert({
    where: { id: '64000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '64000000-0000-4000-8000-000000000001',
      visitId: pastVisit.id,
      familyMemberId: madhukarMember.id,
      recordedById: priyaUser.id,
      medicationName: 'Telmisartan',
      dosageLabel: '40 mg',
      scheduledTimeLabel: 'Morning after breakfast',
      status: MedicationIntakeStatus.TAKEN,
      documentationNote: 'Morning dose verified in weekly organizer.',
      recordedAt: new Date('2026-12-01T08:45:00+05:30'),
    },
  });

  await prisma.medicationRecord.upsert({
    where: { id: '64000000-0000-4000-8000-000000000002' },
    update: {},
    create: {
      id: '64000000-0000-4000-8000-000000000002',
      visitId: pastVisit.id,
      familyMemberId: madhukarMember.id,
      recordedById: priyaUser.id,
      medicationName: 'Metformin SR',
      dosageLabel: '500 mg',
      scheduledTimeLabel: 'Morning & Night',
      status: MedicationIntakeStatus.REFILL_NEEDED,
      documentationNote: 'Dose taken today; 10 tablets left in blister pack.',
      recordedAt: new Date('2026-12-01T08:47:00+05:30'),
    },
  });

  await prisma.visitNote.upsert({
    where: { id: '65000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '65000000-0000-4000-8000-000000000001',
      visitId: pastVisit.id,
      authorUserId: priyaUser.id,
      category: 'OBSERVATION',
      content: 'Neighbor Mr. Suresh Joshi dropped by briefly; confirmed spare apartment key is intact.',
    },
  });

  // 7. Payment & GST Invoice for the Monthly 3-Visit Pack
  const payment = await prisma.payment.upsert({
    where: { idempotencyKey: 'seed-pack-dec-2026-rohan' },
    update: {},
    create: {
      id: IDS.billing.paymentDec,
      customerId: rohanCustomer.id,
      bookingId: pastBooking.id,
      recurrenceGroupId: IDS.bookings.recurrenceGroupDec,
      idempotencyKey: 'seed-pack-dec-2026-rohan',
      gatewayProvider: 'RAZORPAY',
      gatewayOrderId: 'order_seed_CB202612',
      gatewayPaymentId: 'pay_seed_CB202612',
      amount: new Prisma.Decimal('3184.82'),
      currency: 'INR',
      status: PaymentStatus.CAPTURED,
      paidAt: new Date('2026-11-29T14:20:00+05:30'),
    },
  });

  await prisma.invoice.upsert({
    where: { invoiceNumber: 'INV-CB-2026-0001' },
    update: {},
    create: {
      id: IDS.billing.invoiceDec,
      invoiceNumber: 'INV-CB-2026-0001',
      paymentId: payment.id,
      customerId: rohanCustomer.id,
      subtotalAmount: new Prisma.Decimal('2699.00'),
      cgstAmount: new Prisma.Decimal('242.91'),
      sgstAmount: new Prisma.Decimal('242.91'),
      taxAmount: new Prisma.Decimal('485.82'),
      totalAmount: new Prisma.Decimal('3184.82'),
      sacCode: '999319',
      carebridgeGstin: '27AABCC0000A1Z5',
      issuedAt: new Date('2026-11-29T14:21:00+05:30'),
    },
  });

  // 8. AI Governance record for past visit
  const aiReq = await prisma.aiRequest.upsert({
    where: { id: IDS.ai.requestPast },
    update: {},
    create: {
      id: IDS.ai.requestPast,
      visitId: pastVisit.id,
      requestedById: priyaUser.id,
      modelName: 'gemini-4-hydrogen',
      promptTemplateVersion: 'v1.0',
      piiSanitized: true,
      status: AiRequestStatus.SUCCEEDED,
      latencyMs: 640,
      tokenUsageJson: { inputTokens: 310, outputTokens: 145 },
    },
  });

  const aiSummary = await prisma.aiSummary.upsert({
    where: { visitId: pastVisit.id },
    update: {},
    create: {
      id: IDS.ai.summaryPast,
      visitId: pastVisit.id,
      aiRequestId: aiReq.id,
      summaryText:
        'Routine wellness check-in completed smoothly. Resting vitals were stable (BP 128/80 mmHg, SpO2 98%, pulse 74 bpm). Scheduled morning medications were documented as taken, with a refill reminder noted for Metformin SR 500mg.',
      highlightsJson: [
        'Vitals stable: BP 128/80 mmHg, SpO2 98%, random glucose 134 mg/dL',
        'Completed 15-minute assisted corridor walk comfortably',
      ],
      followUpObservationsJson: ['Refill Metformin SR 500mg before the Dec 12 visit'],
      requiresHumanReview: false,
      isPublishedToFamily: true,
      publishedAt: new Date('2026-12-01T11:30:00+05:30'),
    },
  });

  await prisma.aiReviewRecord.upsert({
    where: { id: IDS.ai.reviewPast },
    update: {},
    create: {
      id: IDS.ai.reviewPast,
      aiSummaryId: aiSummary.id,
      reviewerId: adminUser.id,
      reviewerRole: UserRole.ADMIN,
      decision: AiReviewDecision.APPROVED,
      originalText: aiSummary.summaryText,
      reviewNotes: 'Reviewed against vital records and associate handover note.',
    },
  });

  // 9. Sample notification & audit entry
  await prisma.notification.upsert({
    where: { id: '90000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '90000000-0000-4000-8000-000000000001',
      userId: rohanUser.id,
      title: 'Care Summary Published — Dec 1 Visit',
      body: 'Priya Nair completed the wellness visit for Madhukar Sharma. Review vitals and refill note.',
      type: 'VISIT_SUMMARY_PUBLISHED',
      channel: NotificationChannel.PUSH,
      dataJson: { visitId: pastVisit.id, familyMemberId: madhukarMember.id },
    },
  });

  console.log('CareBridge seed completed successfully:');
  console.log('  Admin:     admin@carebridge.in / Admin@12345');
  console.log('  Customer:  rohan.sharma@example.com / Customer@12345');
  console.log('  Associate: priya.nair@carebridge.in / Associate@12345 (APPROVED, Preferred)');
  console.log('  Associate: amit.kulkarni@carebridge.in / Associate@12345 (DOCUMENTS_SUBMITTED)');
}

seedDatabase()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
