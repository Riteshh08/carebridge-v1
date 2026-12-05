import { BookingStatus, type PrismaClient, UserRole } from '@prisma/client';
import type { AuthContext } from '../types/express.d.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

const ACTIVE_ASSIGNMENT_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.ASSIGNED,
  BookingStatus.CONFIRMED,
  BookingStatus.IN_PROGRESS,
];

/**
 * Enforces object-level authorization (IDOR prevention) across Customer, Associate, and Admin roles.
 */
export class IdorGuardService {
  constructor(private readonly prisma: PrismaClient) {}

  async assertFamilyMemberAccess(auth: AuthContext, familyMemberId: string, mode: 'READ' | 'WRITE') {
    const member = await this.prisma.familyMember.findUnique({
      where: { id: familyMemberId },
      include: {
        addresses: { where: { deletedAt: null } },
      },
    });

    if (!member || member.deletedAt !== null) {
      throw new NotFoundError('Family member not found');
    }

    if (auth.role === UserRole.ADMIN) {
      return member;
    }

    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId || member.customerId !== auth.customerProfileId) {
        throw new ForbiddenError('You can only access your own family members');
      }
      return member;
    }

    if (auth.role === UserRole.ASSOCIATE) {
      if (mode === 'WRITE') {
        throw new ForbiddenError('Associates cannot modify family member profiles');
      }
      if (!auth.associateProfileId) {
        throw new ForbiddenError('Associate profile not found');
      }

      const activeAssignment = await this.prisma.bookingAssignment.findFirst({
        where: {
          associateId: auth.associateProfileId,
          isActive: true,
          booking: {
            familyMemberId,
            status: { in: ACTIVE_ASSIGNMENT_BOOKING_STATUSES },
          },
        },
        select: { id: true },
      });

      if (!activeAssignment) {
        throw new ForbiddenError(
          'Associate can only view family member & address details for actively assigned bookings'
        );
      }

      return member;
    }

    throw new ForbiddenError('Access denied');
  }

  async assertBookingAccess(auth: AuthContext, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        assignments: { where: { isActive: true } },
      },
    });

    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (auth.role === UserRole.ADMIN) {
      return booking;
    }

    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId || booking.customerId !== auth.customerProfileId) {
        throw new ForbiddenError('You can only access your own bookings');
      }
      return booking;
    }

    if (auth.role === UserRole.ASSOCIATE) {
      const assignedToMe = booking.assignments.some(
        (a) => a.associateId === auth.associateProfileId && a.isActive
      );
      if (!assignedToMe) {
        throw new ForbiddenError('You can only view bookings actively assigned to you');
      }
      return booking;
    }

    throw new ForbiddenError('Access denied');
  }

  async assertVisitAccess(auth: AuthContext, visitId: string, mode: 'READ' | 'WRITE') {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        booking: { select: { customerId: true } },
      },
    });

    if (!visit) {
      throw new NotFoundError('Visit not found');
    }

    if (auth.role === UserRole.ADMIN) {
      return visit;
    }

    if (auth.role === UserRole.CUSTOMER) {
      if (mode === 'WRITE') {
        throw new ForbiddenError('Customers cannot modify clinical visit records');
      }
      if (!auth.customerProfileId || visit.booking.customerId !== auth.customerProfileId) {
        throw new ForbiddenError('You can only view visit reports for your own bookings');
      }
      return visit;
    }

    if (auth.role === UserRole.ASSOCIATE) {
      if (!auth.associateProfileId || visit.associateId !== auth.associateProfileId) {
        throw new ForbiddenError('Associate can only access or modify visits assigned to them');
      }
      return visit;
    }

    throw new ForbiddenError('Access denied');
  }

  async assertPaymentOrInvoiceAccess(
    auth: AuthContext,
    resource: { customerId: string }
  ): Promise<void> {
    if (auth.role === UserRole.ADMIN) {
      return;
    }
    if (auth.role === UserRole.CUSTOMER && auth.customerProfileId === resource.customerId) {
      return;
    }
    throw new ForbiddenError('You can only access your own payments and invoices');
  }
}
