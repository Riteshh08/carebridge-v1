import {
  AssociateVerificationStatus,
  BookingStatus,
  PaymentStatus,
  type PrismaClient,
  SosStatus,
  UserRole,
} from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

export function createAdminRouter(params: {
  prisma: PrismaClient;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const { prisma, authenticate, requireRole } = params;

  router.get(
    '/admin/overview',
    authenticate,
    requireRole(UserRole.ADMIN),
    asyncHandler(async (_req, res) => {
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfToday = new Date(startOfToday.getTime() + 86400 * 1000);
      const nextWeek = new Date(startOfToday.getTime() + 7 * 86400 * 1000);
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      const [
        activeFamilies,
        verifiedAssociates,
        upcomingVisitsThisWeek,
        pendingAssignments,
        openSosAlerts,
        pendingAiSummaries,
        monthlyPayments,
        todaysVisits,
        recentAuditLogs,
      ] = await Promise.all([
        prisma.familyMember.count({ where: { deletedAt: null } }),
        prisma.associateProfile.count({
          where: { verificationStatus: AssociateVerificationStatus.APPROVED, deletedAt: null },
        }),
        prisma.visit.count({
          where: { scheduledDate: { gte: startOfToday, lt: nextWeek } },
        }),
        prisma.booking.count({
          where: {
            status: { in: [BookingStatus.PENDING_REVIEW, BookingStatus.REJECTED_BY_ASSOCIATE] },
          },
        }),
        prisma.sosEvent.count({
          where: {
            status: {
              notIn: [SosStatus.RESOLVED, SosStatus.FALSE_ALARM],
            },
          },
        }),
        prisma.aiSummary.count({
          where: { isPublishedToFamily: false },
        }),
        prisma.payment.findMany({
          where: { status: PaymentStatus.CAPTURED, paidAt: { gte: startOfMonth } },
          select: { amount: true },
        }),
        prisma.visit.findMany({
          where: { scheduledDate: { gte: startOfToday, lt: endOfToday } },
          include: {
            familyMember: { select: { id: true, fullName: true } },
            associate: { include: { user: { select: { fullName: true } } } },
            booking: { select: { bookingNumber: true, status: true } },
          },
          orderBy: { scheduledDate: 'asc' },
          take: 20,
        }),
        prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
      ]);

      const monthlyRevenueInr = monthlyPayments.reduce(
        (sum, p) => sum + Number(p.amount),
        0
      );

      sendSuccess(res, {
        kpis: {
          activeFamilies,
          verifiedAssociates,
          upcomingVisitsThisWeek,
          pendingAssignments,
          openSosAlerts,
          pendingAiSummaries,
          monthlyRevenueInr: Number(monthlyRevenueInr.toFixed(2)),
        },
        todaysVisits,
        recentAuditLogs,
      });
    })
  );

  return router;
}
