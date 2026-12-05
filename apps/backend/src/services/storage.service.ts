import crypto from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { type PrismaClient, UserRole } from '@prisma/client';
import { env } from '../config/env.js';
import type { AuthContext } from '../types/express.d.js';
import { ForbiddenError, NotFoundError, PayloadTooLargeError, ValidationError } from '../utils/errors.js';

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export type StorageEntityType = 'ASSOCIATE_DOCUMENT' | 'VISIT_PHOTO' | 'INVOICE_PDF';

export interface PresignUploadRequest {
  entityType: 'ASSOCIATE_DOCUMENT' | 'VISIT_PHOTO';
  entityId: string;
  contentType: string;
  fileSizeBytes: number;
  fileName?: string;
}

export interface PresignedUrlResult {
  storageKey: string;
  url: string;
  expiresInSeconds: number;
  requiredHeaders?: Record<string, string>;
}

export interface StorageSigner {
  createPresignedPutUrl(params: {
    bucket: string;
    key: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<string>;

  createPresignedGetUrl(params: {
    bucket: string;
    key: string;
    expiresInSeconds: number;
  }): Promise<string>;
}

export class AwsS3Signer implements StorageSigner {
  private readonly client: S3Client;

  constructor() {
    this.client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }

  async createPresignedPutUrl(params: {
    bucket: string;
    key: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
    });
    return getSignedUrl(this.client, command, { expiresIn: params.expiresInSeconds });
  }

  async createPresignedGetUrl(params: {
    bucket: string;
    key: string;
    expiresInSeconds: number;
  }): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
    });
    return getSignedUrl(this.client, command, { expiresIn: params.expiresInSeconds });
  }
}

export class PrivateStorageService {
  private readonly ttlSeconds: number;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly signer: StorageSigner = new AwsS3Signer(),
    ttlSeconds = env.S3_PRESIGNED_URL_TTL_SECONDS
  ) {
    // Clamp strictly to 5-15 minutes (300-900 seconds)
    this.ttlSeconds = Math.min(900, Math.max(300, ttlSeconds));
  }

  async createPresignedUploadUrl(
    auth: AuthContext,
    input: PresignUploadRequest
  ): Promise<PresignedUrlResult> {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(input.contentType)) {
      throw new ValidationError(
        'Unsupported file type. Allowed MIME types: image/jpeg, image/png, application/pdf'
      );
    }

    if (input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_UPLOAD_SIZE_BYTES) {
      throw new PayloadTooLargeError('File size must be between 1 byte and 10MB');
    }

    // Object-level ownership verification before issuing upload URL
    let keyPrefix = '';
    if (input.entityType === 'ASSOCIATE_DOCUMENT') {
      if (auth.role !== UserRole.ASSOCIATE && auth.role !== UserRole.ADMIN) {
        throw new ForbiddenError('Only associates or admins can upload associate verification documents');
      }
      if (auth.role === UserRole.ASSOCIATE && auth.associateProfileId !== input.entityId) {
        throw new ForbiddenError('Associates can only upload documents to their own profile');
      }
      keyPrefix = `associates/${input.entityId}/docs`;
    } else if (input.entityType === 'VISIT_PHOTO') {
      const visit = await this.prisma.visit.findUnique({
        where: { id: input.entityId },
        select: { id: true, associateId: true },
      });
      if (!visit) {
        throw new NotFoundError('Visit not found');
      }
      if (
        auth.role !== UserRole.ADMIN &&
        !(auth.role === UserRole.ASSOCIATE && visit.associateId === auth.associateProfileId)
      ) {
        throw new ForbiddenError('Only the assigned associate or admin can upload visit photos');
      }
      keyPrefix = `visits/${visit.id}/photos`;
    }

    const ext =
      input.contentType === 'image/jpeg'
        ? 'jpg'
        : input.contentType === 'image/png'
          ? 'png'
          : 'pdf';
    const storageKey = `${keyPrefix}/${crypto.randomUUID()}.${ext}`;

    const url = await this.signer.createPresignedPutUrl({
      bucket: env.S3_BUCKET,
      key: storageKey,
      contentType: input.contentType,
      contentLength: input.fileSizeBytes,
      expiresInSeconds: this.ttlSeconds,
    });

    return {
      storageKey,
      url,
      expiresInSeconds: this.ttlSeconds,
      requiredHeaders: {
        'Content-Type': input.contentType,
      },
    };
  }

  async createPresignedDownloadUrl(
    auth: AuthContext,
    params: { entityType: StorageEntityType; recordId: string }
  ): Promise<PresignedUrlResult> {
    let storageKey: string | null = null;

    if (params.entityType === 'ASSOCIATE_DOCUMENT') {
      const doc = await this.prisma.associateDocument.findUnique({
        where: { id: params.recordId },
        select: { associateId: true, storageKey: true },
      });
      if (!doc) {
        throw new NotFoundError('Associate document not found');
      }
      if (
        auth.role !== UserRole.ADMIN &&
        !(auth.role === UserRole.ASSOCIATE && doc.associateId === auth.associateProfileId)
      ) {
        throw new ForbiddenError('You do not have permission to download this verification document');
      }
      storageKey = doc.storageKey;
    } else if (params.entityType === 'VISIT_PHOTO') {
      const photo = await this.prisma.visitPhoto.findUnique({
        where: { id: params.recordId },
        include: {
          visit: {
            include: { booking: { select: { customerId: true } } },
          },
        },
      });
      if (!photo) {
        throw new NotFoundError('Visit photo not found');
      }
      const isOwnerCustomer =
        auth.role === UserRole.CUSTOMER && photo.visit.booking.customerId === auth.customerProfileId;
      const isAssignedAssociate =
        auth.role === UserRole.ASSOCIATE && photo.visit.associateId === auth.associateProfileId;

      if (auth.role !== UserRole.ADMIN && !isOwnerCustomer && !isAssignedAssociate) {
        throw new ForbiddenError('You do not have permission to access this visit photo');
      }
      storageKey = photo.storageKey;
    } else if (params.entityType === 'INVOICE_PDF') {
      const invoice = await this.prisma.invoice.findUnique({
        where: { id: params.recordId },
        select: { customerId: true, pdfStorageKey: true },
      });
      if (!invoice || !invoice.pdfStorageKey) {
        throw new NotFoundError('Invoice PDF not found');
      }
      if (
        auth.role !== UserRole.ADMIN &&
        !(auth.role === UserRole.CUSTOMER && invoice.customerId === auth.customerProfileId)
      ) {
        throw new ForbiddenError('You can only download your own invoices');
      }
      storageKey = invoice.pdfStorageKey;
    }

    if (!storageKey) {
      throw new NotFoundError('Storage object not found');
    }

    const url = await this.signer.createPresignedGetUrl({
      bucket: env.S3_BUCKET,
      key: storageKey,
      expiresInSeconds: this.ttlSeconds,
    });

    return {
      storageKey,
      url,
      expiresInSeconds: this.ttlSeconds,
    };
  }
}
