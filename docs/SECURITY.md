# CareBridge V1 — Security Architecture & Controls

## 1. Authentication & Session Security
- **Password Hashing**: `bcrypt` with cost factor `>= 12` (never logged or returned in DTOs).
- **Short-Lived Access Tokens**: JWT (`15m` expiry) signed with `JWT_ACCESS_SECRET`.
- **Rotating Refresh Tokens**: Opaque/JWT refresh tokens (`30d` expiry) stored as SHA-256 hashes in `refresh_tokens`. Every refresh rotates the token and revokes the previous token; reuse of a revoked token invalidates the user's token family.
- **Mobile Storage**: Family & Associate apps store tokens exclusively in `expo-secure-store` (OS Keychain / Keystore), never plain `AsyncStorage`.

## 2. Authorization: RBAC + Object-Level (IDOR) Enforcement
Role checks alone are insufficient. Every service method enforces **object-level ownership**:
- `CUSTOMER`: Can access only `FamilyMember`, `VisitBooking`, `PaymentTransaction`, `GstInvoice`, and `SosAlert` records where `customerId === req.user.id`.
- `ASSOCIATE`: Can access only `VisitBooking`, `GapSnapshot`, and `FamilyMember` summary data for visits explicitly assigned to `associateId === req.user.associateProfileId`. Unapproved associates (`verificationStatus !== 'APPROVED'`) are blocked from assignment and visit execution endpoints (`VERIFICATION_REQUIRED`).
- `ADMIN`: Full operational access across Pune, with every sensitive action (`PATCH /admin/associates/:id/verification`, `POST /admin/visits/:id/assign`, `POST /sos/:id/resolve`) recorded in `audit_logs`.

## 3. Private Document & Media Storage
- Verification documents (`AADHAAR`, `PAN`, `POLICE_CLEARANCE`, certificates, selfies) are uploaded directly to a **private** S3/MinIO bucket using short-lived presigned `PUT` URLs (`300s` TTL).
- Public bucket access is disabled (`mc anonymous set none`). Admin review views fetch short-lived presigned `GET` URLs only after `ADMIN` authorization passes.
- Allowed MIME types (`image/jpeg`, `image/png`, `application/pdf`) and max size (`10 MB`) are enforced at presign time.

## 4. AI Safety & PII Sanitization (Google Gemini)
- `@google/genai` is invoked **exclusively on the backend** (`apps/backend`); API keys are never shipped to mobile or web clients.
- Before calling Gemini to draft a post-visit Care Summary:
  - Direct identifiers (full names, phone numbers, street addresses, Aadhaar/PAN references, emails) are stripped/pseudonymized (e.g., `"Care Recipient"` instead of parent's name).
  - Prompts constrain output to factual, non-diagnostic wellness observations.
- **Human-in-the-Loop Gate**: Gemini outputs are saved as drafts (`reviewedByAssociate: false`, `reviewedByOps: false`). A summary cannot be published to the family (`publishedToFamilyAt`) until reviewed and approved by the Associate or Pune Ops Admin.

## 5. Payment & Webhook Integrity
- Razorpay webhook endpoints verify the raw request body using `crypto.timingSafeEqual` against HMAC-SHA256 (`RAZORPAY_WEBHOOK_SECRET`) before marking orders `CAPTURED` or issuing GST invoices.
- Booking confirmation and payment capture execute inside Prisma database transactions with idempotency checks on `razorpayOrderId` / `razorpayPaymentId`.

## 6. API Hardening & Observability
- Helmet security headers, strict CORS origin allowlist (`CORS_ORIGINS`), Express JSON body limits, and rate limiting on `/auth/*` and `/sos`.
- Pino structured logging with automatic redaction of `authorization`, `password`, `refreshToken`, and `aadhaar` fields.
