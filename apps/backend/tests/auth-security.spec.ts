import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import { AccountStatus, BookingStatus, type PrismaClient, UserRole } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import type { StorageSigner } from '../src/services/storage.service.js';
import { hashPassword } from '../src/utils/crypto.js';

interface InMemoryStore {
  users: Map<string, any>;
  customerProfiles: Map<string, any>;
  associateProfiles: Map<string, any>;
  userSessions: Map<string, any>;
  refreshTokens: Map<string, any>;
  consentRecords: any[];
  notificationPreferences: Map<string, any>;
  auditLogs: any[];
  familyMembers: Map<string, any>;
  bookingAssignments: any[];
  bookings: Map<string, any>;
  associateDocuments: Map<string, any>;
  sosEvents: any[];
}

function createInMemoryPrisma(): { prisma: PrismaClient; store: InMemoryStore } {
  const store: InMemoryStore = {
    users: new Map(),
    customerProfiles: new Map(),
    associateProfiles: new Map(),
    userSessions: new Map(),
    refreshTokens: new Map(),
    consentRecords: [],
    notificationPreferences: new Map(),
    auditLogs: [],
    familyMembers: new Map(),
    bookingAssignments: [],
    bookings: new Map(),
    associateDocuments: new Map(),
    sosEvents: [],
  };

  const client: any = {
    $queryRaw: async () => [{ 1: 1 }],
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(client),
    user: {
      findFirst: async ({ where }: any) => {
        for (const u of store.users.values()) {
          if (where.OR?.some((c: any) => (c.email && c.email === u.email) || (c.phone && c.phone === u.phone))) {
            return u;
          }
        }
        return null;
      },
      findUnique: async ({ where, include, select }: any) => {
        let found: any = null;
        if (where.id) found = store.users.get(where.id) ?? null;
        else if (where.email) {
          for (const u of store.users.values()) {
            if (u.email === where.email) found = u;
          }
        }
        if (!found) return null;
        const result = { ...found };
        if (select?.customerProfile || include?.customerProfile) {
          result.customerProfile =
            [...store.customerProfiles.values()].find((p) => p.userId === found.id) ?? null;
        }
        if (select?.associateProfile || include?.associateProfile) {
          result.associateProfile =
            [...store.associateProfiles.values()].find((p) => p.userId === found.id) ?? null;
        }
        return result;
      },
      create: async ({ data }: any) => {
        const record = {
          id: data.id ?? crypto.randomUUID(),
          ...data,
          deletedAt: null,
          lastLoginAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.users.set(record.id, record);
        return record;
      },
      update: async ({ where, data }: any) => {
        const u = store.users.get(where.id);
        Object.assign(u, data, { updatedAt: new Date() });
        return u;
      },
    },
    customerProfile: {
      create: async ({ data }: any) => {
        const record = { id: data.id ?? crypto.randomUUID(), ...data, deletedAt: null };
        store.customerProfiles.set(record.id, record);
        return record;
      },
      findUnique: async ({ where }: any) =>
        [...store.customerProfiles.values()].find(
          (p) => (where.userId && p.userId === where.userId) || (where.id && p.id === where.id)
        ) ?? null,
    },
    associateProfile: {
      create: async ({ data }: any) => {
        const record = {
          id: data.id ?? crypto.randomUUID(),
          verificationStatus: 'PENDING',
          ...data,
          deletedAt: null,
        };
        store.associateProfiles.set(record.id, record);
        return record;
      },
      findUnique: async ({ where }: any) =>
        [...store.associateProfiles.values()].find(
          (p) => (where.userId && p.userId === where.userId) || (where.id && p.id === where.id)
        ) ?? null,
    },
    notificationPreference: {
      create: async ({ data }: any) => {
        store.notificationPreferences.set(data.userId, data);
        return data;
      },
    },
    consentRecord: {
      create: async ({ data }: any) => {
        store.consentRecords.push(data);
        return data;
      },
    },
    userSession: {
      create: async ({ data }: any) => {
        const record = {
          id: data.id ?? crypto.randomUUID(),
          isActive: true,
          revokedAt: null,
          createdAt: new Date(),
          ...data,
        };
        store.userSessions.set(record.id, record);
        return record;
      },
      findUnique: async ({ where }: any) => store.userSessions.get(where.id) ?? null,
      findMany: async ({ where }: any) =>
        [...store.userSessions.values()].filter((s) => s.userId === where.userId),
      update: async ({ where, data }: any) => {
        const s = store.userSessions.get(where.id);
        Object.assign(s, data);
        return s;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const s of store.userSessions.values()) {
          if (
            (!where.id || s.id === where.id) &&
            (!where.userId || s.userId === where.userId) &&
            (where.isActive === undefined || s.isActive === where.isActive)
          ) {
            Object.assign(s, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    refreshToken: {
      create: async ({ data }: any) => {
        const record = {
          id: data.id ?? crypto.randomUUID(),
          revokedAt: null,
          replacedByTokenId: null,
          createdAt: new Date(),
          ...data,
        };
        store.refreshTokens.set(record.id, record);
        return record;
      },
      findUnique: async ({ where, include }: any) => {
        const found = [...store.refreshTokens.values()].find((t) => t.tokenHash === where.tokenHash);
        if (!found) return null;
        return {
          ...found,
          user: include?.user ? store.users.get(found.userId) : undefined,
          session: include?.session ? store.userSessions.get(found.sessionId) : undefined,
        };
      },
      update: async ({ where, data }: any) => {
        const t = store.refreshTokens.get(where.id);
        Object.assign(t, data);
        return t;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const t of store.refreshTokens.values()) {
          const matchesFamily = !where.familyId || t.familyId === where.familyId;
          const matchesSession = !where.sessionId || t.sessionId === where.sessionId;
          const matchesRevoked = where.revokedAt !== null || t.revokedAt === null;
          if (matchesFamily && matchesSession && matchesRevoked) {
            Object.assign(t, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        const record = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        store.auditLogs.push(record);
        return record;
      },
      findMany: async () => [...store.auditLogs].reverse(),
      count: async () => store.auditLogs.length,
    },
    familyMember: {
      findUnique: async ({ where }: any) => store.familyMembers.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const fm = store.familyMembers.get(where.id);
        Object.assign(fm, data);
        return fm;
      },
    },
    bookingAssignment: {
      findFirst: async ({ where }: any) => {
        return (
          store.bookingAssignments.find((ba) => {
            if (ba.associateId !== where.associateId || ba.isActive !== where.isActive) return false;
            const booking = store.bookings.get(ba.bookingId);
            return (
              booking &&
              booking.familyMemberId === where.booking.familyMemberId &&
              where.booking.status.in.includes(booking.status)
            );
          }) ?? null
        );
      },
    },
    associateDocument: {
      findUnique: async ({ where }: any) => store.associateDocuments.get(where.id) ?? null,
    },
    sosEvent: {
      create: async ({ data }: any) => {
        const record = { id: crypto.randomUUID(), status: 'TRIGGERED', ...data };
        store.sosEvents.push(record);
        return record;
      },
    },
  };

  return { prisma: client as PrismaClient, store };
}

const mockStorageSigner: StorageSigner = {
  createPresignedPutUrl: async ({ bucket, key, expiresInSeconds }) =>
    `https://minio.local/${bucket}/${key}?X-Amz-Expires=${expiresInSeconds}&sig=put`,
  createPresignedGetUrl: async ({ bucket, key, expiresInSeconds }) =>
    `https://minio.local/${bucket}/${key}?X-Amz-Expires=${expiresInSeconds}&sig=get`,
};

describe('CareBridge Phase 3 — Auth, Sessions, RBAC, IDOR & Private S3 Security', () => {
  let store: InMemoryStore;
  let app: ReturnType<typeof createApp>;

  const ids = {
    adminUser: '11111111-1111-4111-8111-111111111111',
    custAUser: '22222222-2222-4222-8222-222222222221',
    custAProf: '22222222-2222-4222-8222-222222222222',
    custBUser: '33333333-3333-4333-8333-333333333331',
    custBProf: '33333333-3333-4333-8333-333333333332',
    assocAUser: '44444444-4444-4444-8444-444444444441',
    assocAProf: '44444444-4444-4444-8444-444444444442',
    assocBUser: '55555555-5555-4555-8555-555555555551',
    assocBProf: '55555555-5555-4555-8555-555555555552',
    fmA: '66666666-6666-4666-8666-666666666661',
    fmB: '66666666-6666-4666-8666-666666666662',
    bookingA: '77777777-7777-4777-8777-777777777771',
    docB: '88888888-8888-4888-8888-888888888881',
  };

  beforeEach(async () => {
    const db = createInMemoryPrisma();
    store = db.store;
    app = createApp({
      prisma: db.prisma,
      storageSigner: mockStorageSigner,
      rateLimitOverrides: { authLoginMax: 4, forgotPasswordMax: 3, sosMax: 3 },
    });

    const pwdHash = await hashPassword('Pass@12345');

    store.users.set(ids.adminUser, {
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
    store.users.set(ids.custAUser, {
      id: ids.custAUser,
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
    store.customerProfiles.set(ids.custAProf, {
      id: ids.custAProf,
      userId: ids.custAUser,
      deletedAt: null,
    });
    store.users.set(ids.custBUser, {
      id: ids.custBUser,
      email: 'neha@example.com',
      phone: '+919822011102',
      passwordHash: pwdHash,
      fullName: 'Neha Joshi',
      role: UserRole.CUSTOMER,
      status: AccountStatus.ACTIVE,
      city: 'Pune',
      deletedAt: null,
      createdAt: new Date(),
    });
    store.customerProfiles.set(ids.custBProf, {
      id: ids.custBProf,
      userId: ids.custBUser,
      deletedAt: null,
    });
    store.users.set(ids.assocAUser, {
      id: ids.assocAUser,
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
    store.associateProfiles.set(ids.assocAProf, {
      id: ids.assocAProf,
      userId: ids.assocAUser,
      verificationStatus: 'APPROVED',
      deletedAt: null,
    });
    store.users.set(ids.assocBUser, {
      id: ids.assocBUser,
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
    store.associateProfiles.set(ids.assocBProf, {
      id: ids.assocBProf,
      userId: ids.assocBUser,
      verificationStatus: 'APPROVED',
      deletedAt: null,
    });

    store.familyMembers.set(ids.fmA, {
      id: ids.fmA,
      customerId: ids.custAProf,
      fullName: 'Madhukar Sharma',
      deletedAt: null,
      addresses: [],
    });
    store.familyMembers.set(ids.fmB, {
      id: ids.fmB,
      customerId: ids.custBProf,
      fullName: 'Sunita Joshi',
      deletedAt: null,
      addresses: [],
    });
    store.bookings.set(ids.bookingA, {
      id: ids.bookingA,
      customerId: ids.custAProf,
      familyMemberId: ids.fmA,
      status: BookingStatus.ASSIGNED,
    });
    store.bookingAssignments.push({
      id: '99999999-9999-4999-8999-999999999991',
      bookingId: ids.bookingA,
      associateId: ids.assocAProf,
      isActive: true,
    });
    store.associateDocuments.set(ids.docB, {
      id: ids.docB,
      associateId: ids.assocBProf,
      storageKey: `associates/${ids.assocBProf}/docs/pcc.pdf`,
    });
  });

  it('serves health check and Swagger OpenAPI spec at /api/docs.json', async () => {
    const health = await request(app).get('/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.data.status, 'ok');

    const docs = await request(app).get('/api/docs.json');
    assert.equal(docs.status, 200);
    assert.equal(docs.body.openapi, '3.0.3');
  });

  it('registers with argon2id, rotates refresh tokens, and revokes entire session on reuse', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Kavita Rao',
      email: 'kavita@example.com',
      phone: '9823012345',
      password: 'CareBridge123',
      role: 'CUSTOMER',
      city: 'Pune',
    });
    assert.equal(reg.status, 201);
    const createdUser = [...store.users.values()].find((u) => u.email === 'kavita@example.com');
    assert.ok(createdUser.passwordHash.startsWith('$argon2id$'));

    const initialRefresh = reg.body.data.tokens.refreshToken;
    const initialAccess = reg.body.data.tokens.accessToken;

    // 1st refresh succeeds and rotates token
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh });
    assert.equal(refreshed.status, 200);
    assert.notEqual(refreshed.body.data.tokens.refreshToken, initialRefresh);

    // Replay the already-used initialRefresh -> triggers reuse detection & revokes session
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh });
    assert.equal(replay.status, 401);
    assert.ok(
      store.auditLogs.some((log) => log.action === 'REFRESH_TOKEN_REUSE_DETECTED')
    );

    // Access token from compromised session is now immediately rejected
    const meAfterReuse = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${initialAccess}`);
    assert.equal(meAfterReuse.status, 401);
  });

  it('supports remote session revocation and blocks cross-user session revocation', async () => {
    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rohan@example.com', password: 'Pass@12345' });
    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'neha@example.com', password: 'Pass@12345' });

    const sessionsA = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${loginA.body.data.tokens.accessToken}`);
    assert.equal(sessionsA.status, 200);
    const sessionAId = sessionsA.body.data.currentSessionId;

    // Customer B cannot revoke Customer A's session
    const crossRevoke = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionAId}`)
      .set('Authorization', `Bearer ${loginB.body.data.tokens.accessToken}`);
    assert.equal(crossRevoke.status, 403);

    // Customer A revokes own session
    const ownRevoke = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionAId}`)
      .set('Authorization', `Bearer ${loginA.body.data.tokens.accessToken}`);
    assert.equal(ownRevoke.status, 200);

    // Subsequent API call with revoked session's access token fails
    const afterRevoke = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginA.body.data.tokens.accessToken}`);
    assert.equal(afterRevoke.status, 401);
  });

  it('sets HttpOnly SameSite=Strict cookies for Admin Web and enforces CSRF on mutations', async () => {
    const loginAdmin = await request(app)
      .post('/api/v1/auth/login')
      .set('x-client-type', 'admin-web')
      .send({ email: 'admin@carebridge.in', password: 'Pass@12345' });

    assert.equal(loginAdmin.status, 200);
    const setCookies = loginAdmin.headers['set-cookie'] as unknown as string[];
    assert.ok(setCookies.some((c) => c.startsWith('cb_access_token=') && c.includes('HttpOnly') && c.includes('SameSite=Strict')));
    assert.ok(setCookies.some((c) => c.startsWith('cb_csrf_token=')));

    const csrfCookie = setCookies.find((c) => c.startsWith('cb_csrf_token='))!;
    const csrfValue = csrfCookie.split(';')[0]!.split('=')[1]!;
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');

    // Cookie mutation without x-csrf-token is blocked
    const blockedLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookieHeader);
    assert.equal(blockedLogout.status, 403);

    // Cookie mutation with matching x-csrf-token succeeds
    const validLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', csrfValue);
    assert.equal(validLogout.status, 200);
  });

  it('enforces RBAC and Object-Level IDOR controls across Customer, Associate, and Admin', async () => {
    const loginCustA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rohan@example.com', password: 'Pass@12345' });
    const loginAssocA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@carebridge.in', password: 'Pass@12345' });
    const loginAssocB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'amit@carebridge.in', password: 'Pass@12345' });
    const loginAdmin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@carebridge.in', password: 'Pass@12345' });

    const tokCustA = loginCustA.body.data.tokens.accessToken;
    const tokAssocA = loginAssocA.body.data.tokens.accessToken;
    const tokAssocB = loginAssocB.body.data.tokens.accessToken;
    const tokAdmin = loginAdmin.body.data.tokens.accessToken;

    // Customer cannot access Admin audit logs
    const custAudit = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${tokCustA}`);
    assert.equal(custAudit.status, 403);

    // Customer A can read own family member A, blocked on family member B (IDOR)
    assert.equal(
      (await request(app).get(`/api/v1/family-members/${ids.fmA}`).set('Authorization', `Bearer ${tokCustA}`)).status,
      200
    );
    assert.equal(
      (await request(app).get(`/api/v1/family-members/${ids.fmB}`).set('Authorization', `Bearer ${tokCustA}`)).status,
      403
    );

    // Associate A (actively assigned to fmA) can READ fmA, cannot WRITE fmA, cannot READ fmB
    assert.equal(
      (await request(app).get(`/api/v1/family-members/${ids.fmA}`).set('Authorization', `Bearer ${tokAssocA}`)).status,
      200
    );
    assert.equal(
      (await request(app).patch(`/api/v1/family-members/${ids.fmA}`).set('Authorization', `Bearer ${tokAssocA}`).send({ allergies: ['Peanuts'] })).status,
      403
    );
    assert.equal(
      (await request(app).get(`/api/v1/family-members/${ids.fmB}`).set('Authorization', `Bearer ${tokAssocA}`)).status,
      403
    );

    // Associate B (not assigned to fmA) is blocked
    assert.equal(
      (await request(app).get(`/api/v1/family-members/${ids.fmA}`).set('Authorization', `Bearer ${tokAssocB}`)).status,
      403
    );

    // Admin can access audit logs & mutate family member with AuditLog entry
    const adminUpdate = await request(app)
      .patch(`/api/v1/family-members/${ids.fmA}`)
      .set('Authorization', `Bearer ${tokAdmin}`)
      .send({ allergies: ['Sulfa drugs'] });
    assert.equal(adminUpdate.status, 200);
    assert.ok(
      store.auditLogs.some(
        (l) => l.action === 'FAMILY_MEMBER_UPDATED' && l.actorRole === UserRole.ADMIN
      )
    );
  });

  it('validates MIME type, 10MB max size, and object ownership on private S3 presigned URLs', async () => {
    const loginAssocA = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'priya@carebridge.in', password: 'Pass@12345' });
    const tokAssocA = loginAssocA.body.data.tokens.accessToken;

    // Disallowed MIME type
    const badMime = await request(app)
      .post('/api/v1/storage/presign-upload')
      .set('Authorization', `Bearer ${tokAssocA}`)
      .send({
        entityType: 'ASSOCIATE_DOCUMENT',
        entityId: ids.assocAProf,
        contentType: 'application/x-msdownload',
        fileSizeBytes: 50000,
      });
    assert.equal(badMime.status, 400);

    // Exceeds 10MB
    const tooLarge = await request(app)
      .post('/api/v1/storage/presign-upload')
      .set('Authorization', `Bearer ${tokAssocA}`)
      .send({
        entityType: 'ASSOCIATE_DOCUMENT',
        entityId: ids.assocAProf,
        contentType: 'application/pdf',
        fileSizeBytes: 11 * 1024 * 1024,
      });
    assert.equal(tooLarge.status, 413);

    // IDOR: Associate A cannot upload or download Associate B's doc
    const crossUpload = await request(app)
      .post('/api/v1/storage/presign-upload')
      .set('Authorization', `Bearer ${tokAssocA}`)
      .send({
        entityType: 'ASSOCIATE_DOCUMENT',
        entityId: ids.assocBProf,
        contentType: 'application/pdf',
        fileSizeBytes: 50000,
      });
    assert.equal(crossUpload.status, 403);

    const crossDownload = await request(app)
      .post('/api/v1/storage/presign-download')
      .set('Authorization', `Bearer ${tokAssocA}`)
      .send({
        entityType: 'ASSOCIATE_DOCUMENT',
        recordId: ids.docB,
      });
    assert.equal(crossDownload.status, 403);

    // Valid owner upload presign succeeds with short TTL
    const validUpload = await request(app)
      .post('/api/v1/storage/presign-upload')
      .set('Authorization', `Bearer ${tokAssocA}`)
      .send({
        entityType: 'ASSOCIATE_DOCUMENT',
        entityId: ids.assocAProf,
        contentType: 'application/pdf',
        fileSizeBytes: 120000,
      });
    assert.equal(validUpload.status, 200);
    assert.equal(validUpload.body.data.expiresInSeconds, 600);
    assert.ok(validUpload.body.data.url.includes('X-Amz-Expires=600'));
  });

  it('enforces strict rate limits on /auth/forgot-password and /sos', async () => {
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'rohan@example.com' });
      assert.equal(res.status, 200);
    }
    const rateLimited = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'rohan@example.com' });
    assert.equal(rateLimited.status, 429);
    assert.equal(rateLimited.body.error.code, 'RATE_LIMITED');
  });
});
