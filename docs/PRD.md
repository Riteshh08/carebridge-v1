# CareBridge V1 — Product Requirements Document (PRD)

## 1. Executive Summary
**CareBridge** is a managed eldercare platform built for Indian families where adult children (often living in another city or busy with work) book vetted, trained care associates to visit their elderly parents **2 to 3 times per month** for periodic wellness check-ins, vitals and medication audits, companionship, and respite care.

V1 launches exclusively in **Pune, Maharashtra, India** (`DEFAULT_CITY=Pune`).

## 2. Target Users & Roles
1. **Family Customer (`CUSTOMER`)** — Adult children or primary family sponsors who onboard elderly parents, manage medication lists and local emergency contacts, purchase single visits or monthly care packs, receive care summaries, and monitor vitals trends.
2. **Care Associate (`ASSOCIATE`)** — Vetted caregivers who complete multi-step document & police verification, review pre-visit Gap Snapshots, perform GPS-verified check-in/check-out, log vitals and medication audits (with offline queue support), and trigger SOS if an emergency occurs on-site.
3. **Operations Admin (`ADMIN`)** — Internal CareBridge Pune operations coordinators who verify associate credentials, assign associates to bookings (prioritizing caregiver continuity), monitor active visits, review AI-drafted care summaries, and manage SOS escalations.

## 3. Core Domain Differentiators (2–3 Visits/Month Cadence)
1. **Caregiver Continuity (`preferredAssociateId`)**: Because visits occur every 10–15 days, elderly parents build trust slowly. Each `FamilyMember` tracks a `preferredAssociateId`, and the Admin assignment workflow surfaces and prioritizes that associate.
2. **Pre-Visit 15-Day "Gap Snapshot"**: Before checking in, the associate receives a consolidated handover view containing:
   - Previous visit's handover note
   - Medications or allergies added/updated by the family since the last visit
   - Recent vitals trend readings
   - Open action flags (e.g., missed refills or follow-up notes)
3. **Single & Monthly Care Packs**:
   - `SINGLE_VISIT`: 1 scheduled visit
   - `MONTHLY_2_VISITS`: 2 scheduled visits in a `packCycleMonth` (`YYYY-MM`) linked via `recurrenceGroupId`
   - `MONTHLY_3_VISITS`: 3 scheduled visits in a `packCycleMonth` (`YYYY-MM`) linked via `recurrenceGroupId`
4. **Trust & On-Ground Safety**:
   - Multi-step associate verification (`AADHAAR`, `PAN`, `POLICE_CLEARANCE`, training certificates, selfie) before receiving assignments (`APPROVED` status required).
   - GPS geofence check-in/check-out (default radius: 250 meters from `FamilyMember` coordinates).
   - Mandatory **Local On-Ground Emergency Contact** (neighbor or nearby relative) per elderly parent for multi-channel SOS escalation alongside the paying customer and CareBridge Ops.

## 4. Three Connected Applications
| App | Workspace Path | Users | Core Capabilities |
| :--- | :--- | :--- | :--- |
| Family Mobile App | `apps/family-mobile` | `CUSTOMER` | Parent onboarding, meds & allergy updates, Care Pack booking & Razorpay payment, GST invoices, visit tracking, vitals trends, published care summaries, SOS alerts |
| Associate Mobile App | `apps/associate-mobile` | `ASSOCIATE` | Document upload & verification tracking, assigned schedule, Gap Snapshot reader, GPS check-in/out, vitals & med audit logging (offline-resilient), SOS trigger |
| Admin Web Dashboard | `apps/admin-web` | `ADMIN` | Associate KYC & police verification queue, continuity-first visit dispatch, live visit monitor, AI summary review & publish, SOS command center, payment/invoice ledger |

## 5. Non-Functional Requirements
- **Security**: JWT access/refresh rotation, RBAC + strict object-level ownership checks, private S3 presigned URLs, PII sanitization before Gemini API calls.
- **Reliability**: Offline mutation persistence in Associate Mobile App for basement/low-connectivity apartment visits; transactional MySQL 8.0 operations via Prisma.
- **Compliance & Localization**: INR currency (`paise` integer accounting), 18% GST invoicing (`CGST` + `SGST`), `Asia/Kolkata` timezone defaults, Pune-only city validation in V1.
