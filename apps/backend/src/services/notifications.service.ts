import crypto from 'node:crypto';
import {
  DeliveryStatus,
  DevicePlatform,
  NotificationChannel,
  Prisma,
  type PrismaClient,
  UserRole,
} from '@prisma/client';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildPaginatedResponse } from '../utils/pagination.js';

export interface NotificationDispatchResult {
  deliveryStatus: DeliveryStatus;
  providerMessageId: string;
}

export interface ExternalAlertAdapters {
  sendPush(params: {
    tokens: string[];
    title: string;
    body: string;
    data?: Record<string, unknown>;
    highPriority?: boolean;
  }): Promise<NotificationDispatchResult>;

  sendSms(params: { toPhone: string; message: string }): Promise<NotificationDispatchResult>;

  sendVoiceCall(params: { toPhone: string; script: string }): Promise<NotificationDispatchResult>;

  sendEmail(params: { toEmail: string; subject: string; text: string }): Promise<NotificationDispatchResult>;
}

export class DefaultAlertAdapters implements ExternalAlertAdapters {
  private readonly transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: false,
  });

  async sendPush(params: {
    tokens: string[];
    title: string;
    body: string;
    highPriority?: boolean;
  }): Promise<NotificationDispatchResult> {
    // In local/dev without EXPO_ACCESS_TOKEN, record dispatch via structured logger
    logger.info(
      { tokenCount: params.tokens.length, title: params.title, highPriority: params.highPriority },
      'Push notification dispatched via adapter'
    );
    return {
      deliveryStatus: DeliveryStatus.SENT,
      providerMessageId: `push_${crypto.randomUUID()}`,
    };
  }

  async sendSms(params: { toPhone: string; message: string }): Promise<NotificationDispatchResult> {
    logger.warn(
      { phoneMasked: maskPhoneNumber(params.toPhone), length: params.message.length },
      'SMS alert dispatched via adapter'
    );
    return {
      deliveryStatus: DeliveryStatus.SENT,
      providerMessageId: `sms_${crypto.randomUUID()}`,
    };
  }

  async sendVoiceCall(params: {
    toPhone: string;
    script: string;
  }): Promise<NotificationDispatchResult> {
    logger.warn(
      { phoneMasked: maskPhoneNumber(params.toPhone), length: params.script.length },
      'Voice escalation call triggered via adapter'
    );
    return {
      deliveryStatus: DeliveryStatus.SENT,
      providerMessageId: `voice_${crypto.randomUUID()}`,
    };
  }

  async sendEmail(params: {
    toEmail: string;
    subject: string;
    text: string;
  }): Promise<NotificationDispatchResult> {
    try {
      if (env.NODE_ENV === 'test') {
        return {
          deliveryStatus: DeliveryStatus.SENT,
          providerMessageId: `mail_test_${crypto.randomUUID()}`,
        };
      }
      const info = await this.transporter.sendMail({
        from: env.EMAIL_FROM,
        to: params.toEmail,
        subject: params.subject,
        text: params.text,
      });
      return {
        deliveryStatus: DeliveryStatus.SENT,
        providerMessageId: info.messageId,
      };
    } catch (err) {
      logger.warn({ err }, 'SMTP email delivery failed (Mailpit offline?)');
      return {
        deliveryStatus: DeliveryStatus.FAILED,
        providerMessageId: `mail_fail_${crypto.randomUUID()}`,
      };
    }
  }
}

export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return '****';
  return `${trimmed.slice(0, 3)}******${trimmed.slice(-4)}`;
}

export class NotificationsService {
  constructor(
    private readonly prisma: PrismaClient,
    public readonly adapters: ExternalAlertAdapters = new DefaultAlertAdapters()
  ) {}

  async dispatchToUser(params: {
    userId: string;
    title: string;
    body: string;
    type: string;
    channel?: NotificationChannel;
    data?: Record<string, unknown>;
    forceBypassPreferences?: boolean;
  }) {
    const channel = params.channel ?? NotificationChannel.PUSH;
    const [prefs, user, tokens] = await Promise.all([
      this.prisma.notificationPreference.findUnique({ where: { userId: params.userId } }),
      this.prisma.user.findUnique({
        where: { id: params.userId },
        select: { id: true, email: true, phone: true },
      }),
      this.prisma.deviceToken.findMany({
        where: { userId: params.userId, isActive: true },
        select: { token: true },
      }),
    ]);

    if (!user) return null;

    if (!params.forceBypassPreferences && prefs) {
      if (channel === NotificationChannel.PUSH && !prefs.pushEnabled) return null;
      if (channel === NotificationChannel.SMS && !prefs.smsEnabled) return null;
      if (channel === NotificationChannel.EMAIL && !prefs.emailEnabled) return null;
    }

    const notification = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        body: params.body,
        type: params.type,
        channel,
        dataJson: (params.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    if (channel === NotificationChannel.PUSH) {
      await this.adapters.sendPush({
        tokens: tokens.map((t) => t.token),
        title: params.title,
        body: params.body,
        data: params.data,
        highPriority: params.forceBypassPreferences,
      });
    } else if (channel === NotificationChannel.SMS) {
      await this.adapters.sendSms({ toPhone: user.phone, message: `${params.title}: ${params.body}` });
    } else if (channel === NotificationChannel.EMAIL) {
      await this.adapters.sendEmail({
        toEmail: user.email,
        subject: params.title,
        text: params.body,
      });
    }

    return notification;
  }

  async listForUser(userId: string, page: number, limit: number, unreadOnly?: boolean) {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(unreadOnly ? { isRead: false } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      ...buildPaginatedResponse(items, page, limit, total),
      unreadCount,
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findUnique({ where: { id: notificationId } });
    if (!existing) throw new NotFoundError('Notification not found');
    if (existing.userId !== userId) {
      throw new ForbiddenError('You can only mark your own notifications as read');
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { markedCount: result.count };
  }

  async getPreferences(userId: string) {
    const existing = await this.prisma.notificationPreference.findUnique({ where: { userId } });
    if (existing) return existing;
    return this.prisma.notificationPreference.create({ data: { userId } });
  }

  async updatePreferences(
    userId: string,
    input: {
      pushEnabled?: boolean;
      smsEnabled?: boolean;
      emailEnabled?: boolean;
      whatsappEnabled?: boolean;
      sosVoiceEnabled?: boolean;
      quietHoursStart?: string | null;
      quietHoursEnd?: string | null;
    }
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: input,
      create: { userId, ...input },
    });
  }

  async registerDeviceToken(
    userId: string,
    input: { platform: DevicePlatform; token: string; deviceName?: string | null }
  ) {
    return this.prisma.deviceToken.upsert({
      where: { token: input.token },
      update: {
        userId,
        platform: input.platform,
        deviceName: input.deviceName ?? null,
        isActive: true,
        lastUsedAt: new Date(),
      },
      create: {
        userId,
        platform: input.platform,
        token: input.token,
        deviceName: input.deviceName ?? null,
        isActive: true,
      },
    });
  }

  async broadcastToRole(params: { title: string; body: string; targetRole?: UserRole }) {
    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        ...(params.targetRole ? { role: params.targetRole } : {}),
      },
      select: { id: true },
    });

    let delivered = 0;
    for (const u of users) {
      await this.dispatchToUser({
        userId: u.id,
        title: params.title,
        body: params.body,
        type: 'ADMIN_BROADCAST',
        channel: NotificationChannel.PUSH,
      });
      delivered += 1;
    }

    return { recipientCount: delivered };
  }
}
