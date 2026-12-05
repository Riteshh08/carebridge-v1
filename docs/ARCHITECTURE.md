# CareBridge V1 — System Architecture

## 1. High-Level Architecture
CareBridge uses a **pnpm workspaces + Turborepo** monorepo housing **three frontend applications**, **one modular monolith backend**, **three shared TypeScript packages**, and **one MySQL 8.0 database**.

```mermaid
flowchart LR
    FM["Family Mobile App\n(Expo / React Native)"] --> API
    AM["Associate Mobile App\n(Expo / React Native + Offline Queue)"] --> API
    AW["Admin Web Dashboard\n(React 19 + Vite + Tailwind)"] --> API

    subgraph Backend ["apps/backend (Node.js 22 + Express + Prisma)"]
        API["REST API (/api/v1)\nAuth + RBAC + Zod"]
        SVC["Domain Services\n(Bookings, Visits, Gap Snapshot, SOS)"]
        ADP["External Adapters"]
        API --> SVC --> ADP
    end

    SVC --> MYSQL[("MySQL 8.0")]
    ADP --> S3[("MinIO / S3\nPrivate Bucket")]
    ADP --> GEM["Google Gemini API\n(@google/genai, PII-Sanitized)"]
    ADP --> PAY["Razorpay Orders & Webhooks"]
    ADP --> NOTIF["FCM / APNs / SMS / Voice / Mailpit"]
```

## 2. Monorepo Structure
- `apps/backend`: Node.js 22 LTS, Express, TypeScript, Prisma ORM, Pino logging, Swagger/OpenAPI (`/api/docs`), Vitest integration tests.
- `apps/family-mobile`: Expo SDK 52+, Expo Router, TanStack Query, Zustand, SecureStore, Notifications, Location, Image Picker.
- `apps/associate-mobile`: Expo SDK 52+, Expo Router, TanStack Query with offline mutation persistence, Zustand, SecureStore, Location, Camera.
- `apps/admin-web`: React 19, Vite, React Router, TanStack Query, Tailwind CSS, React Hook Form + Zod.
- `packages/shared-types`: Single source of truth for DTOs, enums, error codes, and API response envelopes.
- `packages/shared-validation`: Shared Zod schemas consumed by backend validators and frontend/mobile forms.
- `packages/api-client`: Fetch-based typed HTTP client with single-flight automatic JWT refresh.

## 3. Backend Modular Monolith Pattern
Every backend domain module follows a strict layered flow:
`Route -> Middleware (Auth, RBAC, Validation) -> Controller -> Service -> Prisma -> MySQL`

External providers are abstracted behind adapter interfaces so local development runs cleanly without paid third-party credentials:
1. **Storage Adapter**: AWS SDK v3 S3 client targeting MinIO locally (`S3_FORCE_PATH_STYLE=true`) and S3/R2 in production, generating short-lived presigned URLs.
2. **AI Care Summary Adapter**: Uses `@google/genai` strictly on the backend after stripping direct PII (names replaced with anonymized labels, phone/address/IDs removed). Outputs are stored as drafts requiring human review (`reviewedByAssociate` / `reviewedByOps`) before publishing to families.
3. **Payments Adapter**: Razorpay order creation & HMAC-SHA256 webhook verification with a sandbox fallback and deterministic GST calculation (18% split into 9% CGST + 9% SGST for intra-state Maharashtra).
4. **Notification & SOS Escalation Adapter**: Expo Push / FCM / APNs for standard alerts; SMTP (Mailpit locally) for transactional email/invoices; SMS + Voice escalation adapter for SOS alerts to local emergency contacts, family customers, and Pune Ops.

## 4. Visit Lifecycle & Geofence Flow
```mermaid
sequenceDiagram
    participant C as Customer (Family App)
    participant A as Admin (Web)
    participant S as Associate (Mobile App)
    participant B as Backend + MySQL

    C->>B: POST /bookings (MONTHLY_3_VISITS, preferredAssociateId)
    B-->>C: CarePack + Razorpay Order
    C->>B: Payment Captured Webhook
    A->>B: POST /admin/visits/:id/assign (prioritizes preferredAssociateId)
    S->>B: GET /visits/:id/gap-snapshot (15-day handover + med diffs + vitals)
    S->>B: POST /visits/:id/check-in (GPS lat/lng)
    B->>B: Haversine distance <= 250m check
    S->>B: POST /visits/:id/vitals & /medication-audits
    S->>B: POST /visits/:id/check-out (handoverNote + GPS)
    B->>B: Generate PII-sanitized AI Care Summary draft
    A->>B: POST /visits/:id/care-summary/review (approveAndPublish: true)
    B-->>C: Push notification + published summary
```
