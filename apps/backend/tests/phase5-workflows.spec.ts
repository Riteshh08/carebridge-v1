import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import {
  AccountStatus,
  AiReviewDecision,
  AssociateVerificationStatus,
  BookingStatus,
  CarePackType,
  DeliveryStatus,
  Prisma,
  type PrismaClient,
  SosSeverity,
  SosStatus,
  UserRole,
  VisitSlotWindow,
  VisitStatus,
} from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AI_DISCLAIMER_LABEL, type AiModelClient, sanitizeForAi } from '../src/services/ai.service.js';
import type { ExternalAlertAdapters } from '../src/services/notifications.service.js';
import { hashPassword } from '../src/utils/crypto.js';

interface Phase5TestDb {
  users: Map<string, any>;
  customerProfiles: Map<string, any>;
  associateProfiles: Map<string, any>;
  userSessions: Map<string, any>;
  refreshTokens: Map<string, any>;
  auditLogs: Map<string, any>;
  familyMembers: Map<string, any>;
  customerAddresses: Map<string, any>;
  careServices: Map<string, any>;
  bookings: Map<string, any>;
  bookingStatusHistories: Map<string, any>;
  bookingAssignments: Map<string, any>;
  visits: Map<string, any>;
  visitLocations: Map<string, any>;
  vitalRecords: Map<string, any>;
  medicationRecords: Map<string, any>;
  visitNotes: Map<string, any>;
  sosEvents: Map<string, any>;
  sosNotifications: Map<string, any>;
  sosAcknowledgements: Map<string, any>;
  notifications: Map<string, any>;
  notificationPreferences: Map<string, any>;
  deviceTokens: Map<string, any>;
  aiRequests: Map<string, any>;
  aiSummaries: Map<string, any>;
  aiReviewRecords: Map<string, any>;
  payments: Map<string, any>;
  invoices: Map<string, any>;
  refunds: Map<string, any>;
}

function createPhase5Prisma(): { prisma: PrismaClient; db: Phase5TestDb } {
  const db: Phase5TestDb = {
    users: new Map(),
    customerProfiles: new Map(),
    associateProfiles: new Map(),
    userSessions: new Map(),
    refreshTokens: new Map(),
    auditLogs: new Map(),
    familyMembers: new Map(),
    customerAddresses: new Map(),
    careServices: new Map(),
    bookings: new Map(),
    bookingStatusHistories: new Map(),
    bookingAssignments: new Map(),
    visits: new Map(),
    visitLocations: new Map(),
    vitalRecords: new Map(),
    medicationRecords: new Map(),
    visitNotes: new Map(),
    sosEvents: new Map(),
    sosNotifications: new Map(),
    sosAcknowledgements: new Map(),
    notifications: new Map(),
    notificationPreferences: new Map(),
    deviceTokens: new Map(),
    aiRequests: new Map(),
    aiSummaries: new Map(),
    aiReviewRecords: new Map(),
    payments: new Map(),
    invoices: new Map(),
    refunds: new Map(),
  };

  const client: any = {
    $queryRaw: async () => [{ 1: 1 }],
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(client),
    user: {
      findUnique: async ({ where, select }: any) => {
        const found = where.id
          ? db.users.get(where.id)
          : [...db.users.values()].find((u) => u.email === where.email);
        if (!found) return null;
        const out = { ...found };
        if (select?.customerProfile) {
          out.customerProfile =
            [...db.customerProfiles.values()].find((c) => c.userId === found.id) ?? null;
        }
        if (select?.associateProfile) {
          out.associateProfile =
            [...db.associateProfiles.values()].find((a) => a.userId === found.id) ?? null;
        }
        return out;
      },
      findMany: async ({ where }: any) =>
        [...db.users.values()].filter(
          (u) =>
            (!where?.role || u.role === where.role) &&
            (!where?.status || u.status === where.status)
        ),
      update: async ({ where, data }: any) => {
        const u = db.users.get(where.id);
        Object.assign(u, data);
        return u;
      },
    },
    userSession: {
      create: async ({ data }: any) => {
        const s = { id: crypto.randomUUID(), isActive: true, revokedAt: null, ...data };
        db.userSessions.set(s.id, s);
        return s;
      },
      findUnique: async ({ where }: any) => db.userSessions.get(where.id) ?? null,
    },
    refreshToken: {
      create: async ({ data }: any) => {
        const r = { id: crypto.randomUUID(), revokedAt: null, ...data };
        db.refreshTokens.set(r.id, r);
        return r;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const a = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.auditLogs.set(a.id, a);
        return a;
      },
      findMany: async () => [...db.auditLogs.values()].reverse(),
      count: async () => db.auditLogs.size,
    },
    customerProfile: {
      findUnique: async ({ where, include }: any) => {
        const cp = [...db.customerProfiles.values()].find(
          (c) => c.id === where.id || c.userId === where.userId
        );
        if (!cp) return null;
        return include?.user ? { ...cp, user: db.users.get(cp.userId) } : cp;
      },
    },
    associateProfile: {
      count: async () => db.associateProfiles.size,
    },
    familyMember: {
      findUnique: async ({ where }: any) => {
        const fm = db.familyMembers.get(where.id);
        if (!fm) return null;
        return {
          ...fm,
          addresses: [...db.customerAddresses.values()].filter((a) => a.familyMemberId === fm.id),
        };
      },
      count: async () => db.familyMembers.size,
    },
    booking: {
      findMany: async ({ where }: any) =>
        [...db.bookings.values()].filter((b) => {
          if (where.recurrenceGroupId && b.recurrenceGroupId !== where.recurrenceGroupId) return false;
          if (where.id && b.id !== where.id) return false;
          if (where.customerId && b.customerId !== where.customerId) return false;
          if (where.status && b.status !== where.status) return false;
          return true;
        }),
      count: async () => 0,
      update: async ({ where, data }: any) => {
        const b = db.bookings.get(where.id);
        Object.assign(b, data, {
          version: data.version?.increment ? b.version + data.version.increment : b.version,
        });
        return b;
      },
    },
    bookingStatusHistory: {
      create: async ({ data }: any) => {
        const h = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.bookingStatusHistories.set(h.id, h);
        return h;
      },
    },
    bookingAssignment: {
      findFirst: async ({ where }: any) =>
        [...db.bookingAssignments.values()].find((a) => a.associateId === where.associateId) ?? null,
    },
    visit: {
      findUnique: async ({ where, include }: any) => {
        const v = db.visits.get(where.id);
        if (!v) return null;
        const b = db.bookings.get(v.bookingId);
        const fm = db.familyMembers.get(v.familyMemberId);
        const ap = v.associateId ? db.associateProfiles.get(v.associateId) : null;
        return {
          ...v,
          booking: {
            ...b,
            address: db.customerAddresses.get(b.addressId),
            careService: db.careServices.get(b.careServiceId),
            customer: db.customerProfiles.get(b.customerId),
          },
          familyMember: fm,
          associate: ap ? { ...ap, user: db.users.get(ap.userId) } : null,
          tasks: [],
          locations: [...db.visitLocations.values()].filter((l) => l.visitId === v.id),
          vitalRecords: [...db.vitalRecords.values()].filter((vr) => vr.visitId === v.id),
          medicationRecords: [...db.medicationRecords.values()].filter((mr) => mr.visitId === v.id),
          notes: [...db.visitNotes.values()].filter((n) => n.visitId === v.id),
          photos: [],
          aiSummary: [...db.aiSummaries.values()].find((s) => s.visitId === v.id) ?? null,
        };
      },
      findMany: async () => [],
      count: async () => db.visits.size,
      update: async ({ where, data }: any) => {
        const v = db.visits.get(where.id);
        Object.assign(v, data, {
          version: data.version?.increment ? v.version + data.version.increment : v.version,
        });
        return v;
      },
    },
    visitLocation: {
      create: async ({ data }: any) => {
        const vl = { id: crypto.randomUUID(), recordedAt: new Date(), ...data };
        db.visitLocations.set(vl.id, vl);
        return vl;
      },
    },
    sosEvent: {
      create: async ({ data }: any) => {
        const e = { id: crypto.randomUUID(), triggeredAt: new Date(), ...data };
        db.sosEvents.set(e.id, e);
        return e;
      },
      update: async ({ where, data }: any) => {
        const e = db.sosEvents.get(where.id);
        Object.assign(e, data);
        return {
          ...e,
          notifications: [...db.sosNotifications.values()].filter((n) => n.sosEventId === e.id),
          acknowledgements: [...db.sosAcknowledgements.values()].filter((a) => a.sosEventId === e.id),
        };
      },
      findUnique: async ({ where }: any) => {
        const e = db.sosEvents.get(where.id);
        if (!e) return null;
        return {
          ...e,
          familyMember: db.familyMembers.get(e.familyMemberId),
          notifications: [...db.sosNotifications.values()].filter((n) => n.sosEventId === e.id),
          acknowledgements: [...db.sosAcknowledgements.values()].filter((a) => a.sosEventId === e.id),
        };
      },
      findMany: async () => [...db.sosEvents.values()],
      count: async () => db.sosEvents.size,
    },
    sosNotification: {
      createMany: async ({ data }: any) => {
        for (const row of data) {
          const id = crypto.randomUUID();
          db.sosNotifications.set(id, { id, sentAt: new Date(), ...row });
        }
        return { count: data.length };
      },
    },
    sosAcknowledgement: {
      create: async ({ data }: any) => {
        const a = { id: crypto.randomUUID(), acknowledgedAt: new Date(), ...data };
        db.sosAcknowledgements.set(a.id, a);
        return a;
      },
    },
    notification: {
      create: async ({ data }: any) => {
        const n = { id: crypto.randomUUID(), isRead: false, createdAt: new Date(), ...data };
        db.notifications.set(n.id, n);
        return n;
      },
      findMany: async ({ where }: any) =>
        [...db.notifications.values()].filter((n) => n.userId === where.userId),
      findUnique: async ({ where }: any) => db.notifications.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const n = db.notifications.get(where.id);
        Object.assign(n, data);
        return n;
      },
      updateMany: async () => ({ count: 0 }),
      count: async ({ where }: any) =>
        [...db.notifications.values()].filter((n) => n.userId === where.userId).length,
    },
    notificationPreference: {
      findUnique: async ({ where }: any) => db.notificationPreferences.get(where.userId) ?? null,
      create: async ({ data }: any) => {
        db.notificationPreferences.set(data.userId, data);
        return data;
      },
      upsert: async ({ where, update, create }: any) => {
        const existing = db.notificationPreferences.get(where.userId);
        const val = existing ? { ...existing, ...update } : create;
        db.notificationPreferences.set(where.userId, val);
        return val;
      },
    },
    deviceToken: {
      findMany: async ({ where }: any) =>
        [...db.deviceTokens.values()].filter((t) => t.userId === where.userId && t.isActive),
      upsert: async ({ where, update, create }: any) => {
        const existing = [...db.deviceTokens.values()].find((t) => t.token === where.token);
        const rec = existing ? { ...existing, ...update } : { id: crypto.randomUUID(), ...create };
        db.deviceTokens.set(rec.id, rec);
        return rec;
      },
    },
    aiRequest: {
      create: async ({ data }: any) => {
        const r = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.aiRequests.set(r.id, r);
        return r;
      },
    },
    aiSummary: {
      upsert: async ({ where, update, create }: any) => {
        const existing = [...db.aiSummaries.values()].find((s) => s.visitId === where.visitId);
        const rec = existing
          ? { ...existing, ...update, updatedAt: new Date() }
          : { id: crypto.randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...create };
        db.aiSummaries.set(rec.id, rec);
        return rec;
      },
      findUnique: async ({ where }: any) => {
        const s = [...db.aiSummaries.values()].find((x) => x.visitId === where.visitId);
        if (!s) return null;
        const v = db.visits.get(s.visitId);
        const b = db.bookings.get(v.bookingId);
        return {
          ...s,
          visit: {
            ...v,
            familyMember: db.familyMembers.get(v.familyMemberId),
            booking: { ...b, customer: db.customerProfiles.get(b.customerId) },
          },
        };
      },
      findMany: async ({ where }: any) =>
        [...db.aiSummaries.values()].filter(
          (s) => s.isPublishedToFamily === where.isPublishedToFamily
        ),
      count: async () => 0,
      update: async ({ where, data }: any) => {
        const s = db.aiSummaries.get(where.id);
        Object.assign(s, data);
        return s;
      },
    },
    aiReviewRecord: {
      create: async ({ data }: any) => {
        const r = { id: crypto.randomUUID(), reviewedAt: new Date(), ...data };
        db.aiReviewRecords.set(r.id, r);
        return r;
      },
    },
    payment: {
      findUnique: async ({ where }: any) => {
        const p =
          (where.id && db.payments.get(where.id)) ||
          [...db.payments.values()].find(
            (x) =>
              (where.idempotencyKey && x.idempotencyKey === where.idempotencyKey) ||
              (where.gatewayOrderId && x.gatewayOrderId === where.gatewayOrderId)
          );
        if (!p) return null;
        return {
          ...p,
          customer: db.customerProfiles.get(p.customerId),
          invoice: [...db.invoices.values()].find((i) => i.paymentId === p.id) ?? null,
        };
      },
      create: async ({ data }: any) => {
        const p = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.payments.set(p.id, p);
        return p;
      },
      update: async ({ where, data }: any) => {
        const p = db.payments.get(where.id);
        Object.assign(p, data);
        return p;
      },
      findMany: async ({ where }: any) =>
        [...db.payments.values()].filter((p) => !where.customerId || p.customerId === where.customerId),
      count: async () => db.payments.size,
    },
    invoice: {
      create: async ({ data }: any) => {
        const i = { id: crypto.randomUUID(), issuedAt: new Date(), ...data };
        db.invoices.set(i.id, i);
        return i;
      },
      findMany: async ({ where }: any) =>
        [...db.invoices.values()].filter((i) => !where.customerId || i.customerId === where.customerId),
      findUnique: async ({ where }: any) => db.invoices.get(where.id) ?? null,
      count: async () => db.invoices.size,
    },
  };

  return { prisma: client as PrismaClient, db };
}

describe('CareBridge Phase 5 — SOS, Notifications, Gemini AI Governance & Razorpay/GST', () => {
  let db: Phase5TestDb;
  let capturedAiPrompt = '';
  const smsSentTo: string[] = [];
  const voiceCalledTo: string[] = [];

  const ids = {
    adminUser: '10000000-0000-4000-8000-000000000001',
    custUser: '10000000-0000-4000-8000-000000000002',
    custProf: '20000000-0000-4000-8000-000000000002',
    otherCustUser: '10000000-0000-4000-8000-000000000099',
    otherCustProf: '20000000-0000-4000-8000-000000000099',
    priyaUser: '10000000-0000-4000-8000-000000000003',
    priyaProf: '20000000-0000-4000-8000-000000000003',
    fmId: '30000000-0000-4000-8000-000000000001',
    addrId: '40000000-0000-4000-8000-000000000001',
    svcId: '50000000-0000-4000-8000-000000000001',
    bookingId: '60000000-0000-4000-8000-000000000001',
    visitId: '70000000-0000-4000-8000-000000000001',
  };

  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    capturedAiPrompt = '';
    smsSentTo.length = 0;
    voiceCalledTo.length = 0;

    const setup = createPhase5Prisma();
    db = setup.db;

    const mockAlerts: ExternalAlertAdapters = {
      sendPush: async () => ({ deliveryStatus: DeliveryStatus.SENT, providerMessageId: 'push_1' }),
      sendSms: async ({ toPhone }) => {
        smsSentTo.push(toPhone);
        return { deliveryStatus: DeliveryStatus.SENT, providerMessageId: 'sms_1' };
      },
      sendVoiceCall: async ({ toPhone }) => {
        voiceCalledTo.push(toPhone);
        return { deliveryStatus: DeliveryStatus.SENT, providerMessageId: 'voice_1' };
      },
      sendEmail: async () => ({ deliveryStatus: DeliveryStatus.SENT, providerMessageId: 'mail_1' }),
    };

    const mockAiClient: AiModelClient = {
      generateSummaryDraft: async (sanitizedPrompt) => {
        capturedAiPrompt = sanitizedPrompt;
        return {
          modelUsed: 'gemini-4-hydrogen (mock)',
          summaryText: '[ELDER] completed the routine check-in comfortably with [ASSOCIATE].',
          highlights: ['Vitals stable'],
          followUpObservations: ['Confirm medication refill before next visit'],
        };
      },
    };

    app = createApp({
      prisma: setup.prisma,
      alertAdapters: mockAlerts,
      aiModelClient: mockAiClient,
    });

    const pwdHash = await hashPassword('Pass@12345');

    db.users.set(ids.adminUser, {
      id: ids.adminUser,
      email: 'admin@carebridge.in',
      phone: '+919820000001',
      passwordHash: pwdHash,
      fullName: 'Ops Admin',
      role: UserRole.ADMIN,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
      createdAt: new Date(),
    });
    db.users.set(ids.custUser, {
      id: ids.custUser,
      email: 'rohan@example.com',
      phone: '+919822011101',
      passwordHash: pwdHash,
      fullName: 'Rohan Sharma',
      role: UserRole.CUSTOMER,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
      createdAt: new Date(),
    });
    db.customerProfiles.set(ids.custProf, {
      id: ids.custProf,
      userId: ids.custUser,
      billingGstin: null,
      deletedAt: null,
    });
    db.users.set(ids.otherCustUser, {
      id: ids.otherCustUser,
      email: 'other@example.com',
      phone: '+919822099999',
      passwordHash: pwdHash,
      fullName: 'Other Customer',
      role: UserRole.CUSTOMER,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
      createdAt: new Date(),
    });
    db.customerProfiles.set(ids.otherCustProf, {
      id: ids.otherCustProf,
      userId: ids.otherCustUser,
      deletedAt: null,
    });
    db.users.set(ids.priyaUser, {
      id: ids.priyaUser,
      email: 'priya@carebridge.in',
      phone: '+919822022201',
      passwordHash: pwdHash,
      fullName: 'Priya Nair',
      role: UserRole.ASSOCIATE,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
      createdAt: new Date(),
    });
    db.associateProfiles.set(ids.priyaProf, {
      id: ids.priyaProf,
      userId: ids.priyaUser,
      verificationStatus: AssociateVerificationStatus.APPROVED,
      deletedAt: null,
    });

    db.familyMembers.set(ids.fmId, {
      id: ids.fmId,
      customerId: ids.custProf,
      fullName: 'Madhukar Sharma',
      localEmergencyContactName: 'Suresh Joshi',
      localEmergencyContactPhone: '+919822033301',
      deletedAt: null,
    });
    db.customerAddresses.set(ids.addrId, {
      id: ids.addrId,
      customerId: ids.custProf,
      familyMemberId: ids.fmId,
      addressLine1: 'Flat 402, Gulmohar Residency',
      addressLine2: 'Paud Road',
      locality: 'Kothrud',
      city: 'Pune',
      pincode: '411038',
      latitude: new Prisma.Decimal('18.5074000'),
      longitude: new Prisma.Decimal('73.8077000'),
      deletedAt: null,
    });
    db.careServices.set(ids.svcId, {
      id: ids.svcId,
      name: 'Essential Wellness Check-in',
      carePackType: CarePackType.SINGLE_VISIT,
    });
    db.bookings.set(ids.bookingId, {
      id: ids.bookingId,
      bookingNumber: 'CB-202612-1001',
      customerId: ids.custProf,
      familyMemberId: ids.fmId,
      addressId: ids.addrId,
      careServiceId: ids.svcId,
      status: BookingStatus.PENDING_PAYMENT,
      scheduledDate: new Date('2026-12-05'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
      subtotalAmount: new Prisma.Decimal('999.00'),
      taxAmount: new Prisma.Decimal('179.82'),
      totalAmount: new Prisma.Decimal('1178.82'),
      version: 1,
    });
    db.bookingAssignments.set('assign_1', {
      id: 'assign_1',
      bookingId: ids.bookingId,
      associateId: ids.priyaProf,
      isActive: true,
    });
    db.visits.set(ids.visitId, {
      id: ids.visitId,
      bookingId: ids.bookingId,
      familyMemberId: ids.fmId,
      associateId: ids.priyaProf,
      status: VisitStatus.COMPLETED,
      handoverNoteForNext:
        'Madhukar Sharma spoke with neighbor at +919822033301 (rohan@example.com) near Flat 402, Gulmohar Residency, 411038. DOB: 12/05/1950.',
      isReportPublished: false,
      summaryReportText: null,
      version: 1,
    });
    db.vitalRecords.set('vital_1', {
      id: 'vital_1',
      visitId: ids.visitId,
      familyMemberId: ids.fmId,
      systolicBp: 128,
      diastolicBp: 80,
      heartRateBpm: 72,
      spo2Percent: 98,
    });
  });

  it('strips all PII in sanitizeForAi() and enforces human review before family visibility', async () => {
    const scrubbed = sanitizeForAi({
      elderName: 'Madhukar Sharma',
      associateName: 'Priya Nair',
      handoverNote:
        'Madhukar Sharma felt fine. Call +919822033301 or rohan@example.com. Flat 402, Kothrud 411038. DOB: 12/05/1950.',
      vitalsSummary: 'BP 128/80',
      tasksCompleted: ['Vitals check by Priya Nair'],
      medicationObservations: ['Telmisartan taken'],
      addressStringsToStrip: ['Flat 402, Gulmohar Residency', 'Kothrud', '411038'],
    });

    assert.equal(scrubbed.sanitizedPromptText.includes('Madhukar'), false);
    assert.equal(scrubbed.sanitizedPromptText.includes('Priya'), false);
    assert.equal(scrubbed.sanitizedPromptText.includes('9822033301'), false);
    assert.equal(scrubbed.sanitizedPromptText.includes('rohan@example.com'), false);
    assert.equal(scrubbed.sanitizedPromptText.includes('411038'), false);
    assert.equal(scrubbed.sanitizedPromptText.includes('12/05/1950'), false);
    assert.ok(scrubbed.redactionCount >= 6);

    const priyaLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@carebridge.in', password: 'Pass@12345' });
    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rohan@example.com', password: 'Pass@12345' });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@carebridge.in', password: 'Pass@12345' });

    const priyaTok = priyaLogin.body.data.tokens.accessToken;
    const custTok = custLogin.body.data.tokens.accessToken;
    const adminTok = adminLogin.body.data.tokens.accessToken;

    // Generate AI summary draft
    const genRes = await request(app)
      .post(`/api/v1/visits/${ids.visitId}/ai-summary/generate`)
      .set('Authorization', `Bearer ${priyaTok}`);
    assert.equal(genRes.status, 201);
    assert.equal(genRes.body.data.aiSummary.disclaimerLabel, AI_DISCLAIMER_LABEL);
    assert.equal(genRes.body.data.aiSummary.requiresHumanReview, true);
    assert.equal(genRes.body.data.aiSummary.isPublishedToFamily, false);
    assert.equal(capturedAiPrompt.includes('Madhukar'), false);
    assert.equal(capturedAiPrompt.includes('9822033301'), false);

    // Unpublished summary MUST NOT be visible to Customer
    const visitBeforePublish = await request(app)
      .get(`/api/v1/visits/${ids.visitId}`)
      .set('Authorization', `Bearer ${custTok}`);
    assert.equal(visitBeforePublish.status, 200);
    assert.equal(visitBeforePublish.body.data.aiSummary, null);
    assert.equal(visitBeforePublish.body.data.summaryReportText, null);

    // Admin sees it in pending queue, edits & approves for family
    const queueRes = await request(app)
      .get('/api/v1/admin/ai-summaries/pending')
      .set('Authorization', `Bearer ${adminTok}`);
    assert.equal(queueRes.status, 200);
    assert.equal(queueRes.body.data.length, 1);

    const reviewRes = await request(app)
      .post(`/api/v1/visits/${ids.visitId}/ai-summary/review`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({
        decision: AiReviewDecision.EDITED_AND_APPROVED,
        editedText: 'Routine check-in completed smoothly. Vitals were stable (BP 128/80 mmHg).',
        publishToFamily: true,
      });
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.body.data.isPublishedToFamily, true);
    assert.equal(reviewRes.body.data.requiresHumanReview, false);

    // Customer now sees published summary + disclaimer & received push notification
    const visitAfterPublish = await request(app)
      .get(`/api/v1/visits/${ids.visitId}`)
      .set('Authorization', `Bearer ${custTok}`);
    assert.equal(visitAfterPublish.status, 200);
    assert.ok(visitAfterPublish.body.data.aiSummary);
    assert.ok(visitAfterPublish.body.data.summaryReportText.includes(AI_DISCLAIMER_LABEL));
  });

  it('triggers multi-channel SOS escalation, tracks acknowledgements, and allows Admin resolution', async () => {
    const priyaLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@carebridge.in', password: 'Pass@12345' });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@carebridge.in', password: 'Pass@12345' });
    const priyaTok = priyaLogin.body.data.tokens.accessToken;
    const adminTok = adminLogin.body.data.tokens.accessToken;

    const sosRes = await request(app)
      .post('/api/v1/sos')
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({
        familyMemberId: ids.fmId,
        visitId: ids.visitId,
        severity: SosSeverity.CRITICAL,
        reason: 'Sudden dizziness during walk, BP elevated.',
        latitude: 18.5074,
        longitude: 73.8077,
      });

    assert.equal(sosRes.status, 201);
    assert.equal(sosRes.body.data.sosEvent.status, SosStatus.OPS_ESCALATED);
    assert.equal(sosRes.body.data.emergencyFallbackGuidance.dialNumber, '112');
    assert.ok(smsSentTo.includes('+919822033301')); // local emergency contact
    assert.ok(voiceCalledTo.includes('+919822033301'));
    assert.ok(smsSentTo.includes('+919822011101')); // customer

    const sosId = sosRes.body.data.sosEvent.id;

    // Admin acknowledges & resolves SOS
    const ackRes = await request(app)
      .post(`/api/v1/sos/${sosId}/acknowledge`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ note: 'Called neighbor Suresh; ambulance dispatched' });
    assert.equal(ackRes.status, 201);

    const resolveRes = await request(app)
      .post(`/api/v1/sos/${sosId}/resolve`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({
        status: SosStatus.RESOLVED,
        resolutionNotes: 'Evaluated at Sahyadri Hospital; stable and resting.',
      });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.body.data.status, SosStatus.RESOLVED);
  });

  it('creates idempotent Razorpay orders, verifies HMAC webhooks, transitions booking, and issues GST invoice', async () => {
    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rohan@example.com', password: 'Pass@12345' });
    const otherLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'other@example.com', password: 'Pass@12345' });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@carebridge.in', password: 'Pass@12345' });

    const custTok = custLogin.body.data.tokens.accessToken;
    const otherTok = otherLogin.body.data.tokens.accessToken;
    const adminTok = adminLogin.body.data.tokens.accessToken;

    // Create order twice with same idempotencyKey -> returns identical order
    const order1 = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${custTok}`)
      .send({ bookingId: ids.bookingId, idempotencyKey: 'idem_rohan_booking_1' });
    assert.equal(order1.status, 201);

    const order2 = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${custTok}`)
      .send({ bookingId: ids.bookingId, idempotencyKey: 'idem_rohan_booking_1' });
    assert.equal(order2.status, 201);
    assert.equal(order2.body.data.payment.id, order1.body.data.payment.id);

    const gatewayOrderId = order1.body.data.payment.gatewayOrderId;
    const webhookPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_live_98765',
            order_id: gatewayOrderId,
            status: 'captured',
          },
        },
      },
    };
    const rawBody = JSON.stringify(webhookPayload);
    const validSignature = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    // Invalid webhook signature -> 401
    const badWebhook = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'invalid_hmac_signature')
      .send(rawBody);
    assert.equal(badWebhook.status, 401);

    // Valid webhook -> captures payment, moves booking to PENDING_REVIEW, creates GST invoice
    const okWebhook = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSignature)
      .send(rawBody);
    assert.equal(okWebhook.status, 200);
    assert.equal(okWebhook.body.data.alreadyProcessed, false);
    assert.equal(okWebhook.body.data.invoice.sacCode, '999319');
    assert.equal(Number(okWebhook.body.data.invoice.totalAmount), 1178.82);
    assert.equal(db.bookings.get(ids.bookingId).status, BookingStatus.PENDING_REVIEW);

    // Duplicate webhook replay -> idempotent
    const replayWebhook = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSignature)
      .send(rawBody);
    assert.equal(replayWebhook.status, 200);
    assert.equal(replayWebhook.body.data.alreadyProcessed, true);

    const invoiceId = okWebhook.body.data.invoice.id;

    // IDOR check: other customer cannot read Rohan's invoice
    const idorInv = await request(app)
      .get(`/api/v1/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${otherTok}`);
    assert.equal(idorInv.status, 403);

    // Admin overview KPIs endpoint returns live counts
    const overviewRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminTok}`);
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.body.data.kpis.activeFamilies, 1);
    assert.equal(overviewRes.body.data.kpis.verifiedAssociates, 1);
  });
});
