# DineLy — Deployment Architecture

> **Document type:** Deployment, CI/CD, and infrastructure design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Environments

| Environment | Purpose | Branch | URL Pattern |
|---|---|---|---|
| Local | Developer machines | Any | `localhost` |
| Development | Integration testing | `develop` | `*.dinely-dev.com` |
| Staging | Pre-production validation | `main` | `*.dinely-staging.com` |
| Production | Live platform | Tagged releases | `*.dinely.com` |

---

## 2. Environment Architecture

### Local Development

```yaml
# docker-compose.yml (development only)
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: dinely_dev
      POSTGRES_USER: dinely
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    ports: ["5432:5432"]
    volumes: ["postgres_data:/var/lib/postgresql/data"]

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ${REDIS_PASSWORD}
    ports: ["6379:6379"]
```

Developers run the NestJS API with `pnpm dev` (ts-node or tsx watch). Frontend apps run on separate ports.

### Production Architecture

```
Internet → Cloudflare (CDN + WAF + DDoS protection)
             │
         Load Balancer
             │
    ┌────────┴────────┐
    │                 │
 API Instance 1   API Instance 2   (horizontal scaling)
    └────────┬────────┘
             │
    ┌────────┴──────────────┐
    │                       │
 PostgreSQL             Redis Cluster
 (primary + read replica)
```

---

## 3. Deployment Targets

### Backend (NestJS API)

**Platform:** Railway, Render, or AWS ECS Fargate (choice based on cost/complexity)
- MVP recommendation: **Railway** (simple deployment, good DX, affordable)
- Production scale: **AWS ECS Fargate** with ECR for container images

**Container:** Docker multi-stage build
```dockerfile
# Dockerfile (apps/api)
FROM node:20-alpine AS builder
WORKDIR /app
COPY . .
RUN corepack enable pnpm && pnpm install --frozen-lockfile
RUN pnpm --filter @dinely/api build

FROM node:20-alpine AS production
WORKDIR /app
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/api/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules
ENV NODE_ENV=production
CMD ["node", "dist/main.js"]
```

### Frontend (Next.js apps)

**Platform:** Vercel (optimal for Next.js)
- Three separate Vercel projects: `customer`, `restaurant`, `admin`
- Each automatically deploys from corresponding branch/tag
- Preview deployments on every PR

### Database

**Platform:** Supabase (PostgreSQL with managed hosting, free tier available)
- Or: Neon (serverless PostgreSQL, generous free tier)
- Or: AWS RDS PostgreSQL (production at scale)
- Connection pooling: PgBouncer (built-in at Supabase/Neon) or separate

### Redis

**Platform:** Upstash Redis (serverless, pay-per-request, free tier)
- Or: Railway Redis
- Or: AWS ElastiCache (production)

### File Storage

**Platform:** Cloudflare R2

---

## 4. CI/CD Pipeline

### GitHub Actions Workflows

```
.github/workflows/
├── ci.yml          # Runs on every PR: lint + type-check + test
├── deploy-dev.yml  # Deploys to dev on push to develop
├── deploy-staging.yml # Deploys to staging on push to main
└── deploy-prod.yml # Deploys to production on release tag
```

### CI Pipeline (runs on every PR)

```yaml
# .github/workflows/ci.yml
name: CI
on: [pull_request]

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }

      - run: pnpm install --frozen-lockfile

      - name: Type check
        run: pnpm turbo typecheck

      - name: Lint
        run: pnpm turbo lint

      - name: Unit tests
        run: pnpm turbo test:unit

      - name: Integration tests
        run: pnpm --filter @dinely/api test:integration
        env:
          DATABASE_URL: postgresql://...  # Testcontainers spins up DB

      - name: Build check
        run: pnpm turbo build
```

### Deployment Pipeline (production)

```yaml
# .github/workflows/deploy-prod.yml
name: Deploy Production
on:
  push:
    tags: ['v*']

jobs:
  deploy:
    steps:
      - Run full CI suite (tests must pass)
      - Build Docker image
      - Push to registry (ECR or Docker Hub)
      - Run database migrations:
          run: pnpm --filter @dinely/api prisma migrate deploy
          env: { DATABASE_URL: ${{ secrets.PROD_DATABASE_URL }} }
      - Deploy new container image
      - Run smoke tests against production
      - Notify on success/failure (Slack/email)
```

---

## 5. Database Migrations

**Migration command:** `prisma migrate deploy`
- Applied automatically in CI/CD pipeline before new container starts
- Never run migrations manually in production
- Every migration file reviewed before merging to main

**Migration safety rules:**
1. New columns must have defaults or be nullable (backward compatible)
2. Removing a column: deprecate in code first (one deploy), then remove in second deploy
3. Renaming a column: add new column, migrate data, remove old (three-step process)
4. Adding NOT NULL columns to existing tables: add nullable first, backfill, then add NOT NULL constraint

**Rollback strategy:** Each migration has a corresponding `down` migration documented in a separate file (not Prisma-managed — manual rollback script). Test rollback in staging before production.

---

## 6. Environment Variables Specification

### apps/api/.env.example

```bash
# Application
NODE_ENV=production
PORT=3001
API_BASE_URL=https://api.dinely.com

# Database
DATABASE_URL=postgresql://user:password@host:5432/dinely_production

# Redis
REDIS_URL=rediss://user:password@host:6380

# JWT
JWT_SECRET=<256-bit-random-string>
JWT_EXPIRY=15m
REFRESH_TOKEN_EXPIRY=7d

# Encryption (for Razorpay key_secret storage)
ENCRYPTION_KEY=<32-byte-hex-string>
ENCRYPTION_IV_LENGTH=16

# Razorpay (platform-level, if using single account)
RAZORPAY_KEY_ID=rzp_live_...
RAZORPAY_KEY_SECRET=<secret>
RAZORPAY_WEBHOOK_SECRET=<webhook-secret>

# File Storage (Cloudflare R2)
STORAGE_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
STORAGE_ACCESS_KEY_ID=<r2-access-key>
STORAGE_SECRET_ACCESS_KEY=<r2-secret>
STORAGE_BUCKET_NAME=dinely-assets
STORAGE_PUBLIC_URL=https://cdn.dinely.com

# Email
RESEND_API_KEY=re_...
EMAIL_FROM=noreply@dinely.com

# Sentry
SENTRY_DSN=https://...@sentry.io/...

# Frontend URLs (for CORS and email links)
CUSTOMER_APP_URL=https://app.dinely.com
RESTAURANT_APP_URL=https://dashboard.dinely.com
ADMIN_APP_URL=https://admin.dinely.com
```

### apps/customer/.env.example

```bash
NEXT_PUBLIC_API_URL=https://api.dinely.com/api/v1
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_...  # Public key only — safe for frontend
```

### apps/restaurant/.env.example

```bash
NEXT_PUBLIC_API_URL=https://api.dinely.com/api/v1
```

### apps/admin/.env.example

```bash
NEXT_PUBLIC_API_URL=https://api.dinely.com/api/v1
```

---

## 7. Secrets Management

**MVP:** GitHub Actions secrets + environment variables on hosting platform (Railway/Vercel)

**Production-grade:** HashiCorp Vault or AWS Secrets Manager

Rules:
- Never commit `.env` files
- Never log environment variables
- Rotate secrets quarterly (or immediately on suspected breach)
- Separate secrets per environment (prod secrets never in dev)

---

## 8. Health Checks

```
GET /health              → 200 { status: "ok", uptime: 12345 }
GET /health/db           → 200 { status: "ok", latency: 2ms }
GET /health/redis        → 200 { status: "ok", latency: 1ms }
GET /health/ready        → 200 when all dependencies are healthy
GET /health/live         → 200 always (container liveness check)
```

Used by load balancer and container orchestration for health monitoring.

---

## 9. Rollback Strategy

**API:** Docker images tagged by git commit SHA. Rollback = re-deploy previous image tag (< 5 minutes).

**Database:** Migration rollback scripts prepared alongside every migration. Tested in staging. Applied manually if needed (rare — most migrations are additive).

**Frontend:** Vercel instant rollback to any previous deployment.

---

## 10. Monitoring and Alerting

| Tool | Purpose | Alert on |
|---|---|---|
| Sentry | Error tracking | Unhandled exceptions, payment failures |
| Pino logs → CloudWatch/Datadog | Structured logging | Error rate > 1%, 5xx rate > 0.1% |
| PostgreSQL metrics | DB health | Connection count, slow queries, disk usage |
| Redis metrics | Cache health | Memory usage > 80%, connection errors |
| Uptime monitor (BetterUptime or similar) | API availability | Any 5xx from health check |

---

## 11. Performance Targets

| Metric | Target |
|---|---|
| API response time (p95) | < 300ms |
| Menu load time (cold cache) | < 500ms |
| Menu load time (warm cache) | < 50ms |
| Order creation time | < 1000ms |
| QR validation time | < 100ms |
| Dashboard page load | < 2s |
| Customer app first load (mobile) | < 3s |

---

## 12. Pre-Deploy Checklist

Before every production deployment:
- [ ] All CI tests pass
- [ ] Migration reviewed and tested on staging
- [ ] Rollback plan documented
- [ ] Environment variables updated if new variables added
- [ ] Breaking API changes versioned appropriately
- [ ] Smoke tests pass on staging
- [ ] No pending security vulnerabilities in dependencies
