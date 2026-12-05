import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import {
  AccountStatus,
  AssociateVerificationStatus,
  BookingStatus,
  Prisma,
  type PrismaClient,
  UserRole,
  VisitSlotWindow,
  VisitStatus,
} from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/crypto.js';

describe('CareBridge Phase 9 — Security & State Machine Edge Cases', () => {
  let app: ReturnType<typeof createApp>;
  const bookings = new Map<string, any>();
  const visits = new Map<string, any>();
  const assignments = new Map<string, any>();
  const auditLogs: any[] = [];
  const visitLocations: any[] = [];

  const ids = {
    adminUser: '10000000-0000-4000-8000-000000000001',
    custUser: '10000000-0000-4000-8000-000000000002',
    custProf: '20000000-0000-4000-8000-000000000002',
    priyaUser: '10000000-0000-4000-8000-000000000003',
    priyaProf: '20000000-0000-4000-8000-000000000003',
    amitUser: '10000000-0000-4000-8000-000000000004',
    amitProf: '20000000-0000-4000-8000-000000000004',
    fmId: '30000000-0000-4000-8000-000000000001',
    addrId: '40000000-0000-4000-8000-000000000001',
    bookingId: '50000000-0000-4000-8000-000000000001',
    visitId: '60000000-0000-4000-8000-000000000001',
  };

  beforeEach(async () => {
    bookings.clear();
    visits.clear();
    assignments.clear();
    auditLogs.length = 0;
    visitLocations.length = 0;

    const pwdHash = await hashPassword('Pass@12345');
    const users = new Map<string, any>([
      [
        ids.adminUser,
        {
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
        },
      ],
      [
        ids.custUser,
        {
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
        },
      ],
      [
        ids.priyaUser,
        {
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
        },
      ],
      [
        ids.amitUser,
        {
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
        },
      ],
    ]);

    const assocProfiles = new Map<string, any>([
      [
        ids.priyaProf,
        {
          id: ids.priyaProf,
          userId: ids.priyaUser,
          verificationStatus: AssociateVerificationStatus.APPROVED,
          isAvailableForWork: true,
          deletedAt: null,
        },
      ],
      [
        ids.amitProf,
        {
          id: ids.amitProf,
          userId: ids.amitUser,
          verificationStatus: AssociateVerificationStatus.DOCUMENTS_SUBMITTED,
          isAvailableForWork: false,
          deletedAt: null,
        },
      ],
    ]);

    const sessions = new Map<string, any>();

    bookings.set(ids.bookingId, {
      id: ids.bookingId,
      bookingNumber: 'CB-EDGE-001',
      customerId: ids.custProf,
      familyMemberId: ids.fmId,
      addressId: ids.addrId,
      status: BookingStatus.ASSIGNED,
      scheduledDate: new Date('2026-12-05'),
      slotWindow: VisitSlotWindow.MORNING_8_11,
      version: 1,
    });
    assignments.set('a1', {
      id: 'a1',
      bookingId: ids.bookingId,
      associateId: ids.priyaProf,
      isActive: true,
    });
    visits.set(ids.visitId, {
      id: ids.visitId,
      bookingId: ids.bookingId,
      familyMemberId: ids.fmId,
      associateId: ids.priyaProf,
      status: VisitStatus.IN_PROGRESS,
      version: 1,
    });

    const address = {
      id: ids.addrId,
      latitude: new Prisma.Decimal('18.5074000'),
      longitude: new Prisma.Decimal('73.8077000'),
    };

    const prismaStub: any = {
      $transaction: async (fn: (tx: any) => Promise<any>) => fn(prismaStub),
      user: {
        findUnique: async ({ where, select }: any) => {
          const u = where.id
            ? users.get(where.id)
            : [...users.values()].find((x) => x.email === where.email);
          if (!u) return null;
          const out = { ...u };
          if (select?.customerProfile) {
            out.customerProfile = u.id === ids.custUser ? { id: ids.custProf, deletedAt: null } : null;
          }
          if (select?.associateProfile) {
            out.associateProfile =
              [...assocProfiles.values()].find((a) => a.userId === u.id) ?? null;
          }
          return out;
        },
        update: async ({ where, data }: any) => {
          const u = users.get(where.id);
          Object.assign(u, data);
          return u;
        },
      },
      userSession: {
        create: async ({ data }: any) => {
          const s = { id: crypto.randomUUID(), isActive: true, revokedAt: null, ...data };
          sessions.set(s.id, s);
          return s;
        },
        findUnique: async ({ where }: any) => sessions.get(where.id) ?? null,
      },
      refreshToken: { create: async ({ data }: any) => data },
      auditLog: {
        create: async ({ data }: any) => {
          auditLogs.push(data);
          return data;
        },
      },
      associateProfile: {
        findUnique: async ({ where }: any) => assocProfiles.get(where.id) ?? null,
      },
      booking: {
        findUnique: async ({ where }: any) => {
          const b = bookings.get(where.id);
          if (!b) return null;
          return {
            ...b,
            familyMember: { id: ids.fmId, preferredAssociateId: ids.priyaProf },
            assignments: [...assignments.values()].filter((a) => a.bookingId === b.id && a.isActive),
          };
        },
        updateMany: async ({ where, data }: any) => {
          const b = bookings.get(where.id);
          if (!b || b.version !== where.version) return { count: 0 };
          Object.assign(b, data, { version: b.version + (data.version?.increment ?? 0) });
          return { count: 1 };
        },
        update: async ({ where, data }: any) => {
          const b = bookings.get(where.id);
          Object.assign(b, data, {
            version: data.version?.increment ? b.version + data.version.increment : b.version,
          });
          return b;
        },
      },
      bookingAssignment: {
        findFirst: async () => null,
        update: async ({ where, data }: any) => {
          const a = assignments.get(where.id);
          Object.assign(a, data);
          return a;
        },
        updateMany: async ({ where, data }: any) => {
          for (const a of assignments.values()) {
            if (a.bookingId === where.bookingId && a.isActive === where.isActive) {
              Object.assign(a, data);
            }
          }
          return { count: 1 };
        },
        create: async ({ data }: any) => {
          const a = { id: crypto.randomUUID(), ...data };
          assignments.set(a.id, a);
          return a;
        },
      },
      bookingStatusHistory: { create: async ({ data }: any) => data },
      visit: {
        findUnique: async ({ where }: any) => {
          const v = visits.get(where.id);
          if (!v) return null;
          const b = bookings.get(v.bookingId);
          return {
            ...v,
            booking: { ...b, address },
            locations: visitLocations,
          };
        },
        updateMany: async ({ where, data }: any) => {
          for (const v of visits.values()) {
            if ((where.id && v.id !== where.id) || (where.bookingId && v.bookingId !== where.bookingId)) {
              continue;
            }
            if (where.version !== undefined && v.version !== where.version) continue;
            Object.assign(v, data, {
              version: data.version?.increment ? v.version + data.version.increment : v.version,
            });
            return { count: 1 };
          }
          return { count: 0 };
        },
      },
      visitLocation: {
        create: async ({ data }: any) => {
          visitLocations.push(data);
          return data;
        },
      },
    };

    app = createApp({ prisma: prismaStub as PrismaClient });
  });

  it('blocks unapproved associates, enforces REJECTED_BY_ASSOCIATE -> ASSIGNED, blocks COMPLETED cancel, and audits geofence override', async () => {
    const adminTok = (
      await request(app).post('/api/v1/auth/login').send({ email: 'admin@carebridge.in', password: 'Pass@12345' })
    ).body.data.tokens.accessToken;
    const custTok = (
      await request(app).post('/api/v1/auth/login').send({ email: 'rohan@example.com', password: 'Pass@12345' })
    ).body.data.tokens.accessToken;
    const priyaTok = (
      await request(app).post('/api/v1/auth/login').send({ email: 'priya@carebridge.in', password: 'Pass@12345' })
    ).body.data.tokens.accessToken;
    const amitTok = (
      await request(app).post('/api/v1/auth/login').send({ email: 'amit@carebridge.in', password: 'Pass@12345' })
    ).body.data.tokens.accessToken;

    // 1. Unapproved associate Amit cannot accept/reject booking offers -> 403
    const unapprovedResp = await request(app)
      .post(`/api/v1/bookings/${ids.bookingId}/associate-response`)
      .set('Authorization', `Bearer ${amitTok}`)
      .send({ action: 'ACCEPT', expectedVersion: 1 });
    assert.equal(unapprovedResp.status, 403);

    // 2. Customer cannot trigger AI summary generation -> 403
    const custAi = await request(app)
      .post(`/api/v1/visits/${ids.visitId}/ai-summary/generate`)
      .set('Authorization', `Bearer ${custTok}`);
    assert.equal(custAi.status, 403);

    // 3. Approved associate Priya rejects booking -> REJECTED_BY_ASSOCIATE, then Admin re-assigns -> ASSIGNED
    const rejectRes = await request(app)
      .post(`/api/v1/bookings/${ids.bookingId}/associate-response`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({ action: 'REJECT', expectedVersion: 1, reason: 'Scheduling conflict' });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.status, BookingStatus.REJECTED_BY_ASSOCIATE);

    const reassignRes = await request(app)
      .post(`/api/v1/admin/bookings/${ids.bookingId}/assign`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ associateId: ids.priyaProf, expectedVersion: 2 });
    assert.equal(reassignRes.status, 200);
    assert.equal(reassignRes.body.data.status, BookingStatus.ASSIGNED);

    // 4. Priya checks in inside geofence (v3 -> v4), then out-of-range check-out (>200m) rejected -> 422, then Admin Geofence Override succeeds
    const validCheckIn = await request(app)
      .post(`/api/v1/visits/${ids.visitId}/check-in`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({
        latitude: 18.5074,
        longitude: 73.8077,
        expectedVersion: 3,
      });
    assert.equal(validCheckIn.status, 200);

    const farOut = await request(app)
      .post(`/api/v1/visits/${ids.visitId}/check-out`)
      .set('Authorization', `Bearer ${priyaTok}`)
      .send({
        latitude: 18.515,
        longitude: 73.8077,
        expectedVersion: 4,
        handoverNoteForNext: 'Elder walked comfortably and took morning meds.',
      });
    assert.equal(farOut.status, 422);

    const overrideOut = await request(app)
      .post(`/api/v1/admin/visits/${ids.visitId}/geofence-override`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({
        eventType: 'CHECK_OUT',
        expectedVersion: 4,
        latitude: 18.515,
        longitude: 73.8077,
        overrideReason: 'Associate phone GPS drifted near elevator shaft; verified by call.',
        handoverNoteForNext: 'Elder walked comfortably and took morning meds.',
      });
    assert.equal(overrideOut.status, 200);
    assert.equal(overrideOut.body.data.status, VisitStatus.COMPLETED);
    assert.ok(
      visitLocations.some(
        (loc) => loc.eventType === 'CHECK_OUT' && loc.adminOverrideById === ids.adminUser
      )
    );
    assert.ok(auditLogs.some((l) => l.action === 'ADMIN_VISIT_GEOFENCE_OVERRIDE'));

    // 5. COMPLETED booking cannot be cancelled -> 409 Conflict
    const cancelCompleted = await request(app)
      .post(`/api/v1/bookings/${ids.bookingId}/cancel`)
      .set('Authorization', `Bearer ${custTok}`)
      .send({ expectedVersion: 5, reason: 'Changed mind after completion' });
    assert.equal(cancelCompleted.status, 409);
  });
});
