import crypto from 'node:crypto';
import {
  AssociateVerificationStatus,
  BookingStatus,
  CarePackType,
  CarePlanStatus,
  Prisma,
  type PrismaClient,
  UserRole,
  VisitStatus,
} from '@prisma/client';
import type { z } from 'zod';
import type { IdorGuardService } from '../../middleware/idorGuards.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import type { AuthContext } from '../../types/express.d.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildPaginatedResponse } from '../../utils/pagination.js';
import type {
  assignBookingBodySchema,
  associateResponseBodySchema,
  cancelBookingBodySchema,
  createBookingBodySchema,
  listBookingsQuerySchema,
  markPaymentReceivedBodySchema,
} from './bookings.validation.js';

export const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.PENDING_PAYMENT]: [
    BookingStatus.PENDING_REVIEW,
    BookingStatus.CANCELLED_BY_CUSTOMER,
    BookingStatus.CANCELLED_BY_ADMIN,
  ],
  [BookingStatus.PENDING_REVIEW]: [
    BookingStatus.ASSIGNED,
    BookingStatus.CANCELLED_BY_CUSTOMER,
    BookingStatus.CANCELLED_BY_ADMIN,
  ],
  [BookingStatus.ASSIGNED]: [
    BookingStatus.CONFIRMED,
    BookingStatus.REJECTED_BY_ASSOCIATE,
    BookingStatus.ASSIGNED, // Admin reassignment
    BookingStatus.CANCELLED_BY_CUSTOMER,
    BookingStatus.CANCELLED_BY_ADMIN,
  ],
  [BookingStatus.REJECTED_BY_ASSOCIATE]: [
    BookingStatus.ASSIGNED,
    BookingStatus.CANCELLED_BY_ADMIN,
  ],
  [BookingStatus.CONFIRMED]: [
    BookingStatus.IN_PROGRESS,
    BookingStatus.CANCELLED_BY_CUSTOMER,
    BookingStatus.CANCELLED_BY_ADMIN,
  ],
  [BookingStatus.IN_PROGRESS]: [
    BookingStatus.COMPLETED,
    BookingStatus.CANCELLED_BY_ADMIN,
  ],
  [BookingStatus.COMPLETED]: [BookingStatus.REFUNDED],
  [BookingStatus.CANCELLED_BY_CUSTOMER]: [],
  [BookingStatus.CANCELLED_BY_ADMIN]: [],
  [BookingStatus.REFUNDED]: [],
};

export function assertValidBookingTransition(fromStatus: BookingStatus, toStatus: BookingStatus): void {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[fromStatus] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new ConflictError(
      `Invalid booking state transition from ${fromStatus} to ${toStatus}`
    );
  }
}

export class BookingsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService,
    private readonly idorGuards: IdorGuardService
  ) {}

  async createBookingPack(
    auth: AuthContext,
    input: z.infer<typeof createBookingBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (!auth.customerProfileId) {
      throw new ForbiddenError('Only customers can create bookings');
    }

    const member = await this.idorGuards.assertFamilyMemberAccess(auth, input.familyMemberId, 'WRITE');

    const [address, service] = await Promise.all([
      this.prisma.customerAddress.findUnique({ where: { id: input.addressId } }),
      this.prisma.careService.findUnique({ where: { id: input.careServiceId } }),
    ]);

    if (!address || address.deletedAt !== null || address.customerId !== member.customerId) {
      throw new NotFoundError('Valid Pune address belonging to customer not found');
    }
    if (address.city !== 'Pune') {
      throw new ValidationError('CareBridge V1 bookings are restricted to Pune addresses');
    }
    if (!service || !service.isActive) {
      throw new NotFoundError('Active CareService not found');
    }

    if (input.visits.length !== service.visitsIncluded) {
      throw new ValidationError(
        `${service.name} (${service.carePackType}) requires exactly ${service.visitsIncluded} scheduled visit(s)`
      );
    }

    const uniqueDates = new Set(input.visits.map((v) => v.scheduledDate));
    if (uniqueDates.size !== input.visits.length) {
      throw new ValidationError('Visits in a care pack must be scheduled on distinct dates');
    }

    if (service.carePackType !== CarePackType.SINGLE_VISIT && !input.packCycleMonth) {
      throw new ValidationError('packCycleMonth (YYYY-MM) is required for monthly packs');
    }

    // Load active CarePlan tasks for this member (if carePlanId given or active plan exists)
    const carePlan = input.carePlanId
      ? await this.prisma.carePlan.findUnique({
          where: { id: input.carePlanId },
          include: { tasks: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
        })
      : await this.prisma.carePlan.findFirst({
          where: { familyMemberId: member.id, status: CarePlanStatus.ACTIVE, deletedAt: null },
          include: { tasks: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
        });

    const recurrenceGroupId =
      service.carePackType !== CarePackType.SINGLE_VISIT ? crypto.randomUUID() : null;

    // Calculate exact per-visit subtotal/tax in paise to avoid rounding drift
    const totalSubtotalPaise = Math.round(Number(service.basePrice) * 100);
    const taxRate = Number(service.taxRatePercent) / 100;
    const totalTaxPaise = Math.round(totalSubtotalPaise * taxRate);
    const count = input.visits.length;

    const createdBookings = await this.prisma.$transaction(async (tx) => {
      if (input.preferredAssociateId) {
        await tx.familyMember.update({
          where: { id: member.id },
          data: { preferredAssociateId: input.preferredAssociateId },
        });
      }

      const results = [];
      let allocatedSubPaise = 0;
      let allocatedTaxPaise = 0;

      for (let i = 0; i < count; i += 1) {
        const slot = input.visits[i]!;
        const isLast = i === count - 1;
        const subPaise = isLast
          ? totalSubtotalPaise - allocatedSubPaise
          : Math.floor(totalSubtotalPaise / count);
        const taxPaise = isLast
          ? totalTaxPaise - allocatedTaxPaise
          : Math.floor(totalTaxPaise / count);
        allocatedSubPaise += subPaise;
        allocatedTaxPaise += taxPaise;
        const totalPaise = subPaise + taxPaise;

        const bookingNumber = `CB-${new Date().toISOString().slice(0, 7).replace('-', '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

        const booking = await tx.booking.create({
          data: {
            bookingNumber,
            customerId: member.customerId,
            familyMemberId: member.id,
            addressId: address.id,
            careServiceId: service.id,
            carePlanId: carePlan?.id ?? null,
            recurrenceGroupId,
            carePackType: service.carePackType,
            packCycleMonth: input.packCycleMonth ?? null,
            status: BookingStatus.PENDING_PAYMENT,
            scheduledDate: new Date(slot.scheduledDate),
            slotWindow: slot.slotWindow,
            specialInstructions: input.specialInstructions ?? null,
            subtotalAmount: new Prisma.Decimal((subPaise / 100).toFixed(2)),
            taxAmount: new Prisma.Decimal((taxPaise / 100).toFixed(2)),
            totalAmount: new Prisma.Decimal((totalPaise / 100).toFixed(2)),
          },
        });

        await tx.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromStatus: null,
            toStatus: BookingStatus.PENDING_PAYMENT,
            changedById: auth.userId,
            reason: 'Booking created by customer',
          },
        });

        await tx.visit.create({
          data: {
            bookingId: booking.id,
            familyMemberId: member.id,
            status: VisitStatus.SCHEDULED,
            scheduledDate: new Date(slot.scheduledDate),
            slotWindow: slot.slotWindow,
            tasks: carePlan?.tasks.length
              ? {
                  create: carePlan.tasks.map((t, idx) => ({
                    carePlanTaskId: t.id,
                    title: t.title,
                    instructions: t.instructions,
                    sortOrder: t.sortOrder ?? idx,
                  })),
                }
              : undefined,
          },
        });

        results.push(booking);
      }

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'BOOKING_PACK_CREATED',
          entityType: 'Booking',
          entityId: results[0]!.id,
          metadata: {
            recurrenceGroupId,
            carePackType: service.carePackType,
            visitCount: results.length,
          },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return results;
    });

    return {
      recurrenceGroupId,
      carePackType: service.carePackType,
      packCycleMonth: input.packCycleMonth ?? null,
      bookings: createdBookings,
    };
  }

  async listBookings(auth: AuthContext, query: z.infer<typeof listBookingsQuerySchema>) {
    const where: Prisma.BookingWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.carePackType ? { carePackType: query.carePackType } : {}),
      ...(query.familyMemberId ? { familyMemberId: query.familyMemberId } : {}),
      ...(query.packCycleMonth ? { packCycleMonth: query.packCycleMonth } : {}),
    };

    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId) throw new ForbiddenError('Customer profile required');
      where.customerId = auth.customerProfileId;
    } else if (auth.role === UserRole.ASSOCIATE) {
      if (!auth.associateProfileId) throw new ForbiddenError('Associate profile required');
      where.assignments = {
        some: { associateId: auth.associateProfileId, isActive: true },
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: {
          familyMember: {
            select: { id: true, fullName: true, preferredAssociateId: true, mobilityLevel: true },
          },
          address: { select: { id: true, locality: true, pincode: true, city: true } },
          careService: { select: { id: true, name: true, durationMinutes: true, carePackType: true } },
          assignments: {
            where: { isActive: true },
            include: {
              associate: {
                include: { user: { select: { id: true, fullName: true, phone: true } } },
              },
            },
          },
          visit: { select: { id: true, status: true, checkedInAt: true, checkedOutAt: true, version: true } },
        },
        orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return buildPaginatedResponse(items, query.page, query.limit, total);
  }

  async getBookingById(auth: AuthContext, bookingId: string) {
    await this.idorGuards.assertBookingAccess(auth, bookingId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        familyMember: true,
        address: true,
        careService: true,
        carePlan: { include: { tasks: { orderBy: { sortOrder: 'asc' } } } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          include: {
            associate: {
              include: { user: { select: { id: true, fullName: true, phone: true } } },
            },
          },
        },
        visit: true,
      },
    });
    if (!booking) throw new NotFoundError('Booking not found');
    return booking;
  }

  /**
   * Smart Associate Matcher for Admin: surfaces FamilyMember's Preferred Associate first,
   * filters approved associates, scores by area match, and flags double-booking slot conflicts.
   */
  async getMatchingAssociates(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        familyMember: { select: { id: true, preferredAssociateId: true } },
        address: { select: { locality: true } },
      },
    });
    if (!booking) throw new NotFoundError('Booking not found');

    const [approvedAssociates, conflictingAssignments] = await Promise.all([
      this.prisma.associateProfile.findMany({
        where: {
          verificationStatus: AssociateVerificationStatus.APPROVED,
          deletedAt: null,
        },
        include: {
          user: { select: { id: true, fullName: true, phone: true } },
        },
      }),
      this.prisma.bookingAssignment.findMany({
        where: {
          isActive: true,
          bookingId: { not: booking.id },
          booking: {
            scheduledDate: booking.scheduledDate,
            slotWindow: booking.slotWindow,
            status: {
              in: [BookingStatus.ASSIGNED, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS],
            },
          },
        },
        select: { associateId: true },
      }),
    ]);

    const busyAssociateIds = new Set(conflictingAssignments.map((a) => a.associateId));
    const localityLower = booking.address.locality.toLowerCase();

    return approvedAssociates
      .map((assoc) => {
        const isPreferredAssociate = booking.familyMember.preferredAssociateId === assoc.id;
        const areas = Array.isArray(assoc.preferredAreas)
          ? assoc.preferredAreas.map((x) => String(x).toLowerCase())
          : [];
        const areaMatch = areas.some(
          (a) => a.includes(localityLower) || localityLower.includes(a)
        );
        const hasSlotConflict = busyAssociateIds.has(assoc.id);

        return {
          associateId: assoc.id,
          userId: assoc.userId,
          fullName: assoc.user.fullName,
          phone: assoc.user.phone,
          isAvailableForWork: assoc.isAvailableForWork,
          isPreferredAssociate,
          areaMatch,
          hasSlotConflict,
          ratingAverage: assoc.ratingAverage,
          completedVisitsCount: assoc.completedVisitsCount,
          preferredAreas: assoc.preferredAreas,
          languagesSpoken: assoc.languagesSpoken,
        };
      })
      .sort((a, b) => {
        if (a.isPreferredAssociate !== b.isPreferredAssociate) {
          return a.isPreferredAssociate ? -1 : 1;
        }
        if (a.hasSlotConflict !== b.hasSlotConflict) {
          return a.hasSlotConflict ? 1 : -1;
        }
        if (a.areaMatch !== b.areaMatch) {
          return a.areaMatch ? -1 : 1;
        }
        return Number(b.ratingAverage) - Number(a.ratingAverage);
      });
  }

  /**
   * Assigns an APPROVED associate to a booking with optimistic locking (`expectedVersion`)
   * and transactional double-booking prevention.
   */
  async assignAssociate(
    auth: AuthContext,
    bookingId: string,
    input: z.infer<typeof assignBookingBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { familyMember: { select: { preferredAssociateId: true } } },
      });
      if (!booking) throw new NotFoundError('Booking not found');

      assertValidBookingTransition(booking.status, BookingStatus.ASSIGNED);

      const associate = await tx.associateProfile.findUnique({
        where: { id: input.associateId },
      });
      if (
        !associate ||
        associate.deletedAt !== null ||
        associate.verificationStatus !== AssociateVerificationStatus.APPROVED
      ) {
        throw new ConflictError('Only APPROVED associates can be assigned to bookings');
      }
      if (!associate.isAvailableForWork) {
        throw new ConflictError('Associate is currently marked unavailable for work');
      }

      // Double-booking lock check within transaction
      const conflictingBooking = await tx.bookingAssignment.findFirst({
        where: {
          associateId: associate.id,
          isActive: true,
          bookingId: { not: booking.id },
          booking: {
            scheduledDate: booking.scheduledDate,
            slotWindow: booking.slotWindow,
            status: {
              in: [BookingStatus.ASSIGNED, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS],
            },
          },
        },
        select: { bookingId: true },
      });

      if (conflictingBooking) {
        throw new ConflictError(
          'Associate is already assigned to another visit in the same date and slot window'
        );
      }

      // Optimistic concurrency update
      const updatedCount = await tx.booking.updateMany({
        where: { id: booking.id, version: input.expectedVersion },
        data: {
          status: BookingStatus.ASSIGNED,
          version: { increment: 1 },
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictError(
          'Booking was modified concurrently (stale version). Refresh and retry.'
        );
      }

      await tx.bookingAssignment.updateMany({
        where: { bookingId: booking.id, isActive: true },
        data: { isActive: false, unassignedAt: new Date() },
      });

      const isPreferredMatch = booking.familyMember.preferredAssociateId === associate.id;
      await tx.bookingAssignment.create({
        data: {
          bookingId: booking.id,
          associateId: associate.id,
          assignedById: auth.userId,
          isPreferredMatch,
          isActive: true,
          assignmentNote: input.assignmentNote ?? null,
        },
      });

      await tx.visit.updateMany({
        where: { bookingId: booking.id },
        data: {
          associateId: associate.id,
          status: VisitStatus.ASSIGNED,
          version: { increment: 1 },
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: BookingStatus.ASSIGNED,
          changedById: auth.userId,
          reason: input.assignmentNote ?? 'Assigned by CareBridge Ops',
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'ADMIN_ASSIGN_BOOKING',
          entityType: 'Booking',
          entityId: booking.id,
          metadata: { associateId: associate.id, isPreferredMatch },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.booking.findUnique({
        where: { id: booking.id },
        include: {
          assignments: { where: { isActive: true } },
          visit: true,
        },
      });
    });
  }

  async respondAsAssociate(
    auth: AuthContext,
    bookingId: string,
    input: z.infer<typeof associateResponseBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (!auth.associateProfileId) {
      throw new ForbiddenError('Associate profile required');
    }

    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { assignments: { where: { isActive: true } } },
      });
      if (!booking) throw new NotFoundError('Booking not found');

      const activeAssignment = booking.assignments.find(
        (a) => a.associateId === auth.associateProfileId
      );
      if (!activeAssignment) {
        throw new ForbiddenError('Booking is not actively assigned to you');
      }

      const nextStatus =
        input.action === 'ACCEPT' ? BookingStatus.CONFIRMED : BookingStatus.REJECTED_BY_ASSOCIATE;
      assertValidBookingTransition(booking.status, nextStatus);

      const updatedCount = await tx.booking.updateMany({
        where: { id: booking.id, version: input.expectedVersion },
        data: { status: nextStatus, version: { increment: 1 } },
      });
      if (updatedCount.count === 0) {
        throw new ConflictError('Booking was modified concurrently (stale version)');
      }

      if (input.action === 'REJECT') {
        await tx.bookingAssignment.update({
          where: { id: activeAssignment.id },
          data: { isActive: false, unassignedAt: new Date() },
        });
        await tx.visit.updateMany({
          where: { bookingId: booking.id },
          data: { associateId: null, status: VisitStatus.SCHEDULED, version: { increment: 1 } },
        });
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: nextStatus,
          changedById: auth.userId,
          reason: input.reason ?? `Associate ${input.action.toLowerCase()}ed assignment`,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: `ASSOCIATE_${input.action}_BOOKING`,
          entityType: 'Booking',
          entityId: booking.id,
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.booking.findUnique({ where: { id: booking.id }, include: { visit: true } });
    });
  }

  async cancelBooking(
    auth: AuthContext,
    bookingId: string,
    input: z.infer<typeof cancelBookingBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    await this.idorGuards.assertBookingAccess(auth, bookingId);

    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new NotFoundError('Booking not found');

      const nextStatus =
        auth.role === UserRole.ADMIN
          ? BookingStatus.CANCELLED_BY_ADMIN
          : BookingStatus.CANCELLED_BY_CUSTOMER;

      assertValidBookingTransition(booking.status, nextStatus);

      const updatedCount = await tx.booking.updateMany({
        where: { id: booking.id, version: input.expectedVersion },
        data: {
          status: nextStatus,
          cancelledAt: new Date(),
          cancellationReason: input.reason,
          version: { increment: 1 },
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictError('Booking was modified concurrently (stale version)');
      }

      await tx.bookingAssignment.updateMany({
        where: { bookingId: booking.id, isActive: true },
        data: { isActive: false, unassignedAt: new Date() },
      });

      await tx.visit.updateMany({
        where: { bookingId: booking.id },
        data: { status: VisitStatus.CANCELLED, version: { increment: 1 } },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: nextStatus,
          changedById: auth.userId,
          reason: input.reason,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'BOOKING_CANCELLED',
          entityType: 'Booking',
          entityId: booking.id,
          metadata: { nextStatus, reason: input.reason },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.booking.findUnique({ where: { id: booking.id } });
    });
  }

  async markPaymentReceived(
    auth: AuthContext,
    bookingId: string,
    input: z.infer<typeof markPaymentReceivedBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    await this.idorGuards.assertBookingAccess(auth, bookingId);

    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new NotFoundError('Booking not found');

      assertValidBookingTransition(booking.status, BookingStatus.PENDING_REVIEW);

      const updatedCount = await tx.booking.updateMany({
        where: { id: booking.id, version: input.expectedVersion },
        data: {
          status: BookingStatus.PENDING_REVIEW,
          version: { increment: 1 },
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictError('Booking was modified concurrently (stale version)');
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: BookingStatus.PENDING_REVIEW,
          changedById: auth.userId,
          reason: input.paymentReference
            ? `Payment confirmed (${input.paymentReference})`
            : 'Payment confirmed',
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'BOOKING_PAYMENT_CONFIRMED',
          entityType: 'Booking',
          entityId: booking.id,
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.booking.findUnique({ where: { id: booking.id } });
    });
  }
}
