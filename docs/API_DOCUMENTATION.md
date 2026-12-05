# CareBridge V1 — API Documentation

- **Base URL**: `/api/v1`
- **Interactive OpenAPI Docs**: `/api/docs`
- **Content-Type**: `application/json`

## 1. Standard Response Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "timestamp": "2026-12-05T10:00:00.000Z"
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "GEOFENCE_OUT_OF_RANGE",
    "message": "Check-in location is 420m away from parent residence (max 250m)",
    "details": [],
    "requestId": "req_01J...",
    "timestamp": "2026-12-05T10:00:00.000Z"
  }
}
```

## 2. Endpoint Reference by Module

### Authentication (`/auth`)
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register `CUSTOMER` or `ASSOCIATE` in Pune |
| `POST` | `/auth/login` | Public | Issue short-lived JWT access token + rotating refresh token |
| `POST` | `/auth/refresh` | Public | Rotate refresh token and return fresh token pair |
| `POST` | `/auth/logout` | Bearer | Revoke refresh token |
| `GET` | `/auth/me` | Bearer | Return authenticated user profile |

### Family Members & Medications (`/family-members`)
| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/family-members` | `CUSTOMER`, `ADMIN` | List elderly parents (scoped to customer for `CUSTOMER`) |
| `POST` | `/family-members` | `CUSTOMER` | Create elderly parent profile with mandatory local emergency contact |
| `GET` | `/family-members/:id` | Owner `CUSTOMER`, Assigned `ASSOCIATE`, `ADMIN` | Get parent profile |
| `PATCH` | `/family-members/:id` | Owner `CUSTOMER`, `ADMIN` | Update profile, allergies, or `preferredAssociateId` |
| `POST` | `/family-members/:id/medications` | Owner `CUSTOMER`, `ADMIN` | Add/update active medication (feeds Gap Snapshot diff) |
| `GET` | `/family-members/:id/gap-snapshot` | Owner `CUSTOMER`, Assigned `ASSOCIATE`, `ADMIN` | Compute 15-day pre-visit Gap Snapshot |

### Bookings & Care Packs (`/bookings`)
| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/bookings` | `CUSTOMER` | Book `SINGLE_VISIT`, `MONTHLY_2_VISITS`, or `MONTHLY_3_VISITS` pack |
| `GET` | `/bookings` | `CUSTOMER`, `ADMIN` | List bookings with pagination & status filters |
| `GET` | `/bookings/:id` | Owner `CUSTOMER`, Assigned `ASSOCIATE`, `ADMIN` | Fetch single visit booking details |
| `POST` | `/bookings/:id/cancel` | Owner `CUSTOMER`, `ADMIN` | Cancel scheduled visit |

### Associate Visits & Clinical Workflows (`/visits`)
| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/visits/assigned` | Approved `ASSOCIATE` | List visits assigned to current associate |
| `GET` | `/visits/:id/gap-snapshot` | Assigned `ASSOCIATE`, `ADMIN` | Pre-visit 15-day Gap Snapshot |
| `POST` | `/visits/:id/check-in` | Assigned `ASSOCIATE` | GPS geofence check-in (`<= 250m`) |
| `POST` | `/visits/:id/vitals` | Assigned `ASSOCIATE` | Record clinical vitals |
| `POST` | `/visits/:id/medication-audits` | Assigned `ASSOCIATE` | Submit per-medication adherence audits |
| `POST` | `/visits/:id/check-out` | Assigned `ASSOCIATE` | GPS check-out + mandatory handover note |
| `POST` | `/visits/:id/care-summary/generate` | Assigned `ASSOCIATE`, `ADMIN` | Generate PII-sanitized Gemini care summary draft |
| `POST` | `/visits/:id/care-summary/review` | Assigned `ASSOCIATE`, `ADMIN` | Edit, review, and publish summary to family |

### Associates, Admin Operations, Payments & SOS
| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/associates/me` | `ASSOCIATE` | Get associate profile and KYC status |
| `PUT` | `/associates/me` | `ASSOCIATE` | Update Pune service zones, languages, availability |
| `POST` | `/associates/me/verification-docs/upload-url` | `ASSOCIATE` | Request private S3/MinIO presigned upload URL |
| `POST` | `/associates/me/verification-docs` | `ASSOCIATE` | Register uploaded verification document key |
| `GET` | `/admin/associates` | `ADMIN` | List associates filtered by verification status |
| `PATCH` | `/admin/associates/:id/verification` | `ADMIN` | Approve/reject associate & record police clearance ref |
| `POST` | `/admin/visits/:id/assign` | `ADMIN` | Assign an `APPROVED` associate (prefers `preferredAssociateId`) |
| `POST` | `/payments/orders` | `CUSTOMER` | Create Razorpay order for a Care Pack |
| `POST` | `/payments/webhook/razorpay` | Signed Webhook | Verify HMAC-SHA256 signature, capture payment, issue GST invoice |
| `POST` | `/sos` | `CUSTOMER`, `ASSOCIATE`, `ADMIN` | Trigger multi-channel SOS escalation |
| `GET` | `/sos` | `ADMIN`, involved users | List active/recent SOS alerts |
| `POST` | `/sos/:id/resolve` | `ADMIN` | Resolve or mark SOS alert with resolution notes |
