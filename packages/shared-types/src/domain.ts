import type {
  AccountStatus,
  AssociateVerificationStatus,
  CarePackType,
  MedicationAdherenceStatus,
  MobilityLevel,
  NotificationChannel,
  PaymentStatus,
  SosSeverity,
  SosStatus,
  UserRole,
  VerificationDocumentType,
  VisitSlotWindow,
  VisitStatus,
} from './enums.js';

export interface AuthUserDto {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  city: string;
  createdAt: string;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

export interface AuthSessionDto {
  user: AuthUserDto;
  tokens: AuthTokensDto;
}

export interface LocalEmergencyContactDto {
  id: string;
  familyMemberId: string;
  fullName: string;
  relationship: string;
  phone: string;
  alternatePhone?: string | null;
  addressNote?: string | null;
  isPrimary: boolean;
}

export interface MedicationItemDto {
  id: string;
  familyMemberId: string;
  name: string;
  dosage: string;
  frequency: string;
  timingNotes?: string | null;
  isActive: boolean;
  updatedAt: string;
}

export interface FamilyMemberDto {
  id: string;
  customerId: string;
  fullName: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  relationshipToCustomer: string;
  mobilityLevel: MobilityLevel;
  addressLine1: string;
  addressLine2?: string | null;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number;
  longitude: number;
  allergies: string[];
  chronicConditions: string[];
  preferredLanguage: string;
  preferredAssociateId?: string | null;
  preferredAssociateName?: string | null;
  localEmergencyContacts: LocalEmergencyContactDto[];
  activeMedications: MedicationItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface AssociateVerificationDocDto {
  id: string;
  associateId: string;
  docType: VerificationDocumentType;
  storageKey: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  rejectionReason?: string | null;
  uploadedAt: string;
  reviewedAt?: string | null;
}

export interface AssociateProfileDto {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  city: string;
  serviceZones: string[];
  languages: string[];
  yearsExperience: number;
  verificationStatus: AssociateVerificationStatus;
  policeVerificationRef?: string | null;
  isAvailable: boolean;
  ratingAverage: number;
  completedVisitsCount: number;
  documents?: AssociateVerificationDocDto[];
}

export interface VitalsReadingDto {
  id: string;
  visitId: string;
  familyMemberId: string;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  heartRateBpm?: number | null;
  spo2Percent?: number | null;
  temperatureCelsius?: number | null;
  bloodGlucoseMgDl?: number | null;
  weightKg?: number | null;
  recordedAt: string;
}

export interface MedicationAuditDto {
  id: string;
  visitId: string;
  medicationItemId: string;
  medicationName: string;
  adherenceStatus: MedicationAdherenceStatus;
  notes?: string | null;
  auditedAt: string;
}

export interface GapSnapshotDto {
  familyMemberId: string;
  generatedAt: string;
  lastVisitId?: string | null;
  lastVisitDate?: string | null;
  lastAssociateName?: string | null;
  previousHandoverNote?: string | null;
  medicationsUpdatedSinceLastVisit: MedicationItemDto[];
  allergiesUpdatedSinceLastVisit: string[];
  recentVitalsTrend: VitalsReadingDto[];
  openActionFlags: string[];
}

export interface AiCareSummaryDto {
  id: string;
  visitId: string;
  summaryText: string;
  highlights: string[];
  followUpRecommendations: string[];
  modelUsed: string;
  isAiGenerated: boolean;
  reviewedByAssociate: boolean;
  reviewedByOps: boolean;
  publishedToFamilyAt?: string | null;
}

export interface VisitCheckInOutDto {
  checkedInAt?: string | null;
  checkInLatitude?: number | null;
  checkInLongitude?: number | null;
  checkInDistanceMeters?: number | null;
  geofenceVerified: boolean;
  checkedOutAt?: string | null;
  checkOutLatitude?: number | null;
  checkOutLongitude?: number | null;
}

export interface VisitBookingDto {
  id: string;
  customerId: string;
  familyMemberId: string;
  familyMemberName: string;
  associateId?: string | null;
  associateName?: string | null;
  isPreferredAssociateMatched: boolean;
  packType: CarePackType;
  recurrenceGroupId?: string | null;
  packCycleMonth?: string | null;
  visitSequenceInPack?: number | null;
  scheduledDate: string;
  slotWindow: VisitSlotWindow;
  status: VisitStatus;
  specialInstructions?: string | null;
  handoverNote?: string | null;
  checkInOut?: VisitCheckInOutDto | null;
  vitals?: VitalsReadingDto | null;
  medicationAudits?: MedicationAuditDto[];
  careSummary?: AiCareSummaryDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface CarePackSummaryDto {
  recurrenceGroupId: string;
  packType: CarePackType;
  packCycleMonth: string;
  familyMemberId: string;
  totalVisits: number;
  completedVisits: number;
  visits: VisitBookingDto[];
}

export interface SosEscalationStepDto {
  channel: NotificationChannel;
  targetRole: 'LOCAL_EMERGENCY_CONTACT' | 'CUSTOMER' | 'ADMIN_OPS' | 'EMERGENCY_SERVICES';
  recipientMasked: string;
  dispatchedAt: string;
  deliveryStatus: 'SENT' | 'DELIVERED' | 'FAILED';
}

export interface SosAlertDto {
  id: string;
  visitId?: string | null;
  familyMemberId: string;
  triggeredByUserId: string;
  severity: SosSeverity;
  status: SosStatus;
  reason: string;
  latitude?: number | null;
  longitude?: number | null;
  escalationSteps: SosEscalationStepDto[];
  resolvedByUserId?: string | null;
  resolutionNotes?: string | null;
  triggeredAt: string;
  resolvedAt?: string | null;
}

export interface GstInvoiceDto {
  id: string;
  invoiceNumber: string;
  paymentId: string;
  customerId: string;
  currency: 'INR';
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
  gstRatePercent: number;
  carebridgeGstin: string;
  issuedAt: string;
}

export interface PaymentOrderDto {
  id: string;
  customerId: string;
  packType: CarePackType;
  recurrenceGroupId?: string | null;
  visitId?: string | null;
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  amountPaise: number;
  currency: 'INR';
  status: PaymentStatus;
  invoice?: GstInvoiceDto | null;
  createdAt: string;
}

export interface PresignedUploadResponseDto {
  storageKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
}
