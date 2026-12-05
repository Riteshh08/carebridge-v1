import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import {
  AccountStatus,
  AssociateVerificationStatus,
  CarePackType,
  CarePlanStatus,
  Prisma,
  type PrismaClient,
  UserRole,
  VisitStatus,
} from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import type { StorageSigner } from '../src/services/storage.service.js';
import { hashPassword } from '../src/utils/crypto.js';

interface DomainTestDb {
  users: Map<string, any>;
  customerProfiles: Map<string, any>;
  associateProfiles: Map<string, any>;
  associateDocuments: Map<string, any>;
  associateVerifications: Map<string, any>;
  associateAvailabilities: Map<string, any>;
  userSessions: Map<string, any>;
  refreshTokens: Map<string, any>;
  consentRecords: Map<string, any>;
  notificationPreferences: Map<string, any>;
  auditLogs: Map<string, any>;
  familyMembers: Map<string, any>;
  customerAddresses: Map<string, any>;
  careServices: Map<string, any>;
  carePlans: Map<string, any>;
  carePlanTasks: Map<string, any>;
  bookings: Map<string, any>;
  bookingStatusHistories: Map<string, any>;
  bookingAssignments: Map<string, any>;
  visits: Map<string, any>;
  visitTasks: Map<string, any>;
  visitLocations: Map<string, any>;
  vitalRecords: Map<string, any>;
  medicationRecords: Map<string, any>;
  visitNotes: Map<string, any>;
  visitPhotos: Map<string, any>;
}

function createDomainTestPrisma(): { prisma: PrismaClient; db: DomainTestDb } {
  const db: DomainTestDb = {
    users: new Map(),
    customerProfiles: new Map(),
    associateProfiles: new Map(),
    associateDocuments: new Map(),
    associateVerifications: new Map(),
    associateAvailabilities: new Map(),
    userSessions: new Map(),
    refreshTokens: new Map(),
    consentRecords: new Map(),
    notificationPreferences: new Map(),
    auditLogs: new Map(),
    familyMembers: new Map(),
    customerAddresses: new Map(),
    careServices: new Map(),
    carePlans: new Map(),
    carePlanTasks: new Map(),
    bookings: new Map(),
    bookingStatusHistories: new Map(),
    bookingAssignments: new Map(),
    visits: new Map(),
    visitTasks: new Map(),
    visitLocations: new Map(),
    vitalRecords: new Map(),
    medicationRecords: new Map(),
    visitNotes: new Map(),
    visitPhotos: new Map(),
  };

  const attachBookingRelations = (b: any) => ({
    ...b,
    familyMember: db.familyMembers.get(b.familyMemberId) ?? null,
    address: db.customerAddresses.get(b.addressId) ?? null,
    careService: db.careServices.get(b.careServiceId) ?? null,
    assignments: [...db.bookingAssignments.values()]
      .filter((a) => a.bookingId === b.id && a.isActive)
      .map((a) => ({
        ...a,
        associate: (() => {
          const ap = db.associateProfiles.get(a.associateId);
          return ap ? { ...ap, user: db.users.get(ap.userId) } : null;
        })(),
      })),
    statusHistory: [...db.bookingStatusHistories.values()].filter((h) => h.bookingId === b.id),
    visit: [...db.visits.values()].find((v) => v.bookingId === b.id) ?? null,
  });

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
    },
    customerProfile: {
      findUnique: async ({ where }: any) =>
        [...db.customerProfiles.values()].find((c) => c.userId === where.userId || c.id === where.id) ?? null,
    },
    associateProfile: {
      findUnique: async ({ where }: any) => {
        const found =
          (where.id && db.associateProfiles.get(where.id)) ||
          [...db.associateProfiles.values()].find((a) => a.userId === where.userId);
        if (!found) return null;
        return {
          ...found,
          user: db.users.get(found.userId),
          documents: [...db.associateDocuments.values()].filter((d) => d.associateId === found.id),
          availabilities: [],
          verifications: [],
        };
      },
      findMany: async ({ where }: any) => {
        return [...db.associateProfiles.values()]
          .filter((a) => {
            if (a.deletedAt !== null) return false;
            if (where?.verificationStatus && a.verificationStatus !== where.verificationStatus) return false;
            return true;
          })
          .map((a) => ({ ...a, user: db.users.get(a.userId) }));
      },
      count: async () => db.associateProfiles.size,
      update: async ({ where, data }: any) => {
        const a = db.associateProfiles.get(where.id);
        if (data.completedVisitsCount?.increment) {
          a.completedVisitsCount = (a.completedVisitsCount ?? 0) + data.completedVisitsCount.increment;
        } else {
          Object.assign(a, data);
        }
        return a;
      },
    },
    associateVerification: {
      create: async ({ data }: any) => {
        const v = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.associateVerifications.set(v.id, v);
        return v;
      },
    },
    familyMember: {
      findUnique: async ({ where }: any) => {
        const fm = db.familyMembers.get(where.id);
        if (!fm) return null;
        return {
          ...fm,
          addresses: [...db.customerAddresses.values()].filter(
            (addr) => addr.familyMemberId === fm.id && addr.deletedAt === null
          ),
        };
      },
      create: async ({ data }: any) => {
        const fm = {
          id: data.id ?? crypto.randomUUID(),
          ...data,
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.familyMembers.set(fm.id, fm);
        return fm;
      },
      update: async ({ where, data }: any) => {
        const fm = db.familyMembers.get(where.id);
        Object.assign(fm, data, { updatedAt: new Date() });
        return fm;
      },
    },
    customerAddress: {
      findUnique: async ({ where }: any) => db.customerAddresses.get(where.id) ?? null,
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const addr of db.customerAddresses.values()) {
          if (addr.customerId === where.customerId && addr.isPrimary === where.isPrimary) {
            Object.assign(addr, data);
            count += 1;
          }
        }
        return { count };
      },
      create: async ({ data }: any) => {
        const addr = {
          id: data.id ?? crypto.randomUUID(),
          ...data,
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.customerAddresses.set(addr.id, addr);
        return addr;
      },
    },
    careService: {
      findMany: async ({ where }: any) =>
        [...db.careServices.values()].filter((s) => (where?.isActive ? s.isActive : true)),
      findUnique: async ({ where }: any) =>
        (where.id && db.careServices.get(where.id)) ||
        [...db.careServices.values()].find((s) => s.code === where.code) ||
        null,
      create: async ({ data }: any) => {
        const s = { id: crypto.randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
        db.careServices.set(s.id, s);
        return s;
      },
    },
    carePlan: {
      findFirst: async ({ where }: any) =>
        [...db.carePlans.values()]
          .filter((cp) => cp.familyMemberId === where.familyMemberId && cp.status === where.status)
          .map((cp) => ({
            ...cp,
            tasks: [...db.carePlanTasks.values()].filter((t) => t.carePlanId === cp.id),
          }))[0] ?? null,
      findMany: async ({ where }: any) =>
        [...db.carePlans.values()]
          .filter((cp) => !where.familyMemberId || cp.familyMemberId === where.familyMemberId)
          .map((cp) => ({
            ...cp,
            tasks: [...db.carePlanTasks.values()].filter((t) => t.carePlanId === cp.id),
          })),
      create: async ({ data }: any) => {
        const { tasks, ...rest } = data;
        const cp = {
          id: crypto.randomUUID(),
          ...rest,
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.carePlans.set(cp.id, cp);
        const createdTasks: any[] = [];
        for (const t of tasks?.create ?? []) {
          const task = { id: crypto.randomUUID(), carePlanId: cp.id, ...t, isActive: true };
          db.carePlanTasks.set(task.id, task);
          createdTasks.push(task);
        }
        return { ...cp, tasks: createdTasks };
      },
    },
    booking: {
      create: async ({ data }: any) => {
        const b = {
          id: data.id ?? crypto.randomUUID(),
          version: 1,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.bookings.set(b.id, b);
        return b;
      },
      findUnique: async ({ where }: any) => {
        const b = db.bookings.get(where.id);
        return b ? attachBookingRelations(b) : null;
      },
      findMany: async ({ where }: any) =>
        [...db.bookings.values()]
          .filter((b) => (!where.customerId || b.customerId === where.customerId))
          .map(attachBookingRelations),
      count: async () => db.bookings.size,
      updateMany: async ({ where, data }: any) => {
        const b = db.bookings.get(where.id);
        if (!b || b.version !== where.version) return { count: 0 };
        Object.assign(b, data, { version: b.version + (data.version?.increment ?? 0), updatedAt: new Date() });
        return { count: 1 };
      },
      update: async ({ where, data }: any) => {
        const b = db.bookings.get(where.id);
        Object.assign(b, data, {
          version: data.version?.increment ? b.version + data.version.increment : b.version,
          updatedAt: new Date(),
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
      findFirst: async ({ where }: any) => {
        for (const a of db.bookingAssignments.values()) {
          if (a.associateId !== where.associateId || a.isActive !== where.isActive) continue;
          if (where.bookingId?.not && a.bookingId === where.bookingId.not) continue;
          const b = db.bookings.get(a.bookingId);
          if (!b) continue;
          if (where.booking?.familyMemberId && b.familyMemberId !== where.booking.familyMemberId) continue;
          if (where.booking?.scheduledDate && b.scheduledDate.getTime() !== where.booking.scheduledDate.getTime()) continue;
          if (where.booking?.slotWindow && b.slotWindow !== where.booking.slotWindow) continue;
          if (where.booking?.status?.in && !where.booking.status.in.includes(b.status)) continue;
          return a;
        }
        return null;
      },
      findMany: async ({ where }: any) => {
        return [...db.bookingAssignments.values()].filter((a) => {
          if (a.isActive !== where.isActive) return false;
          if (where.bookingId?.not && a.bookingId === where.bookingId.not) return false;
          const b = db.bookings.get(a.bookingId);
          if (!b) return false;
          return (
            b.scheduledDate.getTime() === where.booking.scheduledDate.getTime() &&
            b.slotWindow === where.booking.slotWindow &&
            where.booking.status.in.includes(b.status)
          );
        });
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const a of db.bookingAssignments.values()) {
          if (a.bookingId === where.bookingId && a.isActive === where.isActive) {
            Object.assign(a, data);
            count += 1;
          }
        }
        return { count };
      },
      create: async ({ data }: any) => {
        const a = { id: crypto.randomUUID(), assignedAt: new Date(), ...data };
        db.bookingAssignments.set(a.id, a);
        return a;
      },
    },
    visit: {
      create: async ({ data }: any) => {
        const { tasks, ...rest } = data;
        const v = {
          id: data.id ?? crypto.randomUUID(),
          version: 1,
          isReportPublished: false,
          ...rest,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.visits.set(v.id, v);
        for (const t of tasks?.create ?? []) {
          const vt = { id: crypto.randomUUID(), visitId: v.id, isCompleted: false, ...t };
          db.visitTasks.set(vt.id, vt);
        }
        return v;
      },
      findUnique: async ({ where }: any) => {
        const v = db.visits.get(where.id);
        if (!v) return null;
        const b = db.bookings.get(v.bookingId);
        return {
          ...v,
          booking: b ? attachBookingRelations(b) : null,
          familyMember: db.familyMembers.get(v.familyMemberId) ?? null,
          associate: v.associateId
            ? { ...db.associateProfiles.get(v.associateId), user: db.users.get(db.associateProfiles.get(v.associateId).userId) }
            : null,
          tasks: [...db.visitTasks.values()].filter((t) => t.visitId === v.id),
          locations: [...db.visitLocations.values()].filter((l) => l.visitId === v.id),
          vitalRecords: [...db.vitalRecords.values()].filter((vr) => vr.visitId === v.id),
          medicationRecords: [...db.medicationRecords.values()].filter((mr) => mr.visitId === v.id),
          notes: [...db.visitNotes.values()].filter((n) => n.visitId === v.id),
          photos: [...db.visitPhotos.values()].filter((p) => p.visitId === v.id),
          aiSummary: null,
        };
      },
      findFirst: async ({ where }: any) => {
        const matches = [...db.visits.values()].filter(
          (v) => v.familyMemberId === where.familyMemberId && v.status === where.status
        );
        const found = matches.sort(
          (a, b) => (b.checkedOutAt?.getTime() ?? 0) - (a.checkedOutAt?.getTime() ?? 0)
        )[0];
        if (!found) return null;
        return {
          ...found,
          associate: found.associateId
            ? { ...db.associateProfiles.get(found.associateId), user: db.users.get(db.associateProfiles.get(found.associateId).userId) }
            : null,
        };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const v of db.visits.values()) {
          if (where.bookingId && v.bookingId !== where.bookingId) continue;
          if (where.id && v.id !== where.id) continue;
          if (where.version !== undefined && v.version !== where.version) continue;
          Object.assign(v, data, {
            version: data.version?.increment ? v.version + data.version.increment : v.version,
            updatedAt: new Date(),
          });
          count += 1;
        }
        return { count };
      },
    },
    visitTask: {
      findUnique: async ({ where }: any) => db.visitTasks.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const vt = db.visitTasks.get(where.id);
        Object.assign(vt, data);
        return vt;
      },
    },
    visitLocation: {
      create: async ({ data }: any) => {
        const vl = { id: crypto.randomUUID(), recordedAt: new Date(), ...data };
        db.visitLocations.set(vl.id, vl);
        return vl;
      },
    },
    vitalRecord: {
      create: async ({ data }: any) => {
        const vr = { id: crypto.randomUUID(), recordedAt: new Date(), ...data };
        db.vitalRecords.set(vr.id, vr);
        return vr;
      },
      findMany: async ({ where }: any) =>
        [...db.vitalRecords.values()].filter((vr) => vr.familyMemberId === where.familyMemberId),
    },
    medicationRecord: {
      create: async ({ data }: any) => {
        const mr = { id: crypto.randomUUID(), recordedAt: new Date(), ...data };
        db.medicationRecords.set(mr.id, mr);
        return mr;
      },
      findMany: async ({ where }: any) =>
        [...db.medicationRecords.values()].filter((mr) => mr.familyMemberId === where.familyMemberId),
    },
    visitNote: {
      create: async ({ data }: any) => {
        const vn = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.visitNotes.set(vn.id, vn);
        return vn;
      },
    },
    visitPhoto: {
      create: async ({ data }: any) => {
        const vp = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        db.visitPhotos.set(vp.id, vp);
        return vp;
      },
    },
  };

  return { prisma: client as PrismaClient, db };
}

const mockSigner: StorageSigner = {
  createPresignedPutUrl: async ({ bucket, key }) => `https://minio.local/${bucket}/${key}?put=1`,
  createPresignedGetUrl: async ({ bucket, key }) => `https://minio.local/${bucket}/${key}?get=1`,
};

describe('CareBridge Phase 4 — Domain APIs, State Machine, Matcher & Geofenced Visits', () => {
  let app: ReturnType<typeof createApp>;
  let db: DomainTestDb;

  const ids = {
    adminUser: '10000000-0000-4000-8000-000000000001',
    custUser: '10000000-0000-4000-8000-000000000002',
    custProf: '20000000-0000-4000-8000-000000000002',
    priyaUser: '10000000-0000-4000-8000-000000000003',
    priyaProf: '20000000-0000-4000-8000-000000000003',
    amitUser: '10000000-0000-4000-8000-000000000004',
    amitProf: '20000000-0000-4000-8000-000000000004',
    svcSingle: '30000000-0000-4000-8000-000000000001',
    svcMonthly3: '30000000-0000-4000-8000-000000000004',
  };

  beforeEach(async () => {
    const setup = createDomainTestPrisma();
    db = setup.db;
    app = createApp({ prisma: setup.prisma, storageSigner: mockSigner });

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
      isAvailableForWork: true,
      preferredAreas: ['Kothrud', 'Deccan'],
      languagesSpoken: ['Marathi', 'English'],
      ratingAverage: new Prisma.Decimal('4.90'),
      completedVisitsCount: 10,
      deletedAt: null,
    });
    db.users.set(ids.amitUser, {
      id: ids.amitUser,
      email: 'amit@carebridge.in',
      phone: '+919822022202',
      passwordHash: pwdHash,
      fullName: 'Amit Kulkarni',
      role: UserRole.ASSOCIATE,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
      createdAt: new Date(),
    });
    db.associateProfiles.set(ids.amitProf, {
      id: ids.amitProf,
      userId: ids.amitUser,
      verificationStatus: AssociateVerificationStatus.DOCUMENTS_SUBMITTED,
      isAvailableForWork: false,
      preferredAreas: ['Baner'],
      languagesSpoken: ['Marathi'],
      ratingAverage: new Prisma.Decimal('4.50'),
      completedVisitsCount: 0,
      deletedAt: null,
    });

    db.careServices.set(ids.svcSingle, {
      id: ids.svcSingle,
      code: 'ESSENTIAL_WELLNESS_2H',
      name: 'Essential Wellness Check-in',
      description: '2-hour check-in',
      carePackType: CarePackType.SINGLE_VISIT,
      visitsIncluded: 1,
      durationMinutes: 120,
      basePrice: new Prisma.Decimal('999.00'),
      taxRatePercent: new Prisma.Decimal('18.00'),
      sacCode: '999319',
      isActive: true,
    });

    db.careServices.set(ids.svcMonthly3, {
      id: ids.svcMonthly3,
      code: 'MONTHLY_3_VISIT_PACK',
      name: 'Monthly 3-Visit Wellness Pack',
      description: '3-visit monthly bundle',
      carePackType: CarePackType.MONTHLY_3_VISITS,
      visitsIncluded: 3,
      durationMinutes: 120,
      basePrice: new Prisma.Decimal('2699.00'),
      taxRatePercent: new Prisma.Decimal('18.00'),
      sacCode: '999319',
      isActive: true,
    });
  });

  it('executes full end-to-end CarePack booking, matcher, optimistic assignment, geofenced visit, and Gap Snapshot', async () => {
    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rohan@example.com', password: 'Pass@12345' });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@carebridge.in', password: 'Pass@12345' });
    const priyaLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@carebridge.in', password: 'Pass@12345' });

    const custTok = custLogin.body.data.tokens.accessToken;
    const adminTok = adminLogin.body.data.tokens.accessToken;
    const priyaTok = priyaLogin.body.data.tokens.accessToken;

    // 1. Create elderly FamilyMember + Pune address + CarePlan
    const fmRes = await request(app)
      .post('/api/v1/family-members')
      .set('Authorization', `Bearer ${custTok}`)
      .send({
        fullName: 'Madhukar Sharma',
        age: 76,
        gender: 'MALE',
        relationshipToCustomer: 'Father',
        mobilityLevel: 'ASSISTED',
        localEmergencyContactName: 'Suresh Joshi',
        localEmergencyContactPhone: '9822033301',
        preferredAssociateId: ids.priyaProf,
        allergies: ['Sulfa drugs'],
        primaryAddress: {
          label: 'Kothrud Home',
          addressLine1: 'Flat 402, Gulmohar Residency',
          locality: 'Kothrud',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411038',
          latitude: 18.5074,
          longitude: 73.8077,
          isPrimary: true,
        },
      });
    assert.equal(fmRes.status, 201);
    const fmId = fmRes.body.data.id;
    const addrId = fmRes.body.data.addresses[0].id;

    // CarePlan with mandatory task
    const planRes = await request(app)
      .post('/api/v1/care-plans')
      .set('Authorization', `Bearer ${custTok}`)
      .send({
        familyMemberId: fmId,
        careServiceId: ids.svcMonthly3,
        title: 'Monthly Vitals & Diabetes Plan',
        startDate: '2026-12-01',
        tasks: [
          {
            title: 'Measure resting BP and SpO2',
            category: 'VITALS',
            isMandatory: true,
            sortOrder: 1,
          },
        ],
      });
    assert.equal(planRes.status, 201);
    assert.equal(planRes.body.data.status, CarePlanStatus.ACTIVE);

    // 2. Book Monthly 3-Visit Care Pack
    const bookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${custTok}`)
      .send({
        familyMemberId: fmId,
        addressId: addrId,
        careServiceId: ids.svcMonthly3,
        packCycleMonth: '2026-12',
        visits: [
          { scheduledDate: '2026-12-05', slotWindow: 'MORNING_8_11' },
          { scheduledDate: '2026-12-15', slotWindow: 'MORNING_8_11' },
          { scheduledDate: '2026-12-26', slotWindow: 'MORNING_8_11' },
        ],
      });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.data.bookings.length, 3);
    assert.ok(bookRes.body.data.recurrenceGroupId);

    const booking1 = bookRes.body.data.bookings[0];
    const booking2 = bookRes.body.data.bookings[1];
    assert.equal(booking1.status, 'PENDING_PAYMENT');

    // Invalid transition PENDING_PAYMENT -> ASSIGNED before payment -> 409 Conflict
    const invalidAssign = await request(app)
      .post(`/api/v1/admin/bookings/${booking1.id}/assign`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ associateId: ids.priyaProf, expectedVersion: 1 });
    assert.equal(invalidAssign.status, 409);

    // Confirm payment -> PENDING_REVIEW (version increments to 2)
    const payRes = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/confirm-payment`)
      .set('Authorization', `Bearer ${custTok}`)
      .send({ expectedVersion: 1, paymentReference: 'rzp_test_123' });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.body.data.status, 'PENDING_REVIEW');
    assert.equal(payRes.body.data.version, 2);

    // Smart Associate Matcher ranks Priya Nair (Preferred + Kothrud) #1
    const matchRes = await request(app)
      .get(`/api/v1/admin/bookings/${booking1.id}/matching-associates`)
      .set('Authorization', `Bearer ${adminTok}`);
    assert.equal(matchRes.status, 200);
    assert.equal(matchRes.body.data[0].associateId, ids.priyaProf);
    assert.equal(matchRes.body.data[0].isPreferredAssociate, true);
    assert.equal(matchRes.body.data[0].areaMatch, true);

    // Stale optimistic lock version (1 instead of 2) -> 409 Conflict
    const staleAssign = await request(app)
      .post(`/api/v1/admin/bookings/${booking1.id}/assign`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ associateId: ids.priyaProf, expectedVersion: 1 });
    assert.equal(staleAssign.status, 409);

    // Valid optimistic assignment -> ASSIGNED (version 3)
    const assignRes = await request(app)
      .post(`/api/v1/admin/bookings/${booking1.id}/assign`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ associateId: ids.priyaProf, expectedVersion: 2 });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.data.status, 'ASSIGNED');
    assert.equal(assignRes.body.data.version, 3);
    const visit1Id = assignRes.body.data.visit.id;

    // Double-booking conflict test: create a single booking on same date & slot and try assigning Priya
    const conflictBook = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${custTok}`)
      .send({
        familyMemberId: fmId,
        addressId: addrId,
        careServiceId: ids.svcSingle,
        visits: [{ scheduledDate: '2026-12-05', slotWindow: 'MORNING_8_11' }],
      });
    const conflictBookingId = conflictBook.body.data.bookings[0].id;
    await request(app)
      .post(`/api/v1/bookings/${conflictBookingId}/confirm-payment`)
      .set('Authorization', `Bearer ${custTok}`)
      .send({ expectedVersion: 1 });
    const doubleBooked = await request(app)
      .post(`/api/v1/admin/bookings/${conflictBookingId}/assign`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ associateId: ids.priyaProf, expectedVersion: 2 });
    assert.equal(doubleBooked.status, 409);

    // Associate accepts assignment -> CONFIRMED (version 4)
    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/associate-response`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({ action: 'ACCEPT', expectedVersion: 3 });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.status, 'CONFIRMED');

    // 3. Visit Execution & 200m Geofencing
    // Outside 200m (~456m north) -> 422 GEOFENCE_OUT_OF_RANGE
    const farCheckIn = await request(app)
      .post(`/api/v1/visits/${visit1Id}/check-in`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({ latitude: 18.5115, longitude: 73.8077, expectedVersion: 2 });
    assert.equal(farCheckIn.status, 422);
    assert.equal(farCheckIn.body.error.code, 'GEOFENCE_OUT_OF_RANGE');

    // Within 200m (~33m north) -> IN_PROGRESS
    const validCheckIn = await request(app)
      .post(`/api/v1/visits/${visit1Id}/check-in`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({ latitude: 18.5077, longitude: 73.8077, expectedVersion: 2 });
    assert.equal(validCheckIn.status, 200);
    assert.equal(validCheckIn.body.data.status, VisitStatus.IN_PROGRESS);
    const task1Id = validCheckIn.body.data.tasks[0].id;

    // Complete task, record vitals, document medication refill needed, register photo
    assert.equal(
      (
        await request(app)
          .patch(`/api/v1/visits/${visit1Id}/tasks/${task1Id}`)
          .set('Authorization', `Bearer ${priyaTok}`)
          .send({ isCompleted: true, notes: 'Resting 5 mins before cuff' })
      ).status,
      200
    );

    assert.equal(
      (
        await request(app)
          .post(`/api/v1/visits/${visit1Id}/vitals`)
          .set('Authorization', `Bearer ${priyaTok}`)
          .send({ systolicBp: 126, diastolicBp: 80, heartRateBpm: 72, spo2Percent: 98 })
      ).status,
      201
    );

    assert.equal(
      (
        await request(app)
          .post(`/api/v1/visits/${visit1Id}/medications`)
          .set('Authorization', `Bearer ${priyaTok}`)
          .send({
            medicationName: 'Metformin SR',
            dosageLabel: '500 mg',
            status: 'REFILL_NEEDED',
            documentationNote: 'Only 4 tablets left in strip',
          })
      ).status,
      201
    );

    assert.equal(
      (
        await request(app)
          .post(`/api/v1/visits/${visit1Id}/photos`)
          .set('Authorization', `Bearer ${priyaTok}`)
          .send({
            storageKey: `visits/${visit1Id}/photos/pillbox.jpg`,
            caption: 'Weekly pill organizer organized',
          })
      ).status,
      201
    );

    // Check-out within 200m with handover note -> COMPLETED
    const checkOutRes = await request(app)
      .post(`/api/v1/visits/${visit1Id}/check-out`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({
        latitude: 18.5075,
        longitude: 73.8078,
        expectedVersion: 3,
        handoverNoteForNext: 'BP stable; please verify Metformin SR refill at next visit on Dec 15.',
      });
    assert.equal(checkOutRes.status, 200);
    assert.equal(checkOutRes.body.data.status, VisitStatus.COMPLETED);

    // 4. Verify 15-Day Gap Snapshot on upcoming booking2's visit (after assigning Priya)
    await request(app)
      .post(`/api/v1/bookings/${booking2.id}/confirm-payment`)
      .set('Authorization', `Bearer ${custTok}`)
      .send({ expectedVersion: 1 });
    const assign2 = await request(app)
      .post(`/api/v1/admin/bookings/${booking2.id}/assign`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ associateId: ids.priyaProf, expectedVersion: 2 });
    const visit2Id = assign2.body.data.visit.id;

    const gapRes = await request(app)
      .get(`/api/v1/visits/${visit2Id}/gap-snapshot`)
      .set('Authorization', `Bearer ${priyaTok}`);
    assert.equal(gapRes.status, 200);
    assert.match(gapRes.body.data.previousHandoverNote, /Metformin SR refill/);
    assert.equal(gapRes.body.data.recentVitalsTrend.length, 1);
    assert.ok(
      gapRes.body.data.openActionFlags.some((f: string) => f.includes('Refill needed: Metformin SR'))
    );
  });
});
