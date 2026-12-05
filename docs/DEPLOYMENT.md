# CareBridge V1 — Deployment & Operations Guide

## 1. Local Development Setup

### Prerequisites
- Node.js `>= 22.0.0`
- pnpm `>= 9.0.0`
- Docker & Docker Compose

### Step-by-Step Local Bootstrap
1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
2. Start local backing services (MySQL 8.0, MinIO private object storage, Mailpit SMTP):
   ```bash
   pnpm infra:up
   ```
   - **MySQL 8.0**: `localhost:3306` (`carebridge` database)
   - **MinIO S3 API / Console**: `http://localhost:9000` / `http://localhost:9001` (auto-creates private bucket `carebridge-private`)
   - **Mailpit SMTP / Web UI**: `localhost:1025` / `http://localhost:8025`
3. Install dependencies and build shared packages:
   ```bash
   pnpm install
   pnpm build
   ```
4. Run quality gates:
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   ```

## 2. Production Topology (V1 — Pune Region)
- **Backend (`apps/backend`)**: Node.js 22 LTS container deployed to Cloud Run / ECS / Railway (`ap-south-1` Mumbai for lowest latency to Pune). Run `prisma migrate deploy` as a pre-deploy release step.
- **Database**: Managed MySQL 8.0 (Amazon RDS / Cloud SQL in `ap-south-1`) with automated daily snapshots, point-in-time recovery, and TLS required.
- **Object Storage**: AWS S3 or Cloudflare R2 private bucket (`S3_FORCE_PATH_STYLE=false`, server-side encryption enabled, public access blocked).
- **Admin Web (`apps/admin-web`)**: Static Vite build deployed behind CloudFront / Cloudflare Pages / Vercel with `VITE_API_BASE_URL` pointing to the production backend.
- **Mobile Apps (`apps/family-mobile`, `apps/associate-mobile`)**: Built and distributed via **Expo EAS Build** (`preview` APK/TestFlight and `production` Play Store / App Store profiles) with `EXPO_PUBLIC_API_BASE_URL`.

## 3. Operational Monitoring & Backups
- **Error Tracking**: Configure `SENTRY_DSN` in backend and frontend builds.
- **Health Checks**: `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (verifies MySQL + storage connectivity).
- **SOS Runbook**: Ops team monitors the Admin Web SOS Command Center continuously; backup SMS/Voice escalation routes to `OPS_ESCALATION_PHONE` if an alert is unacknowledged.
