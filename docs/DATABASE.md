# CareBridge V1 — Database Architecture (MySQL 8.0 + Prisma)

## 1. Design Principles
- **Engine**: MySQL 8.0 (`utf8mb4_unicode_ci`), managed via Prisma ORM migrations in [schema.prisma](file:///c:/Users/rites/OneDrive/Desktop/CareBridge_Project/apps/backend/prisma/schema.prisma).
- **Primary Keys**: UUID (`CHAR(36)`) across all 37 relational tables.
- **Monetary Precision**: All INR amounts use `@db.Decimal(10, 2)` (subtotal, CGST, SGST, tax, total, refund).
- **GPS Precision**: All coordinates use `@db.Decimal(10, 7)` for `latitude` and `longitude`.
- **Soft Deletes & Optimistic Locking**: Core profiles (`User`, `CustomerProfile`, `FamilyMember`, `CustomerAddress`, `AssociateProfile`, `CarePlan`) carry `deletedAt DateTime?`. `Booking` and `Visit` carry `version Int @default(1)` for optimistic concurrency control.
- **Care Continuity & Pack Linking**: `Booking` rows belonging to a monthly bundle share `recurrenceGroupId` and `packCycleMonth` (`YYYY-MM`). `FamilyMember.preferredAssociateId` tracks the family's continuity preference.

## 2. Entity Relationship Overview

```mermaid
erDiagram
    User ||--o{ UserSession : has
    User ||--o{ RefreshToken : owns
    User ||--o| CustomerProfile : "customer"
    User ||--o| AssociateProfile : "associate"
    CustomerProfile ||--o{ FamilyMember : sponsors
    CustomerProfile ||--o{ CustomerAddress : has
    AssociateProfile ||--o{ FamilyMember : "preferredAssociate"
    AssociateProfile ||--o{ AssociateDocument : submits
    AssociateProfile ||--o{ AssociateAvailability : schedules
    AssociateProfile ||--o{ AssociateVerification : undergoes
    CareService ||--o{ CarePlan : backs
    CarePlan ||--o{ CarePlanTask : defines
    FamilyMember ||--o{ Booking : receives
    Booking ||--o| Visit : executes
    Visit ||--o{ VisitTask : tracks
    Visit ||--o{ VisitLocation : geofences
    Visit ||--o{ VitalRecord : measures
    Visit ||--o{ MedicationRecord : documents
    Visit ||--o{ SosEvent : escalates
    Visit ||--o| AiSummary : summarizes
    Payment ||--o| Invoice : issues
    Payment ||--o{ Refund : refunds
```

## 3. Normalized Model Inventory (37 Models)
| Domain Group | Models |
| :--- | :--- |
| **Account & Security** | `User`, `UserSession`, `RefreshToken`, `ConsentRecord`, `AuditLog` (append-only) |
| **Customer & Family** | `CustomerProfile`, `FamilyMember`, `CustomerAddress` |
| **Associate & Verification** | `AssociateProfile`, `AssociateDocument`, `AssociateAvailability`, `AssociateVerification` |
| **Care Services & Plans** | `CareService`, `CarePlan`, `CarePlanTask` |
| **Bookings & Assignments** | `Booking` (`version`), `BookingStatusHistory`, `BookingAssignment` |
| **Visits & Observations** | `Visit` (`version`), `VisitTask`, `VisitNote`, `VisitPhoto`, `VisitLocation`, `VitalRecord`, `MedicationRecord` (documentation only) |
| **Emergency (SOS)** | `SosEvent`, `SosNotification`, `SosAcknowledgement` |
| **Payments & Billing** | `Payment`, `Invoice`, `Refund` |
| **Communication** | `Notification`, `NotificationPreference`, `DeviceToken` |
| **AI Governance** | `AiRequest`, `AiSummary`, `AiReviewRecord` |

## 4. Local Dev Seed Data (`prisma/seed.ts`)
Idempotent seeding via `upsert` with `argon2id` password hashes:
- **Admin**: `admin@carebridge.in` / `Admin@12345`
- **Customer**: `rohan.sharma@example.com` / `Customer@12345` (with `Madhukar Sharma` in Kothrud, Pune, local emergency contact, active `CarePlan`, past completed visit + upcoming pack visits)
- **Associates**:
  - `priya.nair@carebridge.in` / `Associate@12345` (`APPROVED`, preferred associate for Madhukar Sharma)
  - `amit.kulkarni@carebridge.in` / `Associate@12345` (`DOCUMENTS_SUBMITTED`, pending verification)
- **Care Services**: Essential Wellness Check-in (2 hrs), Companionship & Mobility Care (4 hrs), Post-Hospital Recovery Support (6 hrs), Monthly 3-Visit Wellness Pack.
