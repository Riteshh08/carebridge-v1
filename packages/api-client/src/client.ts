import type {
  AiCareSummaryDto,
  AssociateProfileDto,
  AssociateVerificationDocDto,
  AuthSessionDto,
  AuthUserDto,
  CarePackSummaryDto,
  FamilyMemberDto,
  GapSnapshotDto,
  MedicationAuditDto,
  MedicationItemDto,
  PaginatedResponse,
  PaymentOrderDto,
  PresignedUploadResponseDto,
  SosAlertDto,
  VisitBookingDto,
  VitalsReadingDto,
} from '@carebridge/shared-types';
import type {
  AdminReviewAssociateInput,
  AssignAssociateInput,
  CancelBookingInput,
  CreateBookingInput,
  CreateFamilyMemberInput,
  LoginInput,
  MedicationItemInput,
  PaginationQueryInput,
  RegisterInput,
  RegisterVerificationDocInput,
  RequestVerificationUploadUrlInput,
  ResolveSosInput,
  ReviewCareSummaryInput,
  SubmitMedicationAuditsInput,
  TriggerSosInput,
  UpdateAssociateProfileInput,
  UpdateFamilyMemberInput,
  VisitCheckInInput,
  VisitCheckOutInput,
  VitalsReadingInput,
} from '@carebridge/shared-validation';
import { HttpClient, type HttpClientConfig } from './http-client.js';
import type { TokenStorage } from './token-storage.js';

export class CareBridgeClient {
  public readonly http: HttpClient;
  private readonly tokenStorage: TokenStorage;

  constructor(config: HttpClientConfig) {
    this.tokenStorage = config.tokenStorage;
    this.http = new HttpClient(config);
  }

  public readonly auth = {
    register: async (input: RegisterInput): Promise<AuthSessionDto> => {
      const session = await this.http.request<AuthSessionDto>('/auth/register', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
      await this.tokenStorage.setTokens(session.tokens);
      return session;
    },

    login: async (input: LoginInput): Promise<AuthSessionDto> => {
      const session = await this.http.request<AuthSessionDto>('/auth/login', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
      await this.tokenStorage.setTokens(session.tokens);
      return session;
    },

    me: (): Promise<AuthUserDto> => this.http.request<AuthUserDto>('/auth/me'),

    logout: async (): Promise<void> => {
      const refreshToken = await this.tokenStorage.getRefreshToken();
      try {
        await this.http.request<void>('/auth/logout', {
          method: 'POST',
          body: refreshToken ? { refreshToken } : {},
        });
      } finally {
        await this.tokenStorage.clearTokens();
      }
    },
  };

  public readonly familyMembers = {
    list: (query?: PaginationQueryInput): Promise<PaginatedResponse<FamilyMemberDto>> =>
      this.http.request('/family-members', { query }),

    getById: (id: string): Promise<FamilyMemberDto> =>
      this.http.request(`/family-members/${id}`),

    create: (input: CreateFamilyMemberInput): Promise<FamilyMemberDto> =>
      this.http.request('/family-members', { method: 'POST', body: input }),

    update: (id: string, input: UpdateFamilyMemberInput): Promise<FamilyMemberDto> =>
      this.http.request(`/family-members/${id}`, { method: 'PATCH', body: input }),

    addMedication: (familyMemberId: string, input: MedicationItemInput): Promise<MedicationItemDto> =>
      this.http.request(`/family-members/${familyMemberId}/medications`, {
        method: 'POST',
        body: input,
      }),

    getGapSnapshot: (familyMemberId: string): Promise<GapSnapshotDto> =>
      this.http.request(`/family-members/${familyMemberId}/gap-snapshot`),
  };

  public readonly bookings = {
    list: (query?: PaginationQueryInput & { status?: string }): Promise<PaginatedResponse<VisitBookingDto>> =>
      this.http.request('/bookings', { query }),

    getById: (id: string): Promise<VisitBookingDto> =>
      this.http.request(`/bookings/${id}`),

    create: (input: CreateBookingInput): Promise<CarePackSummaryDto> =>
      this.http.request('/bookings', { method: 'POST', body: input }),

    cancel: (id: string, input: CancelBookingInput): Promise<VisitBookingDto> =>
      this.http.request(`/bookings/${id}/cancel`, { method: 'POST', body: input }),
  };

  public readonly visits = {
    listAssigned: (query?: PaginationQueryInput): Promise<PaginatedResponse<VisitBookingDto>> =>
      this.http.request('/visits/assigned', { query }),

    getGapSnapshot: (visitId: string): Promise<GapSnapshotDto> =>
      this.http.request(`/visits/${visitId}/gap-snapshot`),

    checkIn: (visitId: string, input: VisitCheckInInput): Promise<VisitBookingDto> =>
      this.http.request(`/visits/${visitId}/check-in`, { method: 'POST', body: input }),

    recordVitals: (visitId: string, input: VitalsReadingInput): Promise<VitalsReadingDto> =>
      this.http.request(`/visits/${visitId}/vitals`, { method: 'POST', body: input }),

    submitMedicationAudits: (
      visitId: string,
      input: SubmitMedicationAuditsInput
    ): Promise<MedicationAuditDto[]> =>
      this.http.request(`/visits/${visitId}/medication-audits`, {
        method: 'POST',
        body: input,
      }),

    checkOut: (visitId: string, input: VisitCheckOutInput): Promise<VisitBookingDto> =>
      this.http.request(`/visits/${visitId}/check-out`, { method: 'POST', body: input }),

    generateCareSummaryDraft: (visitId: string): Promise<AiCareSummaryDto> =>
      this.http.request(`/visits/${visitId}/care-summary/generate`, { method: 'POST' }),

    reviewCareSummary: (
      visitId: string,
      input: ReviewCareSummaryInput
    ): Promise<AiCareSummaryDto> =>
      this.http.request(`/visits/${visitId}/care-summary/review`, {
        method: 'POST',
        body: input,
      }),
  };

  public readonly associates = {
    getMyProfile: (): Promise<AssociateProfileDto> =>
      this.http.request('/associates/me'),

    updateMyProfile: (input: UpdateAssociateProfileInput): Promise<AssociateProfileDto> =>
      this.http.request('/associates/me', { method: 'PUT', body: input }),

    requestVerificationUploadUrl: (
      input: RequestVerificationUploadUrlInput
    ): Promise<PresignedUploadResponseDto> =>
      this.http.request('/associates/me/verification-docs/upload-url', {
        method: 'POST',
        body: input,
      }),

    registerVerificationDoc: (
      input: RegisterVerificationDocInput
    ): Promise<AssociateVerificationDocDto> =>
      this.http.request('/associates/me/verification-docs', {
        method: 'POST',
        body: input,
      }),
  };

  public readonly admin = {
    listAssociates: (
      query?: PaginationQueryInput & { verificationStatus?: string }
    ): Promise<PaginatedResponse<AssociateProfileDto>> =>
      this.http.request('/admin/associates', { query }),

    reviewAssociate: (
      associateId: string,
      input: AdminReviewAssociateInput
    ): Promise<AssociateProfileDto> =>
      this.http.request(`/admin/associates/${associateId}/verification`, {
        method: 'PATCH',
        body: input,
      }),

    assignVisit: (visitId: string, input: AssignAssociateInput): Promise<VisitBookingDto> =>
      this.http.request(`/admin/visits/${visitId}/assign`, {
        method: 'POST',
        body: input,
      }),
  };

  public readonly sos = {
    trigger: (input: TriggerSosInput): Promise<SosAlertDto> =>
      this.http.request('/sos', { method: 'POST', body: input }),

    listActive: (query?: PaginationQueryInput): Promise<PaginatedResponse<SosAlertDto>> =>
      this.http.request('/sos', { query }),

    resolve: (sosId: string, input: ResolveSosInput): Promise<SosAlertDto> =>
      this.http.request(`/sos/${sosId}/resolve`, { method: 'POST', body: input }),
  };

  public readonly payments = {
    createOrderForPack: (recurrenceGroupId: string): Promise<PaymentOrderDto> =>
      this.http.request('/payments/orders', {
        method: 'POST',
        body: { recurrenceGroupId },
      }),

    getById: (paymentId: string): Promise<PaymentOrderDto> =>
      this.http.request(`/payments/${paymentId}`),
  };
}
