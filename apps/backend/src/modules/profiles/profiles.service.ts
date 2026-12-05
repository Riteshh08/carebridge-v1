import {
  AssociateVerificationStatus,
  BookingStatus,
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
import { ForbiddenError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { buildPaginatedResponse } from '../../utils/pagination.js';
import type {
  adminReviewAssociateBodySchema,
  adminReviewDocBodySchema,
  createAddressBodySchema,
  createCarePlanBodySchema,
  createFamilyMemberBodySchema,
  listAssociatesQuerySchema,
  registerAssociateDocBodySchema,
  replaceAvailabilityBodySchema,
  updateAddressBodySchema,
  updateAssociateProfileBodySchema,
  updateCarePlanBodySchema,
  updateCustomerProfileSchema,
  updateFamilyMemberBodySchema,
} from './profiles.validation.js';

export class ProfilesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService,
    private readonly idorGuards: IdorGuardService
  ) {}

  async getCustomerProfile(auth: AuthContext) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId: auth.userId },
      include: {
        user: { select: { id: true, email: true, phone: true, fullName: true, city: true } },
        familyMembers: {
          where: { deletedAt: null },
          include: {
            preferredAssociate: {
              include: { user: { select: { fullName: true, phone: true } } },
            },
          },
        },
        addresses: { where: { deletedAt: null } },
      },
    });
    if (!profile || profile.deletedAt !== null) {
      throw new NotFoundError('Customer profile not found');
    }
    return profile;
  }

  async updateCustomerProfile(
    auth: AuthContext,
    input: z.infer<typeof updateCustomerProfileSchema>
  ) {
    if (!auth.customerProfileId) {
      throw new ForbiddenError('Customer profile required');
    }
    return this.prisma.customerProfile.update({
      where: { id: auth.customerProfileId },
      data: input,
    });
  }

  async listFamilyMembers(auth: AuthContext, page: number, limit: number) {
    let where: Prisma.FamilyMemberWhereInput = { deletedAt: null };

    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId) throw new ForbiddenError('Customer profile required');
      where = { ...where, customerId: auth.customerProfileId };
    } else if (auth.role === UserRole.ASSOCIATE) {
      if (!auth.associateProfileId) throw new ForbiddenError('Associate profile required');
      where = {
        ...where,
        bookings: {
          some: {
            status: { in: [BookingStatus.ASSIGNED, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
            assignments: { some: { associateId: auth.associateProfileId, isActive: true } },
          },
        },
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.familyMember.findMany({
        where,
        include: {
          addresses: { where: { deletedAt: null } },
          preferredAssociate: {
            include: { user: { select: { id: true, fullName: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.familyMember.count({ where }),
    ]);

    return buildPaginatedResponse(items, page, limit, total);
  }

  async createFamilyMember(
    auth: AuthContext,
    input: z.infer<typeof createFamilyMemberBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (!auth.customerProfileId) {
      throw new ForbiddenError('Only customers can create elderly family member profiles');
    }

    if (input.preferredAssociateId) {
      const assoc = await this.prisma.associateProfile.findUnique({
        where: { id: input.preferredAssociateId },
        select: { id: true, verificationStatus: true, deletedAt: true },
      });
      if (
        !assoc ||
        assoc.deletedAt !== null ||
        assoc.verificationStatus !== AssociateVerificationStatus.APPROVED
      ) {
        throw new ValidationError('preferredAssociateId must reference an APPROVED associate');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const member = await tx.familyMember.create({
        data: {
          customerId: auth.customerProfileId!,
          preferredAssociateId: input.preferredAssociateId ?? null,
          fullName: input.fullName,
          age: input.age,
          gender: input.gender,
          relationshipToCustomer: input.relationshipToCustomer,
          mobilityLevel: input.mobilityLevel,
          localEmergencyContactName: input.localEmergencyContactName,
          localEmergencyContactPhone: input.localEmergencyContactPhone,
          localEmergencyContactRelation: input.localEmergencyContactRelation ?? null,
          primaryPhysicianName: input.primaryPhysicianName ?? null,
          primaryPhysicianPhone: input.primaryPhysicianPhone ?? null,
          medicalConditionsSummary: input.medicalConditionsSummary ?? null,
          allergies: input.allergies as Prisma.InputJsonValue,
          preferredLanguage: input.preferredLanguage,
        },
      });

      if (input.primaryAddress) {
        await tx.customerAddress.create({
          data: {
            customerId: auth.customerProfileId!,
            familyMemberId: member.id,
            label: input.primaryAddress.label,
            addressLine1: input.primaryAddress.addressLine1,
            addressLine2: input.primaryAddress.addressLine2 ?? null,
            locality: input.primaryAddress.locality,
            city: input.primaryAddress.city,
            state: input.primaryAddress.state,
            pincode: input.primaryAddress.pincode,
            latitude: new Prisma.Decimal(input.primaryAddress.latitude.toFixed(7)),
            longitude: new Prisma.Decimal(input.primaryAddress.longitude.toFixed(7)),
            accessNotes: input.primaryAddress.accessNotes ?? null,
            isPrimary: input.primaryAddress.isPrimary,
          },
        });
      }

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'FAMILY_MEMBER_CREATED',
          entityType: 'FamilyMember',
          entityId: member.id,
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return tx.familyMember.findUnique({
        where: { id: member.id },
        include: { addresses: { where: { deletedAt: null } } },
      });
    });
  }

  async updateFamilyMember(
    auth: AuthContext,
    familyMemberId: string,
    input: z.infer<typeof updateFamilyMemberBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    await this.idorGuards.assertFamilyMemberAccess(auth, familyMemberId, 'WRITE');

    if (input.preferredAssociateId) {
      const assoc = await this.prisma.associateProfile.findUnique({
        where: { id: input.preferredAssociateId },
        select: { id: true, verificationStatus: true, deletedAt: true },
      });
      if (
        !assoc ||
        assoc.deletedAt !== null ||
        assoc.verificationStatus !== AssociateVerificationStatus.APPROVED
      ) {
        throw new ValidationError('preferredAssociateId must reference an APPROVED associate');
      }
    }

    const updated = await this.prisma.familyMember.update({
      where: { id: familyMemberId },
      data: {
        ...input,
        allergies: input.allergies ? (input.allergies as Prisma.InputJsonValue) : undefined,
      },
      include: { addresses: { where: { deletedAt: null } } },
    });

    await this.auditLog.record({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'FAMILY_MEMBER_UPDATED',
      entityType: 'FamilyMember',
      entityId: familyMemberId,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });

    return updated;
  }

  async softDeleteFamilyMember(
    auth: AuthContext,
    familyMemberId: string,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    await this.idorGuards.assertFamilyMemberAccess(auth, familyMemberId, 'WRITE');
    const now = new Date();
    await this.prisma.familyMember.update({
      where: { id: familyMemberId },
      data: { deletedAt: now },
    });
    await this.auditLog.record({
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'FAMILY_MEMBER_SOFT_DELETED',
      entityType: 'FamilyMember',
      entityId: familyMemberId,
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
    return { deletedId: familyMemberId };
  }

  /**
   * Computes the consolidated 15-day pre-visit Gap Snapshot for a FamilyMember:
   * previous handover note, care plan/medication updates since last visit, recent vitals, and open refill/adherence flags.
   */
  async getGapSnapshot(auth: AuthContext, familyMemberId: string) {
    const member = await this.idorGuards.assertFamilyMemberAccess(auth, familyMemberId, 'READ');

    const [lastVisit, activeCarePlans, recentVitals, recentMedicationRecords] = await Promise.all([
      this.prisma.visit.findFirst({
        where: { familyMemberId, status: VisitStatus.COMPLETED },
        orderBy: { checkedOutAt: 'desc' },
        include: {
          associate: {
            include: { user: { select: { fullName: true } } },
          },
        },
      }),
      this.prisma.carePlan.findMany({
        where: { familyMemberId, status: CarePlanStatus.ACTIVE, deletedAt: null },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.vitalRecord.findMany({
        where: { familyMemberId },
        orderBy: { recordedAt: 'desc' },
        take: 5,
      }),
      this.prisma.medicationRecord.findMany({
        where: { familyMemberId },
        orderBy: { recordedAt: 'desc' },
        take: 15,
      }),
    ]);

    const sinceDate = lastVisit?.checkedOutAt ?? new Date(0);
    const carePlanUpdatedSinceLastVisit = activeCarePlans.some((cp) => cp.updatedAt > sinceDate);
    const profileUpdatedSinceLastVisit = member.updatedAt > sinceDate;

    const openActionFlags: string[] = [];
    for (const rec of recentMedicationRecords) {
      if (rec.status === 'REFILL_NEEDED') {
        openActionFlags.push(`Refill needed: ${rec.medicationName} (${rec.dosageLabel})`);
      } else if (rec.status === 'MISSED' || rec.status === 'REFUSED') {
        openActionFlags.push(`Medication ${rec.status.toLowerCase()}: ${rec.medicationName}`);
      }
    }

    return {
      familyMemberId,
      generatedAt: new Date().toISOString(),
      lastVisitId: lastVisit?.id ?? null,
      lastVisitDate: lastVisit?.checkedOutAt?.toISOString() ?? lastVisit?.scheduledDate.toISOString() ?? null,
      lastAssociateName: lastVisit?.associate?.user.fullName ?? null,
      previousHandoverNote: lastVisit?.handoverNoteForNext ?? null,
      profileOrAllergiesUpdatedSinceLastVisit: profileUpdatedSinceLastVisit,
      carePlanUpdatedSinceLastVisit,
      allergies: (member.allergies as string[] | null) ?? [],
      medicalConditionsSummary: member.medicalConditionsSummary ?? null,
      activeScheduledMedications: activeCarePlans.flatMap(
        (cp) => (cp.scheduledMedicationsJson as unknown[] | null) ?? []
      ),
      recentVitalsTrend: recentVitals,
      openActionFlags: [...new Set(openActionFlags)],
    };
  }

  async listAddresses(auth: AuthContext) {
    if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId) throw new ForbiddenError('Customer profile required');
      return this.prisma.customerAddress.findMany({
        where: { customerId: auth.customerProfileId, deletedAt: null },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
      });
    }
    if (auth.role === UserRole.ADMIN) {
      return this.prisma.customerAddress.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    }
    throw new ForbiddenError('Associates access addresses only through assigned visits');
  }

  async createAddress(auth: AuthContext, input: z.infer<typeof createAddressBodySchema>) {
    if (!auth.customerProfileId) {
      throw new ForbiddenError('Customer profile required');
    }
    if (input.familyMemberId) {
      await this.idorGuards.assertFamilyMemberAccess(auth, input.familyMemberId, 'WRITE');
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.customerAddress.updateMany({
          where: { customerId: auth.customerProfileId!, isPrimary: true, deletedAt: null },
          data: { isPrimary: false },
        });
      }

      return tx.customerAddress.create({
        data: {
          customerId: auth.customerProfileId!,
          familyMemberId: input.familyMemberId ?? null,
          label: input.label,
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2 ?? null,
          locality: input.locality,
          city: input.city,
          state: input.state,
          pincode: input.pincode,
          latitude: new Prisma.Decimal(input.latitude.toFixed(7)),
          longitude: new Prisma.Decimal(input.longitude.toFixed(7)),
          accessNotes: input.accessNotes ?? null,
          isPrimary: input.isPrimary,
        },
      });
    });
  }

  async updateAddress(
    auth: AuthContext,
    addressId: string,
    input: z.infer<typeof updateAddressBodySchema>
  ) {
    const existing = await this.prisma.customerAddress.findUnique({ where: { id: addressId } });
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundError('Address not found');
    }
    if (auth.role !== UserRole.ADMIN && existing.customerId !== auth.customerProfileId) {
      throw new ForbiddenError('You can only update your own addresses');
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.customerAddress.updateMany({
          where: { customerId: existing.customerId, isPrimary: true, deletedAt: null },
          data: { isPrimary: false },
        });
      }

      return tx.customerAddress.update({
        where: { id: addressId },
        data: {
          ...input,
          latitude:
            input.latitude !== undefined ? new Prisma.Decimal(input.latitude.toFixed(7)) : undefined,
          longitude:
            input.longitude !== undefined
              ? new Prisma.Decimal(input.longitude.toFixed(7))
              : undefined,
        },
      });
    });
  }

  async deleteAddress(auth: AuthContext, addressId: string) {
    const existing = await this.prisma.customerAddress.findUnique({ where: { id: addressId } });
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundError('Address not found');
    }
    if (auth.role !== UserRole.ADMIN && existing.customerId !== auth.customerProfileId) {
      throw new ForbiddenError('You can only delete your own addresses');
    }
    await this.prisma.customerAddress.update({
      where: { id: addressId },
      data: { deletedAt: new Date(), isPrimary: false },
    });
    return { deletedId: addressId };
  }

  async listCarePlans(auth: AuthContext, familyMemberId?: string) {
    let where: Prisma.CarePlanWhereInput = { deletedAt: null };
    if (familyMemberId) {
      await this.idorGuards.assertFamilyMemberAccess(auth, familyMemberId, 'READ');
      where.familyMemberId = familyMemberId;
    } else if (auth.role === UserRole.CUSTOMER) {
      if (!auth.customerProfileId) throw new ForbiddenError('Customer profile required');
      where.customerId = auth.customerProfileId;
    } else if (auth.role === UserRole.ASSOCIATE) {
      if (!auth.associateProfileId) throw new ForbiddenError('Associate profile required');
      where.familyMember = {
        bookings: {
          some: {
            status: { in: [BookingStatus.ASSIGNED, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
            assignments: { some: { associateId: auth.associateProfileId, isActive: true } },
          },
        },
      };
    }

    return this.prisma.carePlan.findMany({
      where,
      include: {
        tasks: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        careService: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCarePlan(auth: AuthContext, input: z.infer<typeof createCarePlanBodySchema>) {
    const member = await this.idorGuards.assertFamilyMemberAccess(auth, input.familyMemberId, 'WRITE');
    const service = await this.prisma.careService.findUnique({
      where: { id: input.careServiceId },
    });
    if (!service || !service.isActive) {
      throw new NotFoundError('Active CareService not found');
    }

    return this.prisma.carePlan.create({
      data: {
        customerId: member.customerId,
        familyMemberId: member.id,
        careServiceId: service.id,
        title: input.title,
        goalsSummary: input.goalsSummary ?? null,
        scheduleNotes: input.scheduleNotes ?? null,
        scheduledMedicationsJson: (input.scheduledMedications ?? []) as Prisma.InputJsonValue,
        status: CarePlanStatus.ACTIVE,
        startDate: new Date(input.startDate),
        endDate: input.endDate ? new Date(input.endDate) : null,
        tasks: {
          create: input.tasks.map((t, index) => ({
            title: t.title,
            instructions: t.instructions ?? null,
            category: t.category,
            isMandatory: t.isMandatory,
            sortOrder: t.sortOrder ?? index,
          })),
        },
      },
      include: { tasks: { orderBy: { sortOrder: 'asc' } }, careService: true },
    });
  }

  async updateCarePlan(
    auth: AuthContext,
    carePlanId: string,
    input: z.infer<typeof updateCarePlanBodySchema>
  ) {
    const existing = await this.prisma.carePlan.findUnique({ where: { id: carePlanId } });
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundError('Care plan not found');
    }
    if (auth.role !== UserRole.ADMIN && existing.customerId !== auth.customerProfileId) {
      throw new ForbiddenError('You can only update your own care plans');
    }

    return this.prisma.carePlan.update({
      where: { id: carePlanId },
      data: {
        title: input.title,
        goalsSummary: input.goalsSummary,
        scheduleNotes: input.scheduleNotes,
        status: input.status,
        scheduledMedicationsJson: input.scheduledMedications
          ? (input.scheduledMedications as Prisma.InputJsonValue)
          : undefined,
      },
      include: { tasks: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  async getAssociateMe(auth: AuthContext) {
    if (!auth.associateProfileId) {
      throw new ForbiddenError('Associate profile required');
    }
    const profile = await this.prisma.associateProfile.findUnique({
      where: { id: auth.associateProfileId },
      include: {
        user: { select: { id: true, email: true, phone: true, fullName: true, city: true } },
        documents: { orderBy: { uploadedAt: 'desc' } },
        availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { overrideDate: 'asc' }] },
        verifications: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
    if (!profile || profile.deletedAt !== null) {
      throw new NotFoundError('Associate profile not found');
    }
    return profile;
  }

  async updateAssociateMe(
    auth: AuthContext,
    input: z.infer<typeof updateAssociateProfileBodySchema>
  ) {
    if (!auth.associateProfileId) {
      throw new ForbiddenError('Associate profile required');
    }
    return this.prisma.associateProfile.update({
      where: { id: auth.associateProfileId },
      data: {
        preferredAreas: input.preferredAreas as Prisma.InputJsonValue,
        languagesSpoken: input.languagesSpoken as Prisma.InputJsonValue,
        specializations: input.specializations as Prisma.InputJsonValue,
        yearsExperience: input.yearsExperience,
        bio: input.bio,
        isAvailableForWork: input.isAvailableForWork,
      },
    });
  }

  async registerAssociateDocument(
    auth: AuthContext,
    input: z.infer<typeof registerAssociateDocBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (!auth.associateProfileId) {
      throw new ForbiddenError('Associate profile required');
    }
    if (!input.storageKey.startsWith(`associates/${auth.associateProfileId}/`)) {
      throw new ForbiddenError('Storage key does not belong to current associate');
    }

    return this.prisma.$transaction(async (tx) => {
      const doc = await tx.associateDocument.create({
        data: {
          associateId: auth.associateProfileId!,
          docType: input.docType,
          storageKey: input.storageKey,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
        },
      });

      const current = await tx.associateProfile.findUnique({
        where: { id: auth.associateProfileId! },
        select: { verificationStatus: true },
      });

      if (current?.verificationStatus === AssociateVerificationStatus.PENDING) {
        await tx.associateProfile.update({
          where: { id: auth.associateProfileId! },
          data: { verificationStatus: AssociateVerificationStatus.DOCUMENTS_SUBMITTED },
        });
      }

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'ASSOCIATE_DOCUMENT_REGISTERED',
          entityType: 'AssociateDocument',
          entityId: doc.id,
          metadata: { docType: input.docType },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return doc;
    });
  }

  async replaceAssociateAvailability(
    auth: AuthContext,
    input: z.infer<typeof replaceAvailabilityBodySchema>
  ) {
    if (!auth.associateProfileId) {
      throw new ForbiddenError('Associate profile required');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.associateAvailability.deleteMany({
        where: { associateId: auth.associateProfileId! },
      });

      if (input.slots.length > 0) {
        await tx.associateAvailability.createMany({
          data: input.slots.map((slot) => ({
            associateId: auth.associateProfileId!,
            dayOfWeek: slot.dayOfWeek ?? null,
            overrideDate: slot.overrideDate ? new Date(slot.overrideDate) : null,
            startTime: slot.startTime,
            endTime: slot.endTime,
            isAvailable: slot.isAvailable,
            note: slot.note ?? null,
          })),
        });
      }

      return tx.associateAvailability.findMany({
        where: { associateId: auth.associateProfileId! },
        orderBy: [{ dayOfWeek: 'asc' }, { overrideDate: 'asc' }],
      });
    });
  }

  async adminListAssociates(query: z.infer<typeof listAssociatesQuerySchema>) {
    const where: Prisma.AssociateProfileWhereInput = {
      deletedAt: null,
      ...(query.verificationStatus ? { verificationStatus: query.verificationStatus } : {}),
      ...(query.isAvailableForWork !== undefined
        ? { isAvailableForWork: query.isAvailableForWork }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.associateProfile.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, city: true } },
          documents: true,
          availabilities: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.associateProfile.count({ where }),
    ]);

    const filtered = query.area
      ? items.filter((a) =>
          Array.isArray(a.preferredAreas) &&
          a.preferredAreas.some(
            (area) => String(area).toLowerCase().includes(query.area!.toLowerCase())
          )
        )
      : items;

    return buildPaginatedResponse(filtered, query.page, query.limit, query.area ? filtered.length : total);
  }

  async adminGetAssociateById(associateId: string) {
    const associate = await this.prisma.associateProfile.findUnique({
      where: { id: associateId },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, city: true, status: true } },
        documents: { orderBy: { uploadedAt: 'desc' } },
        availabilities: true,
        verifications: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!associate || associate.deletedAt !== null) {
      throw new NotFoundError('Associate profile not found');
    }
    return associate;
  }

  async adminReviewDocument(
    auth: AuthContext,
    associateId: string,
    docId: string,
    input: z.infer<typeof adminReviewDocBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    const doc = await this.prisma.associateDocument.findUnique({
      where: { id: docId },
    });
    if (!doc || doc.associateId !== associateId) {
      throw new NotFoundError('Associate document not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.associateDocument.update({
        where: { id: docId },
        data: {
          status: input.status,
          rejectionReason: input.status === 'REJECTED' ? (input.rejectionReason ?? 'Rejected by Ops') : null,
          reviewedAt: new Date(),
          reviewedById: auth.userId,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'ADMIN_REVIEW_ASSOCIATE_DOCUMENT',
          entityType: 'AssociateDocument',
          entityId: docId,
          metadata: { associateId, status: input.status },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return updated;
    });
  }

  async adminReviewAssociateVerification(
    auth: AuthContext,
    associateId: string,
    input: z.infer<typeof adminReviewAssociateBodySchema>,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    const existing = await this.prisma.associateProfile.findUnique({
      where: { id: associateId },
    });
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundError('Associate profile not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.associateProfile.update({
        where: { id: associateId },
        data: {
          verificationStatus: input.verificationStatus,
          policeVerificationRef: input.policeClearanceRef ?? existing.policeVerificationRef,
          isAvailableForWork:
            input.verificationStatus === AssociateVerificationStatus.APPROVED
              ? true
              : input.verificationStatus === AssociateVerificationStatus.SUSPENDED ||
                  input.verificationStatus === AssociateVerificationStatus.REJECTED
                ? false
                : existing.isAvailableForWork,
        },
      });

      await tx.associateVerification.create({
        data: {
          associateId,
          stage: 'ADMIN_REVIEW',
          status: input.verificationStatus,
          policeClearanceRef: input.policeClearanceRef ?? null,
          reviewedById: auth.userId,
          reviewNotes: input.reviewNotes ?? null,
          decidedAt: new Date(),
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'ADMIN_UPDATE_ASSOCIATE_VERIFICATION',
          entityType: 'AssociateProfile',
          entityId: associateId,
          metadata: {
            fromStatus: existing.verificationStatus,
            toStatus: input.verificationStatus,
          },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return updated;
    });
  }
}
