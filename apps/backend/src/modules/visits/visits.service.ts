import {
  BookingStatus,
  Prisma,
  type PrismaClient,
  UserRole,
  VisitLocationEventType,
  VisitStatus,
} from '@prisma/client';
import type { z } from 'zod';
import { env } from '../../config/env.js';
import type { IdorGuardService } from '../../middleware/idorGuards.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import type { AuthContext } from '../../types/express.d.js';
import {
  ConflictError,
  ForbiddenError,
  GeofenceOutOfRangeError,
  NotFoundError,
  ValidationError,
} from '../../utils/errors.js';
import { haversineDistanceMeters } from '../../utils/geo.js';
import { buildPaginatedResponse } from '../../utils/pagination.js';
import type { ProfilesService } from '../profiles/profiles.service.js';
import type {
  addVisitNoteBodySchema,
  adminGeofenceOverrideBodySchema,
  checkInVisitBodySchema,
  checkOutVisitBodySchema,
  listVisitsQuerySchema,
  recordMedicationBodySchema,
  recordVitalsBodySchema,
  registerVisitPhotoBodySchema,
  updateVisitTaskBodySchema,
} from './visits.validation.js';

export class VisitsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService,
    private readonly idorGuards: IdorGuardService,
    private readonly profilesService: ProfilesService
  ) {}

  async listVisits(auth: AuthContext, query: z.infer<typeof listVisitsQuerySchema>) {
    const where: Prisma.VisitWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.familyMemberId ? { familyMemberId: query.familyMemberId } : {}),
      ...(query.scheduledDate ? { scheduledDate: new Date(query.scheduledDate) } : {}),
    };

    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId) throw new ForbiddenError('Customer profile required');
      where.booking = { customerId: auth.customerProfileId };
    } else if (auth.role === UserRole.ASSOCIATE) {
      if (!auth.associateProfileId) throw new ForbiddenError('Associate profile required');
      where.associateId = auth.associateProfileId;
    }

    const [items, total] = await Promise.all([
      this.prisma.visit.findMany({
        where,
        include: {
          booking: {
            select: {
              id: true,
              bookingNumber: true,
              status: true,
              carePackType: true,
              version: true,
              address: {
                select: { id: true, locality: true, addressLine1: true, latitude: true, longitude: true },
              },
            },
          },
          familyMember: {
            select: { id: true, fullName: true, age: true, mobilityLevel: true },
          },
          associate: {
            include: { user: { select: { id: true, fullName: true, phone: true } } },
          },
        },
        orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.visit.count({ where }),
    ]);

    return buildPaginatedResponse(items, query.page, query.limit, total);
  }

  async getVisitById(auth: AuthContext, visitId: string) {
    await this.idorGuards.assertVisitAccess(auth, visitId, 'READ');

    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        booking: {
          include: {
            address: true,
            careService: true,
          },
        },
        familyMember: true,
        associate: {
          include: { user: { select: { id: true, fullName: true, phone: true } } },
        },
        tasks: { orderBy: { sortOrder: 'asc' } },
        locations: { orderBy: { recordedAt: 'asc' } },
        vitalRecords: { orderBy: { recordedAt: 'desc' } },
        medicationRecords: { orderBy: { recordedAt: 'desc' } },
        notes: { orderBy: { createdAt: 'desc' } },
        photos: { orderBy: { createdAt: 'desc' } },
        aiSummary: true,
      },
    });

    if (!visit) throw new NotFoundError('Visit not found');

    // Never expose unpublished AI summaries or internal draft summaries to CUSTOMER
    if (auth.role === UserRole.CUSTOMER) {
      return {
        ...visit,
        summaryReportText: visit.isReportPublished ? visit.summaryReportText : null,
        aiSummary: visit.aiSummary?.isPublishedToFamily ? visit.aiSummary : null,
      };
    }

    return visit;
  }

  async getVisitGapSnapshot(auth: AuthContext, visitId: string) {
    const visit = await this.idorGuards.assertVisitAccess(auth, visitId, 'READ');
    return this.profilesService.getGapSnapshot(auth, visit.familyMemberId);
  }

  async checkIn(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof checkInVisitBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({
        where: { id: visitId },
        include: { booking: { include: { address: true } } },
      });
      if (!visit) throw new NotFoundError('Visit not found');

      if (visit.status !== VisitStatus.ASSIGNED && visit.status !== VisitStatus.EN_ROUTE) {
        throw new ConflictError(`Cannot check in when visit status is ${visit.status}`);
      }

      if (
        visit.booking.status !== BookingStatus.CONFIRMED &&
        visit.booking.status !== BookingStatus.ASSIGNED
      ) {
        throw new ConflictError(
          `Booking status ${visit.booking.status} does not allow visit check-in`
        );
      }

      const distanceM = haversineDistanceMeters(
        input.latitude,
        input.longitude,
        Number(visit.booking.address.latitude),
        Number(visit.booking.address.longitude)
      );

      if (distanceM > env.VISIT_GEOFENCE_RADIUS_METERS) {
        throw new GeofenceOutOfRangeError(distanceM, env.VISIT_GEOFENCE_RADIUS_METERS);
      }

      const updated = await tx.visit.updateMany({
        where: { id: visit.id, version: input.expectedVersion },
        data: {
          status: VisitStatus.IN_PROGRESS,
          checkedInAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictError('Visit was modified concurrently (stale version)');
      }

      await tx.visitLocation.create({
        data: {
          visitId: visit.id,
          eventType: VisitLocationEventType.CHECK_IN,
          latitude: new Prisma.Decimal(input.latitude.toFixed(7)),
          longitude: new Prisma.Decimal(input.longitude.toFixed(7)),
          accuracyMeters:
            input.accuracyMeters !== undefined
              ? new Prisma.Decimal(input.accuracyMeters.toFixed(2))
              : null,
          distanceFromHomeM: new Prisma.Decimal(distanceM.toFixed(2)),
          isWithinGeofence: true,
        },
      });

      await tx.booking.update({
        where: { id: visit.bookingId },
        data: { status: BookingStatus.IN_PROGRESS, version: { increment: 1 } },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: visit.bookingId,
          fromStatus: visit.booking.status,
          toStatus: BookingStatus.IN_PROGRESS,
          changedById: auth.userId,
          reason: `Associate geofenced check-in (${distanceM}m from home)`,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'VISIT_CHECK_IN',
          entityType: 'Visit',
          entityId: visit.id,
          metadata: { distanceFromHomeM: distanceM },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.visit.findUnique({
        where: { id: visit.id },
        include: { locations: true, tasks: { orderBy: { sortOrder: 'asc' } } },
      });
    });
  }

  async checkOut(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof checkOutVisitBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({
        where: { id: visitId },
        include: { booking: { include: { address: true } } },
      });
      if (!visit) throw new NotFoundError('Visit not found');

      if (visit.status !== VisitStatus.IN_PROGRESS && visit.status !== VisitStatus.CHECKED_IN) {
        throw new ConflictError(`Cannot check out when visit status is ${visit.status}`);
      }

      const distanceM = haversineDistanceMeters(
        input.latitude,
        input.longitude,
        Number(visit.booking.address.latitude),
        Number(visit.booking.address.longitude)
      );

      if (distanceM > env.VISIT_GEOFENCE_RADIUS_METERS) {
        throw new GeofenceOutOfRangeError(distanceM, env.VISIT_GEOFENCE_RADIUS_METERS);
      }

      const updated = await tx.visit.updateMany({
        where: { id: visit.id, version: input.expectedVersion },
        data: {
          status: VisitStatus.COMPLETED,
          checkedOutAt: new Date(),
          handoverNoteForNext: input.handoverNoteForNext,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictError('Visit was modified concurrently (stale version)');
      }

      await tx.visitLocation.create({
        data: {
          visitId: visit.id,
          eventType: VisitLocationEventType.CHECK_OUT,
          latitude: new Prisma.Decimal(input.latitude.toFixed(7)),
          longitude: new Prisma.Decimal(input.longitude.toFixed(7)),
          accuracyMeters:
            input.accuracyMeters !== undefined
              ? new Prisma.Decimal(input.accuracyMeters.toFixed(2))
              : null,
          distanceFromHomeM: new Prisma.Decimal(distanceM.toFixed(2)),
          isWithinGeofence: true,
        },
      });

      await tx.booking.update({
        where: { id: visit.bookingId },
        data: { status: BookingStatus.COMPLETED, version: { increment: 1 } },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: visit.bookingId,
          fromStatus: visit.booking.status,
          toStatus: BookingStatus.COMPLETED,
          changedById: auth.userId,
          reason: `Associate geofenced check-out (${distanceM}m from home)`,
        },
      });

      if (visit.associateId) {
        await tx.associateProfile.update({
          where: { id: visit.associateId },
          data: { completedVisitsCount: { increment: 1 } },
        });
      }

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'VISIT_CHECK_OUT',
          entityType: 'Visit',
          entityId: visit.id,
          metadata: { distanceFromHomeM: distanceM },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.visit.findUnique({
        where: { id: visit.id },
        include: { locations: true, vitalRecords: true, medicationRecords: true },
      });
    });
  }

  async adminGeofenceOverride(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof adminGeofenceOverrideBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    return this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({
        where: { id: visitId },
        include: { booking: { include: { address: true } } },
      });
      if (!visit) throw new NotFoundError('Visit not found');

      const distanceM = haversineDistanceMeters(
        input.latitude,
        input.longitude,
        Number(visit.booking.address.latitude),
        Number(visit.booking.address.longitude)
      );

      if (input.eventType === VisitLocationEventType.CHECK_IN) {
        const updated = await tx.visit.updateMany({
          where: { id: visit.id, version: input.expectedVersion },
          data: {
            status: VisitStatus.IN_PROGRESS,
            checkedInAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (updated.count === 0) throw new ConflictError('Stale visit version');

        await tx.booking.update({
          where: { id: visit.bookingId },
          data: { status: BookingStatus.IN_PROGRESS, version: { increment: 1 } },
        });
      } else {
        if (!input.handoverNoteForNext) {
          throw new ValidationError('handoverNoteForNext is required when overriding CHECK_OUT');
        }
        const updated = await tx.visit.updateMany({
          where: { id: visit.id, version: input.expectedVersion },
          data: {
            status: VisitStatus.COMPLETED,
            checkedOutAt: new Date(),
            handoverNoteForNext: input.handoverNoteForNext,
            version: { increment: 1 },
          },
        });
        if (updated.count === 0) throw new ConflictError('Stale visit version');

        await tx.booking.update({
          where: { id: visit.bookingId },
          data: { status: BookingStatus.COMPLETED, version: { increment: 1 } },
        });
      }

      await tx.visitLocation.create({
        data: {
          visitId: visit.id,
          eventType: input.eventType,
          latitude: new Prisma.Decimal(input.latitude.toFixed(7)),
          longitude: new Prisma.Decimal(input.longitude.toFixed(7)),
          distanceFromHomeM: new Prisma.Decimal(distanceM.toFixed(2)),
          isWithinGeofence: distanceM <= env.VISIT_GEOFENCE_RADIUS_METERS,
          adminOverrideById: auth.userId,
          overrideReason: input.overrideReason,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'ADMIN_VISIT_GEOFENCE_OVERRIDE',
          entityType: 'Visit',
          entityId: visit.id,
          metadata: {
            eventType: input.eventType,
            distanceFromHomeM: distanceM,
            overrideReason: input.overrideReason,
          },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.visit.findUnique({ where: { id: visit.id }, include: { locations: true } });
    });
  }

  async updateVisitTask(
    auth: AuthContext,
    visitId: string,
    taskId: string,
    input: z.infer<typeof updateVisitTaskBodySchema>
  ) {
    await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    const task = await this.prisma.visitTask.findUnique({ where: { id: taskId } });
    if (!task || task.visitId !== visitId) {
      throw new NotFoundError('Visit task not found');
    }

    return this.prisma.visitTask.update({
      where: { id: taskId },
      data: {
        isCompleted: input.isCompleted,
        completedAt: input.isCompleted ? new Date() : null,
        notes: input.notes,
      },
    });
  }

  async recordVitals(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof recordVitalsBodySchema>
  ) {
    const visit = await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    return this.prisma.vitalRecord.create({
      data: {
        visitId: visit.id,
        familyMemberId: visit.familyMemberId,
        recordedById: auth.userId,
        systolicBp: input.systolicBp ?? null,
        diastolicBp: input.diastolicBp ?? null,
        heartRateBpm: input.heartRateBpm ?? null,
        spo2Percent: input.spo2Percent ?? null,
        temperatureC:
          input.temperatureCelsius !== undefined && input.temperatureCelsius !== null
            ? new Prisma.Decimal(input.temperatureCelsius.toFixed(1))
            : null,
        bloodGlucoseMgDl:
          input.bloodGlucoseMgDl !== undefined && input.bloodGlucoseMgDl !== null
            ? new Prisma.Decimal(input.bloodGlucoseMgDl.toFixed(2))
            : null,
        weightKg:
          input.weightKg !== undefined && input.weightKg !== null
            ? new Prisma.Decimal(input.weightKg.toFixed(2))
            : null,
        notes: input.notes ?? null,
      },
    });
  }

  async recordMedication(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof recordMedicationBodySchema>
  ) {
    const visit = await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    return this.prisma.medicationRecord.create({
      data: {
        visitId: visit.id,
        familyMemberId: visit.familyMemberId,
        recordedById: auth.userId,
        medicationName: input.medicationName,
        dosageLabel: input.dosageLabel,
        scheduledTimeLabel: input.scheduledTimeLabel ?? null,
        status: input.status,
        documentationNote: input.documentationNote ?? null,
      },
    });
  }

  async addNote(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof addVisitNoteBodySchema>
  ) {
    const visit = await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    return this.prisma.visitNote.create({
      data: {
        visitId: visit.id,
        authorUserId: auth.userId,
        category: input.category,
        content: input.content,
      },
    });
  }

  async registerPhoto(
    auth: AuthContext,
    visitId: string,
    input: z.infer<typeof registerVisitPhotoBodySchema>
  ) {
    const visit = await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');
    if (!input.storageKey.startsWith(`visits/${visit.id}/`)) {
      throw new ForbiddenError('Storage key does not match this visit');
    }

    return this.prisma.visitPhoto.create({
      data: {
        visitId: visit.id,
        uploadedById: auth.userId,
        storageKey: input.storageKey,
        caption: input.caption ?? null,
      },
    });
  }
}
