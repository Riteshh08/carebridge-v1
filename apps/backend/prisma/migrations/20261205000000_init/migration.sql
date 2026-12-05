-- CreateTable
CREATE TABLE `users` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `fullName` VARCHAR(120) NOT NULL,
    `role` ENUM('CUSTOMER', 'ASSOCIATE', 'ADMIN') NOT NULL,
    `status` ENUM('ACTIVE', 'SUSPENDED', 'DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
    `city` VARCHAR(64) NOT NULL DEFAULT 'Pune',
    `lastLoginAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `users_phone_key`(`phone`),
    INDEX `users_role_status_deletedAt_idx`(`role`, `status`, `deletedAt`),
    INDEX `users_city_role_idx`(`city`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_sessions` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `deviceInfo` VARCHAR(255) NULL,
    `ipAddress` VARCHAR(64) NULL,
    `userAgent` VARCHAR(512) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_sessions_userId_isActive_expiresAt_idx`(`userId`, `isActive`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `sessionId` CHAR(36) NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `familyId` CHAR(36) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedByTokenId` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_tokenHash_key`(`tokenHash`),
    INDEX `refresh_tokens_userId_expiresAt_idx`(`userId`, `expiresAt`),
    INDEX `refresh_tokens_familyId_revokedAt_idx`(`familyId`, `revokedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consent_records` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `consentType` VARCHAR(64) NOT NULL,
    `version` VARCHAR(32) NOT NULL,
    `accepted` BOOLEAN NOT NULL DEFAULT true,
    `ipAddress` VARCHAR(64) NULL,
    `userAgent` VARCHAR(512) NULL,
    `acceptedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,

    INDEX `consent_records_userId_consentType_accepted_idx`(`userId`, `consentType`, `accepted`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` CHAR(36) NOT NULL,
    `actorUserId` CHAR(36) NULL,
    `actorRole` ENUM('CUSTOMER', 'ASSOCIATE', 'ADMIN') NULL,
    `action` VARCHAR(100) NOT NULL,
    `entityType` VARCHAR(64) NOT NULL,
    `entityId` VARCHAR(64) NOT NULL,
    `metadataJson` JSON NULL,
    `ipAddress` VARCHAR(64) NULL,
    `requestId` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    INDEX `audit_logs_actorUserId_createdAt_idx`(`actorUserId`, `createdAt`),
    INDEX `audit_logs_action_createdAt_idx`(`action`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_profiles` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `emergencyAlternatePhone` VARCHAR(20) NULL,
    `billingName` VARCHAR(150) NULL,
    `billingGstin` VARCHAR(20) NULL,
    `preferredLanguage` VARCHAR(40) NOT NULL DEFAULT 'English',
    `notes` TEXT NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `customer_profiles_userId_key`(`userId`),
    INDEX `customer_profiles_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `family_members` (
    `id` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `preferredAssociateId` CHAR(36) NULL,
    `fullName` VARCHAR(120) NOT NULL,
    `age` INTEGER NOT NULL,
    `gender` ENUM('MALE', 'FEMALE', 'OTHER') NOT NULL,
    `relationshipToCustomer` VARCHAR(60) NOT NULL,
    `mobilityLevel` ENUM('INDEPENDENT', 'ASSISTED', 'WHEELCHAIR', 'BEDRIDDEN') NOT NULL DEFAULT 'ASSISTED',
    `localEmergencyContactName` VARCHAR(120) NOT NULL,
    `localEmergencyContactPhone` VARCHAR(20) NOT NULL,
    `localEmergencyContactRelation` VARCHAR(60) NULL,
    `primaryPhysicianName` VARCHAR(120) NULL,
    `primaryPhysicianPhone` VARCHAR(20) NULL,
    `medicalConditionsSummary` TEXT NULL,
    `allergies` JSON NULL,
    `preferredLanguage` VARCHAR(40) NOT NULL DEFAULT 'Marathi',
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `family_members_customerId_deletedAt_idx`(`customerId`, `deletedAt`),
    INDEX `family_members_preferredAssociateId_idx`(`preferredAssociateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_addresses` (
    `id` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `familyMemberId` CHAR(36) NULL,
    `label` VARCHAR(60) NOT NULL DEFAULT 'Parent Residence',
    `addressLine1` VARCHAR(200) NOT NULL,
    `addressLine2` VARCHAR(200) NULL,
    `locality` VARCHAR(100) NOT NULL,
    `city` VARCHAR(64) NOT NULL DEFAULT 'Pune',
    `state` VARCHAR(64) NOT NULL DEFAULT 'Maharashtra',
    `pincode` VARCHAR(10) NOT NULL,
    `latitude` DECIMAL(10, 7) NOT NULL,
    `longitude` DECIMAL(10, 7) NOT NULL,
    `accessNotes` TEXT NULL,
    `isPrimary` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `customer_addresses_customerId_isPrimary_deletedAt_idx`(`customerId`, `isPrimary`, `deletedAt`),
    INDEX `customer_addresses_familyMemberId_isPrimary_idx`(`familyMemberId`, `isPrimary`),
    INDEX `customer_addresses_city_locality_idx`(`city`, `locality`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `associate_profiles` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `verificationStatus` ENUM('PENDING', 'DOCUMENTS_SUBMITTED', 'UNDER_REVIEW', 'POLICE_VERIFIED', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING',
    `isAvailableForWork` BOOLEAN NOT NULL DEFAULT false,
    `preferredAreas` JSON NOT NULL,
    `languagesSpoken` JSON NOT NULL,
    `specializations` JSON NOT NULL,
    `yearsExperience` INTEGER NOT NULL DEFAULT 0,
    `bio` TEXT NULL,
    `policeVerificationRef` VARCHAR(100) NULL,
    `ratingAverage` DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
    `completedVisitsCount` INTEGER NOT NULL DEFAULT 0,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `associate_profiles_userId_key`(`userId`),
    INDEX `associate_profiles_verificationStatus_isAvailableForWork_del_idx`(`verificationStatus`, `isAvailableForWork`, `deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `associate_documents` (
    `id` CHAR(36) NOT NULL,
    `associateId` CHAR(36) NOT NULL,
    `docType` ENUM('AADHAAR', 'PAN', 'POLICE_CLEARANCE', 'NURSING_CERT', 'FIRST_AID_CERT', 'SELFIE') NOT NULL,
    `storageKey` VARCHAR(300) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `fileSizeBytes` INTEGER NOT NULL,
    `status` ENUM('PENDING', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` VARCHAR(300) NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,
    `reviewedById` CHAR(36) NULL,

    INDEX `associate_documents_associateId_docType_status_idx`(`associateId`, `docType`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `associate_availabilities` (
    `id` CHAR(36) NOT NULL,
    `associateId` CHAR(36) NOT NULL,
    `dayOfWeek` INTEGER NULL,
    `overrideDate` DATE NULL,
    `startTime` VARCHAR(8) NOT NULL,
    `endTime` VARCHAR(8) NOT NULL,
    `isAvailable` BOOLEAN NOT NULL DEFAULT true,
    `note` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `associate_availabilities_associateId_dayOfWeek_idx`(`associateId`, `dayOfWeek`),
    INDEX `associate_availabilities_associateId_overrideDate_idx`(`associateId`, `overrideDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `associate_verifications` (
    `id` CHAR(36) NOT NULL,
    `associateId` CHAR(36) NOT NULL,
    `stage` VARCHAR(64) NOT NULL,
    `status` ENUM('PENDING', 'DOCUMENTS_SUBMITTED', 'UNDER_REVIEW', 'POLICE_VERIFIED', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL,
    `policeClearanceRef` VARCHAR(100) NULL,
    `reviewedById` CHAR(36) NULL,
    `reviewNotes` TEXT NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `associate_verifications_associateId_createdAt_idx`(`associateId`, `createdAt`),
    INDEX `associate_verifications_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_services` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(64) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` TEXT NOT NULL,
    `carePackType` ENUM('SINGLE_VISIT', 'MONTHLY_2_VISITS', 'MONTHLY_3_VISITS') NOT NULL,
    `visitsIncluded` INTEGER NOT NULL DEFAULT 1,
    `durationMinutes` INTEGER NOT NULL,
    `basePrice` DECIMAL(10, 2) NOT NULL,
    `taxRatePercent` DECIMAL(5, 2) NOT NULL DEFAULT 18.00,
    `sacCode` VARCHAR(16) NOT NULL DEFAULT '999319',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `care_services_code_key`(`code`),
    INDEX `care_services_isActive_carePackType_idx`(`isActive`, `carePackType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_plans` (
    `id` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `familyMemberId` CHAR(36) NOT NULL,
    `careServiceId` CHAR(36) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `goalsSummary` TEXT NULL,
    `scheduleNotes` TEXT NULL,
    `scheduledMedicationsJson` JSON NULL,
    `status` ENUM('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `startDate` DATE NOT NULL,
    `endDate` DATE NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `care_plans_customerId_status_deletedAt_idx`(`customerId`, `status`, `deletedAt`),
    INDEX `care_plans_familyMemberId_status_idx`(`familyMemberId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `care_plan_tasks` (
    `id` CHAR(36) NOT NULL,
    `carePlanId` CHAR(36) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `instructions` TEXT NULL,
    `category` VARCHAR(48) NOT NULL DEFAULT 'WELLNESS',
    `isMandatory` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `care_plan_tasks_carePlanId_isActive_sortOrder_idx`(`carePlanId`, `isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookings` (
    `id` CHAR(36) NOT NULL,
    `bookingNumber` VARCHAR(32) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `familyMemberId` CHAR(36) NOT NULL,
    `addressId` CHAR(36) NOT NULL,
    `careServiceId` CHAR(36) NOT NULL,
    `carePlanId` CHAR(36) NULL,
    `recurrenceGroupId` CHAR(36) NULL,
    `carePackType` ENUM('SINGLE_VISIT', 'MONTHLY_2_VISITS', 'MONTHLY_3_VISITS') NOT NULL,
    `packCycleMonth` VARCHAR(7) NULL,
    `status` ENUM('PENDING_PAYMENT', 'PENDING_REVIEW', 'ASSIGNED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_ADMIN', 'REJECTED_BY_ASSOCIATE', 'REFUNDED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `scheduledDate` DATE NOT NULL,
    `slotWindow` ENUM('MORNING_8_11', 'MIDDAY_11_14', 'AFTERNOON_14_17', 'EVENING_17_20') NOT NULL,
    `specialInstructions` TEXT NULL,
    `subtotalAmount` DECIMAL(10, 2) NOT NULL,
    `taxAmount` DECIMAL(10, 2) NOT NULL,
    `totalAmount` DECIMAL(10, 2) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `cancelledAt` DATETIME(3) NULL,
    `cancellationReason` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bookings_bookingNumber_key`(`bookingNumber`),
    INDEX `bookings_customerId_status_scheduledDate_idx`(`customerId`, `status`, `scheduledDate`),
    INDEX `bookings_familyMemberId_scheduledDate_idx`(`familyMemberId`, `scheduledDate`),
    INDEX `bookings_recurrenceGroupId_packCycleMonth_idx`(`recurrenceGroupId`, `packCycleMonth`),
    INDEX `bookings_status_scheduledDate_idx`(`status`, `scheduledDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_status_histories` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `fromStatus` ENUM('PENDING_PAYMENT', 'PENDING_REVIEW', 'ASSIGNED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_ADMIN', 'REJECTED_BY_ASSOCIATE', 'REFUNDED') NULL,
    `toStatus` ENUM('PENDING_PAYMENT', 'PENDING_REVIEW', 'ASSIGNED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_ADMIN', 'REJECTED_BY_ASSOCIATE', 'REFUNDED') NOT NULL,
    `changedById` CHAR(36) NULL,
    `reason` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `booking_status_histories_bookingId_createdAt_idx`(`bookingId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_assignments` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `associateId` CHAR(36) NOT NULL,
    `assignedById` CHAR(36) NOT NULL,
    `isPreferredMatch` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `assignmentNote` VARCHAR(300) NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `unassignedAt` DATETIME(3) NULL,

    INDEX `booking_assignments_bookingId_isActive_idx`(`bookingId`, `isActive`),
    INDEX `booking_assignments_associateId_isActive_assignedAt_idx`(`associateId`, `isActive`, `assignedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visits` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `familyMemberId` CHAR(36) NOT NULL,
    `associateId` CHAR(36) NULL,
    `status` ENUM('SCHEDULED', 'ASSIGNED', 'EN_ROUTE', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'ESCALATED') NOT NULL DEFAULT 'SCHEDULED',
    `scheduledDate` DATE NOT NULL,
    `slotWindow` ENUM('MORNING_8_11', 'MIDDAY_11_14', 'AFTERNOON_14_17', 'EVENING_17_20') NOT NULL,
    `checkedInAt` DATETIME(3) NULL,
    `checkedOutAt` DATETIME(3) NULL,
    `handoverNoteForNext` TEXT NULL,
    `summaryReportText` TEXT NULL,
    `isReportPublished` BOOLEAN NOT NULL DEFAULT false,
    `publishedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `visits_bookingId_key`(`bookingId`),
    INDEX `visits_associateId_status_scheduledDate_idx`(`associateId`, `status`, `scheduledDate`),
    INDEX `visits_familyMemberId_status_scheduledDate_idx`(`familyMemberId`, `status`, `scheduledDate`),
    INDEX `visits_status_scheduledDate_idx`(`status`, `scheduledDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visit_tasks` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `carePlanTaskId` CHAR(36) NULL,
    `title` VARCHAR(150) NOT NULL,
    `instructions` TEXT NULL,
    `isCompleted` BOOLEAN NOT NULL DEFAULT false,
    `completedAt` DATETIME(3) NULL,
    `notes` VARCHAR(300) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `visit_tasks_visitId_sortOrder_idx`(`visitId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visit_notes` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `authorUserId` CHAR(36) NOT NULL,
    `category` VARCHAR(48) NOT NULL DEFAULT 'OBSERVATION',
    `content` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `visit_notes_visitId_createdAt_idx`(`visitId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visit_photos` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `uploadedById` CHAR(36) NOT NULL,
    `storageKey` VARCHAR(300) NOT NULL,
    `caption` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `visit_photos_visitId_createdAt_idx`(`visitId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visit_locations` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `eventType` ENUM('CHECK_IN', 'CHECK_OUT', 'SOS_PING') NOT NULL,
    `latitude` DECIMAL(10, 7) NOT NULL,
    `longitude` DECIMAL(10, 7) NOT NULL,
    `accuracyMeters` DECIMAL(8, 2) NULL,
    `distanceFromHomeM` DECIMAL(10, 2) NOT NULL,
    `isWithinGeofence` BOOLEAN NOT NULL,
    `adminOverrideById` CHAR(36) NULL,
    `overrideReason` VARCHAR(300) NULL,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `visit_locations_visitId_eventType_recordedAt_idx`(`visitId`, `eventType`, `recordedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vital_records` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `familyMemberId` CHAR(36) NOT NULL,
    `recordedById` CHAR(36) NOT NULL,
    `systolicBp` INTEGER NULL,
    `diastolicBp` INTEGER NULL,
    `heartRateBpm` INTEGER NULL,
    `spo2Percent` INTEGER NULL,
    `temperatureC` DECIMAL(4, 1) NULL,
    `bloodGlucoseMgDl` DECIMAL(6, 2) NULL,
    `weightKg` DECIMAL(5, 2) NULL,
    `notes` VARCHAR(300) NULL,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vital_records_familyMemberId_recordedAt_idx`(`familyMemberId`, `recordedAt`),
    INDEX `vital_records_visitId_recordedAt_idx`(`visitId`, `recordedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `medication_records` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `familyMemberId` CHAR(36) NOT NULL,
    `recordedById` CHAR(36) NOT NULL,
    `medicationName` VARCHAR(150) NOT NULL,
    `dosageLabel` VARCHAR(80) NOT NULL,
    `scheduledTimeLabel` VARCHAR(60) NULL,
    `status` ENUM('TAKEN', 'MISSED', 'REFUSED', 'REFILL_NEEDED', 'HELD_PER_FAMILY') NOT NULL,
    `documentationNote` VARCHAR(300) NULL,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `medication_records_visitId_recordedAt_idx`(`visitId`, `recordedAt`),
    INDEX `medication_records_familyMemberId_recordedAt_idx`(`familyMemberId`, `recordedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sos_events` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NULL,
    `familyMemberId` CHAR(36) NOT NULL,
    `triggeredById` CHAR(36) NOT NULL,
    `severity` ENUM('HIGH', 'CRITICAL') NOT NULL DEFAULT 'CRITICAL',
    `status` ENUM('TRIGGERED', 'LOCAL_CONTACT_NOTIFIED', 'FAMILY_NOTIFIED', 'OPS_ESCALATED', 'EMERGENCY_SERVICES', 'RESOLVED', 'FALSE_ALARM') NOT NULL DEFAULT 'TRIGGERED',
    `reason` TEXT NOT NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `triggeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolvedAt` DATETIME(3) NULL,
    `resolvedById` CHAR(36) NULL,
    `resolutionNotes` TEXT NULL,

    INDEX `sos_events_status_triggeredAt_idx`(`status`, `triggeredAt`),
    INDEX `sos_events_familyMemberId_triggeredAt_idx`(`familyMemberId`, `triggeredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sos_notifications` (
    `id` CHAR(36) NOT NULL,
    `sosEventId` CHAR(36) NOT NULL,
    `channel` ENUM('PUSH', 'SMS', 'VOICE', 'EMAIL') NOT NULL,
    `targetRole` VARCHAR(48) NOT NULL,
    `recipientName` VARCHAR(120) NOT NULL,
    `recipientMasked` VARCHAR(48) NOT NULL,
    `deliveryStatus` ENUM('QUEUED', 'SENT', 'DELIVERED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `providerMessageId` VARCHAR(128) NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sos_notifications_sosEventId_sentAt_idx`(`sosEventId`, `sentAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sos_acknowledgements` (
    `id` CHAR(36) NOT NULL,
    `sosEventId` CHAR(36) NOT NULL,
    `acknowledgedById` CHAR(36) NOT NULL,
    `actorRole` ENUM('CUSTOMER', 'ASSOCIATE', 'ADMIN') NOT NULL,
    `note` VARCHAR(300) NULL,
    `acknowledgedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sos_acknowledgements_sosEventId_acknowledgedAt_idx`(`sosEventId`, `acknowledgedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NULL,
    `recurrenceGroupId` CHAR(36) NULL,
    `idempotencyKey` VARCHAR(128) NOT NULL,
    `gatewayProvider` VARCHAR(32) NOT NULL DEFAULT 'RAZORPAY',
    `gatewayOrderId` VARCHAR(128) NOT NULL,
    `gatewayPaymentId` VARCHAR(128) NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `status` ENUM('CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'CREATED',
    `rawWebhookPayloadJson` JSON NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payments_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `payments_gatewayOrderId_key`(`gatewayOrderId`),
    UNIQUE INDEX `payments_gatewayPaymentId_key`(`gatewayPaymentId`),
    INDEX `payments_customerId_status_createdAt_idx`(`customerId`, `status`, `createdAt`),
    INDEX `payments_recurrenceGroupId_idx`(`recurrenceGroupId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `invoices` (
    `id` CHAR(36) NOT NULL,
    `invoiceNumber` VARCHAR(48) NOT NULL,
    `paymentId` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `subtotalAmount` DECIMAL(10, 2) NOT NULL,
    `cgstAmount` DECIMAL(10, 2) NOT NULL,
    `sgstAmount` DECIMAL(10, 2) NOT NULL,
    `taxAmount` DECIMAL(10, 2) NOT NULL,
    `totalAmount` DECIMAL(10, 2) NOT NULL,
    `sacCode` VARCHAR(16) NOT NULL DEFAULT '999319',
    `customerGstin` VARCHAR(20) NULL,
    `carebridgeGstin` VARCHAR(20) NOT NULL,
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `pdfStorageKey` VARCHAR(300) NULL,

    UNIQUE INDEX `invoices_invoiceNumber_key`(`invoiceNumber`),
    UNIQUE INDEX `invoices_paymentId_key`(`paymentId`),
    INDEX `invoices_customerId_issuedAt_idx`(`customerId`, `issuedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refunds` (
    `id` CHAR(36) NOT NULL,
    `paymentId` CHAR(36) NOT NULL,
    `gatewayRefundId` VARCHAR(128) NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `reason` VARCHAR(300) NOT NULL,
    `status` ENUM('REQUESTED', 'PROCESSING', 'PROCESSED', 'FAILED') NOT NULL DEFAULT 'REQUESTED',
    `initiatedById` CHAR(36) NOT NULL,
    `processedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refunds_gatewayRefundId_key`(`gatewayRefundId`),
    INDEX `refunds_paymentId_status_idx`(`paymentId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `body` TEXT NOT NULL,
    `type` VARCHAR(64) NOT NULL,
    `channel` ENUM('PUSH', 'SMS', 'VOICE', 'EMAIL') NOT NULL DEFAULT 'PUSH',
    `dataJson` JSON NULL,
    `isRead` BOOLEAN NOT NULL DEFAULT false,
    `readAt` DATETIME(3) NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_userId_isRead_createdAt_idx`(`userId`, `isRead`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_preferences` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `pushEnabled` BOOLEAN NOT NULL DEFAULT true,
    `smsEnabled` BOOLEAN NOT NULL DEFAULT true,
    `emailEnabled` BOOLEAN NOT NULL DEFAULT true,
    `whatsappEnabled` BOOLEAN NOT NULL DEFAULT false,
    `sosVoiceEnabled` BOOLEAN NOT NULL DEFAULT true,
    `quietHoursStart` VARCHAR(5) NULL,
    `quietHoursEnd` VARCHAR(5) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `notification_preferences_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `device_tokens` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `platform` ENUM('ANDROID', 'IOS', 'WEB') NOT NULL,
    `token` VARCHAR(512) NOT NULL,
    `deviceName` VARCHAR(120) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastUsedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `device_tokens_token_key`(`token`),
    INDEX `device_tokens_userId_isActive_idx`(`userId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_requests` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `requestedById` CHAR(36) NOT NULL,
    `modelName` VARCHAR(64) NOT NULL,
    `promptTemplateVersion` VARCHAR(32) NOT NULL,
    `piiSanitized` BOOLEAN NOT NULL DEFAULT true,
    `status` ENUM('PENDING', 'SUCCEEDED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `latencyMs` INTEGER NULL,
    `tokenUsageJson` JSON NULL,
    `errorMessage` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_requests_visitId_createdAt_idx`(`visitId`, `createdAt`),
    INDEX `ai_requests_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_summaries` (
    `id` CHAR(36) NOT NULL,
    `visitId` CHAR(36) NOT NULL,
    `aiRequestId` CHAR(36) NOT NULL,
    `summaryText` TEXT NOT NULL,
    `highlightsJson` JSON NOT NULL,
    `followUpObservationsJson` JSON NOT NULL,
    `disclaimerLabel` VARCHAR(255) NOT NULL DEFAULT 'AI-assisted wellness summary reviewed by a CareBridge coordinator. Not a medical diagnosis.',
    `requiresHumanReview` BOOLEAN NOT NULL DEFAULT true,
    `isPublishedToFamily` BOOLEAN NOT NULL DEFAULT false,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_summaries_visitId_key`(`visitId`),
    UNIQUE INDEX `ai_summaries_aiRequestId_key`(`aiRequestId`),
    INDEX `ai_summaries_requiresHumanReview_isPublishedToFamily_idx`(`requiresHumanReview`, `isPublishedToFamily`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_review_records` (
    `id` CHAR(36) NOT NULL,
    `aiSummaryId` CHAR(36) NOT NULL,
    `reviewerId` CHAR(36) NOT NULL,
    `reviewerRole` ENUM('CUSTOMER', 'ASSOCIATE', 'ADMIN') NOT NULL,
    `decision` ENUM('APPROVED', 'EDITED_AND_APPROVED', 'REJECTED') NOT NULL,
    `originalText` TEXT NOT NULL,
    `editedText` TEXT NULL,
    `reviewNotes` VARCHAR(500) NULL,
    `reviewedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_review_records_aiSummaryId_reviewedAt_idx`(`aiSummaryId`, `reviewedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `user_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consent_records` ADD CONSTRAINT `consent_records_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_profiles` ADD CONSTRAINT `customer_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `family_members` ADD CONSTRAINT `family_members_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `family_members` ADD CONSTRAINT `family_members_preferredAssociateId_fkey` FOREIGN KEY (`preferredAssociateId`) REFERENCES `associate_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_addresses` ADD CONSTRAINT `customer_addresses_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_addresses` ADD CONSTRAINT `customer_addresses_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `associate_profiles` ADD CONSTRAINT `associate_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `associate_documents` ADD CONSTRAINT `associate_documents_associateId_fkey` FOREIGN KEY (`associateId`) REFERENCES `associate_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `associate_documents` ADD CONSTRAINT `associate_documents_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `associate_availabilities` ADD CONSTRAINT `associate_availabilities_associateId_fkey` FOREIGN KEY (`associateId`) REFERENCES `associate_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `associate_verifications` ADD CONSTRAINT `associate_verifications_associateId_fkey` FOREIGN KEY (`associateId`) REFERENCES `associate_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `associate_verifications` ADD CONSTRAINT `associate_verifications_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_plans` ADD CONSTRAINT `care_plans_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_plans` ADD CONSTRAINT `care_plans_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_plans` ADD CONSTRAINT `care_plans_careServiceId_fkey` FOREIGN KEY (`careServiceId`) REFERENCES `care_services`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `care_plan_tasks` ADD CONSTRAINT `care_plan_tasks_carePlanId_fkey` FOREIGN KEY (`carePlanId`) REFERENCES `care_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_addressId_fkey` FOREIGN KEY (`addressId`) REFERENCES `customer_addresses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_careServiceId_fkey` FOREIGN KEY (`careServiceId`) REFERENCES `care_services`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_carePlanId_fkey` FOREIGN KEY (`carePlanId`) REFERENCES `care_plans`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_status_histories` ADD CONSTRAINT `booking_status_histories_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_status_histories` ADD CONSTRAINT `booking_status_histories_changedById_fkey` FOREIGN KEY (`changedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_assignments` ADD CONSTRAINT `booking_assignments_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_assignments` ADD CONSTRAINT `booking_assignments_associateId_fkey` FOREIGN KEY (`associateId`) REFERENCES `associate_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_assignments` ADD CONSTRAINT `booking_assignments_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visits` ADD CONSTRAINT `visits_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visits` ADD CONSTRAINT `visits_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visits` ADD CONSTRAINT `visits_associateId_fkey` FOREIGN KEY (`associateId`) REFERENCES `associate_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_tasks` ADD CONSTRAINT `visit_tasks_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_tasks` ADD CONSTRAINT `visit_tasks_carePlanTaskId_fkey` FOREIGN KEY (`carePlanTaskId`) REFERENCES `care_plan_tasks`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_notes` ADD CONSTRAINT `visit_notes_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_notes` ADD CONSTRAINT `visit_notes_authorUserId_fkey` FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_photos` ADD CONSTRAINT `visit_photos_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_photos` ADD CONSTRAINT `visit_photos_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_locations` ADD CONSTRAINT `visit_locations_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visit_locations` ADD CONSTRAINT `visit_locations_adminOverrideById_fkey` FOREIGN KEY (`adminOverrideById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vital_records` ADD CONSTRAINT `vital_records_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vital_records` ADD CONSTRAINT `vital_records_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vital_records` ADD CONSTRAINT `vital_records_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medication_records` ADD CONSTRAINT `medication_records_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medication_records` ADD CONSTRAINT `medication_records_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medication_records` ADD CONSTRAINT `medication_records_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_events` ADD CONSTRAINT `sos_events_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_events` ADD CONSTRAINT `sos_events_familyMemberId_fkey` FOREIGN KEY (`familyMemberId`) REFERENCES `family_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_events` ADD CONSTRAINT `sos_events_triggeredById_fkey` FOREIGN KEY (`triggeredById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_events` ADD CONSTRAINT `sos_events_resolvedById_fkey` FOREIGN KEY (`resolvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_notifications` ADD CONSTRAINT `sos_notifications_sosEventId_fkey` FOREIGN KEY (`sosEventId`) REFERENCES `sos_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_acknowledgements` ADD CONSTRAINT `sos_acknowledgements_sosEventId_fkey` FOREIGN KEY (`sosEventId`) REFERENCES `sos_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_acknowledgements` ADD CONSTRAINT `sos_acknowledgements_acknowledgedById_fkey` FOREIGN KEY (`acknowledgedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_initiatedById_fkey` FOREIGN KEY (`initiatedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `device_tokens` ADD CONSTRAINT `device_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_requests` ADD CONSTRAINT `ai_requests_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_requests` ADD CONSTRAINT `ai_requests_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_summaries` ADD CONSTRAINT `ai_summaries_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `visits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_summaries` ADD CONSTRAINT `ai_summaries_aiRequestId_fkey` FOREIGN KEY (`aiRequestId`) REFERENCES `ai_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_review_records` ADD CONSTRAINT `ai_review_records_aiSummaryId_fkey` FOREIGN KEY (`aiSummaryId`) REFERENCES `ai_summaries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_review_records` ADD CONSTRAINT `ai_review_records_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

