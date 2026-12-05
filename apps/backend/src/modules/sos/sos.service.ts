import {
  AccountStatus,
  DeliveryStatus,
  NotificationChannel,
  Prisma,
  type PrismaClient,
  SosSeverity,
  SosStatus,
  UserRole,
  VisitLocationEventType,
} from '@prisma/client';
import { env } from '../../config/env.js';
import type { IdorGuardService } from '../../middleware/idorGuards.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import { maskPhoneNumber, type NotificationsService } from '../../services/notifications.service.js';
import type { AuthContext } from '../../types/express.d.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { haversineDistanceMeters } from '../../utils/geo.js';
import { buildPaginatedResponse } from '../../utils/pagination.js';

export interface TriggerSosInput {
  familyMemberId: string;
  visitId?: string | null;
  severity: SosSeverity;
  reason: string;
  latitude?: number;
  longitude?: number;
}

export class SosService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService,
    private readonly idorGuards: IdorGuardService,
    private readonly notifications: NotificationsService
  ) {}

  async triggerSos(
    auth: AuthContext,
    input: TriggerSosInput,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    const member = await this.idorGuards.assertFamilyMemberAccess(auth, input.familyMemberId, 'READ');

    const [customerProfile, admins, visit] = await Promise.all([
      this.prisma.customerProfile.findUnique({
        where: { id: member.customerId },
        include: { user: { select: { id: true, fullName: true, phone: true, email: true } } },
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.ADMIN, status: AccountStatus.ACTIVE, deletedAt: null },
        select: { id: true, fullName: true, phone: true },
      }),
      input.visitId
        ? this.prisma.visit.findUnique({
            where: { id: input.visitId },
            include: { booking: { include: { address: true } } },
          })
        : Promise.resolve(null),
    ]);

    if (input.visitId && (!visit || visit.familyMemberId !== member.id)) {
      throw new ValidationError('visitId does not belong to the specified family member');
    }

    const sosEvent = await this.prisma.sosEvent.create({
      data: {
        visitId: input.visitId ?? null,
        familyMemberId: member.id,
        triggeredById: auth.userId,
        severity: input.severity,
        status: SosStatus.TRIGGERED,
        reason: input.reason,
        latitude:
          input.latitude !== undefined ? new Prisma.Decimal(input.latitude.toFixed(7)) : null,
        longitude:
          input.longitude !== undefined ? new Prisma.Decimal(input.longitude.toFixed(7)) : null,
      },
    });

    if (visit && input.latitude !== undefined && input.longitude !== undefined) {
      const distanceM = haversineDistanceMeters(
        input.latitude,
        input.longitude,
        Number(visit.booking.address.latitude),
        Number(visit.booking.address.longitude)
      );
      await this.prisma.visitLocation.create({
        data: {
          visitId: visit.id,
          eventType: VisitLocationEventType.SOS_PING,
          latitude: new Prisma.Decimal(input.latitude.toFixed(7)),
          longitude: new Prisma.Decimal(input.longitude.toFixed(7)),
          distanceFromHomeM: new Prisma.Decimal(distanceM.toFixed(2)),
          isWithinGeofence: distanceM <= env.VISIT_GEOFENCE_RADIUS_METERS,
        },
      });
    }

    const sosNotificationsData: Array<{
      sosEventId: string;
      channel: NotificationChannel;
      targetRole: string;
      recipientName: string;
      recipientMasked: string;
      deliveryStatus: DeliveryStatus;
      providerMessageId: string;
    }> = [];

    const smsBody = `CAREBRIDGE SOS (${input.severity}): ${member.fullName} — ${input.reason}. Please check immediately or call 112.`;

    // 1. Local On-Ground Emergency Contact (SMS + Voice)
    const localSms = await this.notifications.adapters.sendSms({
      toPhone: member.localEmergencyContactPhone,
      message: smsBody,
    });
    sosNotificationsData.push({
      sosEventId: sosEvent.id,
      channel: NotificationChannel.SMS,
      targetRole: 'LOCAL_EMERGENCY_CONTACT',
      recipientName: member.localEmergencyContactName,
      recipientMasked: maskPhoneNumber(member.localEmergencyContactPhone),
      deliveryStatus: localSms.deliveryStatus,
      providerMessageId: localSms.providerMessageId,
    });

    const localVoice = await this.notifications.adapters.sendVoiceCall({
      toPhone: member.localEmergencyContactPhone,
      script: smsBody,
    });
    sosNotificationsData.push({
      sosEventId: sosEvent.id,
      channel: NotificationChannel.VOICE,
      targetRole: 'LOCAL_EMERGENCY_CONTACT',
      recipientName: member.localEmergencyContactName,
      recipientMasked: maskPhoneNumber(member.localEmergencyContactPhone),
      deliveryStatus: localVoice.deliveryStatus,
      providerMessageId: localVoice.providerMessageId,
    });

    // 2. Paying Family Customer (High-Priority Push + SMS)
    if (customerProfile?.user) {
      await this.notifications.dispatchToUser({
        userId: customerProfile.user.id,
        title: `URGENT SOS ALERT — ${member.fullName}`,
        body: input.reason,
        type: 'SOS_TRIGGERED',
        channel: NotificationChannel.PUSH,
        data: { sosEventId: sosEvent.id, familyMemberId: member.id, severity: input.severity },
        forceBypassPreferences: true,
      });
      sosNotificationsData.push({
        sosEventId: sosEvent.id,
        channel: NotificationChannel.PUSH,
        targetRole: 'CUSTOMER',
        recipientName: customerProfile.user.fullName,
        recipientMasked: maskPhoneNumber(customerProfile.user.phone),
        deliveryStatus: DeliveryStatus.SENT,
        providerMessageId: `push_sos_${sosEvent.id}`,
      });

      const custSms = await this.notifications.adapters.sendSms({
        toPhone: customerProfile.user.phone,
        message: smsBody,
      });
      sosNotificationsData.push({
        sosEventId: sosEvent.id,
        channel: NotificationChannel.SMS,
        targetRole: 'CUSTOMER',
        recipientName: customerProfile.user.fullName,
        recipientMasked: maskPhoneNumber(customerProfile.user.phone),
        deliveryStatus: custSms.deliveryStatus,
        providerMessageId: custSms.providerMessageId,
      });
    }

    // 3. CareBridge Pune Ops Admins (Push + Ops Hotline SMS)
    for (const admin of admins) {
      await this.notifications.dispatchToUser({
        userId: admin.id,
        title: `OPS SOS (${input.severity}) — ${member.fullName}`,
        body: input.reason,
        type: 'SOS_OPS_ESCALATION',
        channel: NotificationChannel.PUSH,
        data: { sosEventId: sosEvent.id, familyMemberId: member.id },
        forceBypassPreferences: true,
      });
      sosNotificationsData.push({
        sosEventId: sosEvent.id,
        channel: NotificationChannel.PUSH,
        targetRole: 'ADMIN_OPS',
        recipientName: admin.fullName,
        recipientMasked: maskPhoneNumber(admin.phone),
        deliveryStatus: DeliveryStatus.SENT,
        providerMessageId: `ops_push_${admin.id.slice(0, 8)}`,
      });
    }

    const opsSms = await this.notifications.adapters.sendSms({
      toPhone: env.OPS_ESCALATION_PHONE,
      message: smsBody,
    });
    sosNotificationsData.push({
      sosEventId: sosEvent.id,
      channel: NotificationChannel.SMS,
      targetRole: 'ADMIN_OPS_HOTLINE',
      recipientName: 'CareBridge Pune Ops Hotline',
      recipientMasked: maskPhoneNumber(env.OPS_ESCALATION_PHONE),
      deliveryStatus: opsSms.deliveryStatus,
      providerMessageId: opsSms.providerMessageId,
    });

    await this.prisma.sosNotification.createMany({ data: sosNotificationsData });

    const escalatedEvent = await this.prisma.sosEvent.update({
      where: { id: sosEvent.id },
      data: { status: SosStatus.OPS_ESCALATED },
      include: { notifications: true, acknowledgements: true },
    });

    await this.auditLog.record({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'SOS_TRIGGERED_AND_ESCALATED',
      entityType: 'SosEvent',
      entityId: escalatedEvent.id,
      metadata: {
        familyMemberId: member.id,
        severity: input.severity,
        dispatchedCount: sosNotificationsData.length,
      },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    return {
      sosEvent: escalatedEvent,
      emergencyFallbackGuidance: {
        dialNumber: '112',
        localEmergencyContactName: member.localEmergencyContactName,
        localEmergencyContactPhoneMasked: maskPhoneNumber(member.localEmergencyContactPhone),
        message:
          'If offline or in an immediate life-threatening emergency, call 112 and your local emergency contact directly.',
      },
    };
  }

  async listSosEvents(
    auth: AuthContext,
    query: { page: number; limit: number; status?: SosStatus; severity?: SosSeverity }
  ) {
    const where: Prisma.SosEventWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.severity ? { severity: query.severity } : {}),
    };

    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId) throw new ForbiddenError('Customer profile required');
      where.familyMember = { customerId: auth.customerProfileId };
    } else if (auth.role === UserRole.ASSOCIATE) {
      where.triggeredById = auth.userId;
    }

    const [items, total] = await Promise.all([
      this.prisma.sosEvent.findMany({
        where,
        include: {
          familyMember: {
            select: {
              id: true,
              fullName: true,
              localEmergencyContactName: true,
              localEmergencyContactPhone: true,
            },
          },
          notifications: true,
          acknowledgements: true,
        },
        orderBy: { triggeredAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.sosEvent.count({ where }),
    ]);

    return buildPaginatedResponse(items, query.page, query.limit, total);
  }

  async getSosEventById(auth: AuthContext, sosId: string) {
    const event = await this.prisma.sosEvent.findUnique({
      where: { id: sosId },
      include: {
        familyMember: true,
        visit: true,
        notifications: true,
        acknowledgements: {
          include: { acknowledgedBy: { select: { id: true, fullName: true, role: true } } },
        },
      },
    });
    if (!event) throw new NotFoundError('SOS event not found');
    await this.idorGuards.assertFamilyMemberAccess(auth, event.familyMemberId, 'READ');
    return event;
  }

  async acknowledgeSos(
    auth: AuthContext,
    sosId: string,
    note: string | undefined,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    const event = await this.prisma.sosEvent.findUnique({ where: { id: sosId } });
    if (!event) throw new NotFoundError('SOS event not found');
    await this.idorGuards.assertFamilyMemberAccess(auth, event.familyMemberId, 'READ');

    const ack = await this.prisma.sosAcknowledgement.create({
      data: {
        sosEventId: sosId,
        acknowledgedById: auth.userId,
        actorRole: auth.role,
        note: note ?? null,
      },
    });

    await this.auditLog.record({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'SOS_ACKNOWLEDGED',
      entityType: 'SosEvent',
      entityId: sosId,
      metadata: { note },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    return ack;
  }

  async resolveSos(
    auth: AuthContext,
    sosId: string,
    input: { status: 'RESOLVED' | 'FALSE_ALARM'; resolutionNotes: string },
    meta: { ipAddress?: string; requestId?: string }
  ) {
    const event = await this.prisma.sosEvent.findUnique({ where: { id: sosId } });
    if (!event) throw new NotFoundError('SOS event not found');
    if (event.status === SosStatus.RESOLVED || event.status === SosStatus.FALSE_ALARM) {
      throw new ConflictError(`SOS event is already closed with status ${event.status}`);
    }

    const updated = await this.prisma.sosEvent.update({
      where: { id: sosId },
      data: {
        status: input.status as SosStatus,
        resolvedAt: new Date(),
        resolvedById: auth.userId,
        resolutionNotes: input.resolutionNotes,
      },
      include: { notifications: true, acknowledgements: true },
    });

    await this.auditLog.record({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'SOS_RESOLVED',
      entityType: 'SosEvent',
      entityId: sosId,
      metadata: { status: input.status },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    return updated;
  }
}
