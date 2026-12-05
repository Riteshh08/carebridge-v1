import crypto from 'node:crypto';
import {
  BookingStatus,
  NotificationChannel,
  PaymentStatus,
  Prisma,
  type PrismaClient,
  RefundStatus,
  UserRole,
} from '@prisma/client';
import { env } from '../../config/env.js';
import type { IdorGuardService } from '../../middleware/idorGuards.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import type { NotificationsService } from '../../services/notifications.service.js';
import type { AuthContext } from '../../types/express.d.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../utils/errors.js';
import { buildPaginatedResponse } from '../../utils/pagination.js';

export interface RazorpayGatewayAdapter {
  createOrder(params: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<{ orderId: string }>;
}

export class DefaultRazorpayAdapter implements RazorpayGatewayAdapter {
  async createOrder(params: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
  }): Promise<{ orderId: string }> {
    if (env.RAZORPAY_MODE === 'sandbox' || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return { orderId: `order_sbx_${crypto.randomBytes(8).toString('hex')}` };
    }

    const authHeader = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString(
      'base64'
    );
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt,
      }),
    });

    if (!res.ok) {
      throw new Error(`Razorpay order creation failed (${res.status})`);
    }
    const json = (await res.json()) as { id: string };
    return { orderId: json.id };
  }
}

export class PaymentsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService,
    private readonly idorGuards: IdorGuardService,
    private readonly notifications: NotificationsService,
    private readonly gateway: RazorpayGatewayAdapter = new DefaultRazorpayAdapter()
  ) {}

  async createOrder(
    auth: AuthContext,
    input: {
      bookingId?: string;
      recurrenceGroupId?: string;
      idempotencyKey: string;
    },
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (!auth.customerProfileId) {
      throw new ForbiddenError('Only customers can initiate payments');
    }

    if (!input.bookingId && !input.recurrenceGroupId) {
      throw new ValidationError('Either bookingId or recurrenceGroupId is required');
    }

    const existingPayment = await this.prisma.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { invoice: true },
    });
    if (existingPayment) {
      if (existingPayment.customerId !== auth.customerProfileId) {
        throw new ForbiddenError('Idempotency key belongs to a different customer');
      }
      return {
        payment: existingPayment,
        checkoutConfig: {
          keyId: env.RAZORPAY_KEY_ID,
          orderId: existingPayment.gatewayOrderId,
          amountPaise: Math.round(Number(existingPayment.amount) * 100),
          currency: 'INR',
          mode: env.RAZORPAY_MODE,
        },
      };
    }

    const bookings = await this.prisma.booking.findMany({
      where: input.recurrenceGroupId
        ? { recurrenceGroupId: input.recurrenceGroupId, customerId: auth.customerProfileId }
        : { id: input.bookingId, customerId: auth.customerProfileId },
    });

    if (bookings.length === 0) {
      throw new NotFoundError('No eligible bookings found for payment');
    }

    const unpaidBookings = bookings.filter((b) => b.status === BookingStatus.PENDING_PAYMENT);
    if (unpaidBookings.length === 0) {
      throw new ConflictError('Bookings are no longer in PENDING_PAYMENT state');
    }

    const totalPaise = unpaidBookings.reduce(
      (sum, b) => sum + Math.round(Number(b.totalAmount) * 100),
      0
    );

    const { orderId } = await this.gateway.createOrder({
      amountPaise: totalPaise,
      currency: 'INR',
      receipt: input.recurrenceGroupId ?? unpaidBookings[0]!.bookingNumber,
    });

    const payment = await this.prisma.payment.create({
      data: {
        customerId: auth.customerProfileId,
        bookingId: unpaidBookings.length === 1 ? unpaidBookings[0]!.id : null,
        recurrenceGroupId: input.recurrenceGroupId ?? null,
        idempotencyKey: input.idempotencyKey,
        gatewayProvider: 'RAZORPAY',
        gatewayOrderId: orderId,
        amount: new Prisma.Decimal((totalPaise / 100).toFixed(2)),
        currency: 'INR',
        status: PaymentStatus.CREATED,
      },
    });

    await this.auditLog.record({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'PAYMENT_ORDER_CREATED',
      entityType: 'Payment',
      entityId: payment.id,
      metadata: { gatewayOrderId: orderId, amountPaise: totalPaise },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    return {
      payment,
      checkoutConfig: {
        keyId: env.RAZORPAY_KEY_ID,
        orderId: payment.gatewayOrderId,
        amountPaise: totalPaise,
        currency: 'INR',
        mode: env.RAZORPAY_MODE,
      },
    };
  }

  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
    if (!signatureHeader || signatureHeader.trim().length === 0) {
      return false;
    }
    const expectedHex = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signatureHeader.trim(), 'utf8');
    const expBuf = Buffer.from(expectedHex, 'utf8');
    if (sigBuf.length !== expBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  async handleRazorpayWebhook(params: {
    rawBody: Buffer | string;
    signature: string | undefined;
    payload: {
      event: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
          };
        };
      };
    };
    requestId?: string;
    ipAddress?: string;
  }) {
    if (!this.verifyWebhookSignature(params.rawBody, params.signature)) {
      throw new UnauthorizedError('Invalid Razorpay webhook signature');
    }

    const paymentEntity = params.payload.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const gatewayPaymentId = paymentEntity?.id ?? `pay_wh_${crypto.randomUUID().slice(0, 12)}`;

    if (!orderId) {
      return { ignored: true, reason: 'No order_id in webhook payload' };
    }

    if (params.payload.event === 'payment.captured') {
      return this.captureOrderInternal({
        gatewayOrderId: orderId,
        gatewayPaymentId,
        rawWebhookPayload: params.payload,
        actorUserId: null,
        requestId: params.requestId,
        ipAddress: params.ipAddress,
      });
    }

    if (params.payload.event === 'payment.failed') {
      await this.prisma.payment.updateMany({
        where: { gatewayOrderId: orderId, status: { not: PaymentStatus.CAPTURED } },
        data: {
          status: PaymentStatus.FAILED,
          rawWebhookPayloadJson: params.payload as unknown as Prisma.InputJsonValue,
        },
      });
      return { handled: true, status: PaymentStatus.FAILED };
    }

    return { ignored: true, event: params.payload.event };
  }

  async sandboxCapture(
    auth: AuthContext,
    paymentId: string,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (env.RAZORPAY_MODE !== 'sandbox') {
      throw new ForbiddenError('Sandbox capture is disabled outside sandbox mode');
    }

    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundError('Payment not found');
    await this.idorGuards.assertPaymentOrInvoiceAccess(auth, payment);

    return this.captureOrderInternal({
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: `pay_sbx_${crypto.randomBytes(6).toString('hex')}`,
      rawWebhookPayload: { sandboxCapture: true, triggeredBy: auth.userId },
      actorUserId: auth.userId,
      actorRole: auth.role,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
    });
  }

  private async captureOrderInternal(params: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    rawWebhookPayload: unknown;
    actorUserId: string | null;
    actorRole?: UserRole;
    requestId?: string;
    ipAddress?: string;
  }) {
    const payment = await this.prisma.payment.findUnique({
      where: { gatewayOrderId: params.gatewayOrderId },
      include: { invoice: true, customer: { select: { userId: true, billingGstin: true } } },
    });

    if (!payment) {
      throw new NotFoundError(`Payment for order ${params.gatewayOrderId} not found`);
    }

    if (payment.status === PaymentStatus.CAPTURED) {
      return { alreadyProcessed: true, payment, invoice: payment.invoice };
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CAPTURED,
          gatewayPaymentId: params.gatewayPaymentId,
          paidAt: new Date(),
          rawWebhookPayloadJson: params.rawWebhookPayload as Prisma.InputJsonValue,
        },
      });

      const linkedBookings = await tx.booking.findMany({
        where: payment.recurrenceGroupId
          ? { recurrenceGroupId: payment.recurrenceGroupId, status: BookingStatus.PENDING_PAYMENT }
          : payment.bookingId
            ? { id: payment.bookingId, status: BookingStatus.PENDING_PAYMENT }
            : { id: '__none__' },
      });

      for (const b of linkedBookings) {
        await tx.booking.update({
          where: { id: b.id },
          data: { status: BookingStatus.PENDING_REVIEW, version: { increment: 1 } },
        });
        await tx.bookingStatusHistory.create({
          data: {
            bookingId: b.id,
            fromStatus: BookingStatus.PENDING_PAYMENT,
            toStatus: BookingStatus.PENDING_REVIEW,
            changedById: params.actorUserId,
            reason: `Payment captured (${params.gatewayPaymentId})`,
          },
        });
      }

      // Compute exact GST breakdown from linked bookings or total amount
      const totalPaise = Math.round(Number(payment.amount) * 100);
      const subtotalPaise =
        linkedBookings.length > 0
          ? linkedBookings.reduce((s, b) => s + Math.round(Number(b.subtotalAmount) * 100), 0)
          : Math.round(totalPaise / (1 + env.GST_RATE_PERCENT / 100));
      const taxPaise = totalPaise - subtotalPaise;
      const cgstPaise = Math.floor(taxPaise / 2);
      const sgstPaise = taxPaise - cgstPaise;

      const invoiceNumber = `INV-CB-${new Date().getFullYear()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          paymentId: updatedPayment.id,
          customerId: payment.customerId,
          subtotalAmount: new Prisma.Decimal((subtotalPaise / 100).toFixed(2)),
          cgstAmount: new Prisma.Decimal((cgstPaise / 100).toFixed(2)),
          sgstAmount: new Prisma.Decimal((sgstPaise / 100).toFixed(2)),
          taxAmount: new Prisma.Decimal((taxPaise / 100).toFixed(2)),
          totalAmount: new Prisma.Decimal((totalPaise / 100).toFixed(2)),
          sacCode: '999319',
          customerGstin: payment.customer.billingGstin ?? null,
          carebridgeGstin: env.CAREBRIDGE_GSTIN,
          pdfStorageKey: `invoices/${payment.customerId}/${invoiceNumber}.pdf`,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: params.actorUserId,
          actorRole: params.actorRole ?? null,
          action: 'PAYMENT_CAPTURED_AND_INVOICED',
          entityType: 'Payment',
          entityId: updatedPayment.id,
          metadata: {
            invoiceNumber: invoice.invoiceNumber,
            bookingsTransitioned: linkedBookings.length,
          },
          ipAddress: params.ipAddress,
          requestId: params.requestId,
        },
        tx
      );

      return { alreadyProcessed: false, payment: updatedPayment, invoice };
    });

    if (payment.customer.userId) {
      await this.notifications.dispatchToUser({
        userId: payment.customer.userId,
        title: `Payment Received — ${result.invoice.invoiceNumber}`,
        body: `Your payment of INR ${payment.amount.toString()} was confirmed. CareBridge Ops is assigning your Care Associate.`,
        type: 'PAYMENT_CAPTURED',
        channel: NotificationChannel.PUSH,
        data: { paymentId: payment.id, invoiceId: result.invoice.id },
      });
    }

    return result;
  }

  async listPayments(auth: AuthContext, page: number, limit: number) {
    const where: Prisma.PaymentWhereInput =
      auth.role === UserRole.ADMIN
        ? {}
        : { customerId: auth.customerProfileId ?? '__none__' };

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: { invoice: true, refunds: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.payment.count({ where }),
    ]);

    return buildPaginatedResponse(items, page, limit, total);
  }

  async listInvoices(auth: AuthContext, page: number, limit: number) {
    const where: Prisma.InvoiceWhereInput =
      auth.role === UserRole.ADMIN
        ? {}
        : { customerId: auth.customerProfileId ?? '__none__' };

    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { payment: { select: { gatewayOrderId: true, gatewayPaymentId: true, status: true } } },
        orderBy: { issuedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return buildPaginatedResponse(items, page, limit, total);
  }

  async getInvoiceById(auth: AuthContext, invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { payment: true },
    });
    if (!invoice) throw new NotFoundError('Invoice not found');
    await this.idorGuards.assertPaymentOrInvoiceAccess(auth, invoice);
    return invoice;
  }

  async initiateRefund(
    auth: AuthContext,
    paymentId: string,
    input: { amount: number; reason: string },
    meta: { ipAddress?: string; requestId?: string }
  ) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundError('Payment not found');
    if (payment.status !== PaymentStatus.CAPTURED) {
      throw new ConflictError('Only CAPTURED payments can be refunded');
    }
    if (input.amount > Number(payment.amount)) {
      throw new ValidationError('Refund amount exceeds original payment amount');
    }

    return this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          gatewayRefundId: `rfnd_${crypto.randomBytes(6).toString('hex')}`,
          amount: new Prisma.Decimal(input.amount.toFixed(2)),
          reason: input.reason,
          status: RefundStatus.PROCESSED,
          initiatedById: auth.userId,
          processedAt: new Date(),
        },
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.REFUNDED },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'ADMIN_PAYMENT_REFUNDED',
          entityType: 'Refund',
          entityId: refund.id,
          metadata: { paymentId: payment.id, amount: input.amount },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return refund;
    });
  }
}
