# DineLy — Architecture

> **Document type:** Architecture overview and technology stack
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. What DineLy Is

DineLy is a multi-tenant SaaS platform that gives restaurants a digital ordering layer. Customers scan a QR code at a table and are taken directly to a mobile-optimised digital menu — no app download required. They browse, customise, and place orders which appear live in the restaurant's dashboard. Restaurants manage menus, availability, promotions, loyalty, and orders from a dedicated web dashboard. DineLy administrators manage the overall SaaS platform.

Three distinct application surfaces exist:

| Surface | User | Primary Function |
|---|---|---|
| Customer App | Diner at a restaurant table | Scan QR → browse menu → customise → order → track → pay → earn loyalty |
| Restaurant Dashboard | Restaurant owner / staff | Manage menu, tables, orders, offers, loyalty, analytics |
| DineLy Admin | DineLy internal team | Manage restaurants, subscriptions, trials, platform settings |

---

## 2. Architecture Decision: Modular Monolith

### Why Not Microservices

Microservices introduce distributed-systems complexity that is unjustified at MVP scale:

- Network latency between services for simple domain calls (e.g., menu → orders → pricing)
- Distributed transactions become necessary for critical flows (order creation + payment + loyalty in one atomic unit)
- Operational overhead: separate deployment pipelines, service discovery, inter-service auth
- Debugging and tracing require substantial tooling investment
- Team size does not justify the boundary overhead

### Why Not a Simple Monolith

An unstructured monolith accumulates coupling over time:

- No enforcement of domain boundaries
- No clear path to extract services later if needed
- Harder to reason about responsibility

### Why Modular Monolith

A modular monolith gives:

- Clean domain boundaries enforced at the code level (NestJS module system)
- Single deployment unit — simple to operate, debug, and scale vertically
- Atomic transactions across domain boundaries where required
- In-process event bus for asynchronous communication without network failure modes
- Any module can be extracted to a standalone service later if horizontal scaling demands it
- All the developer productivity of a monolith with architectural discipline

**Decision: Modular Monolith backend using NestJS.** See [ADR-001](adr/ADR-001-architecture.md).

---

## 3. System Components

```
┌─────────────────────────────────────────────────────────────────────┐
│                          DineLy Platform                            │
│                                                                     │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────────┐   │
│  │  Customer App  │  │ Restaurant App │  │   Admin App        │   │
│  │  (Next.js PWA) │  │  (Next.js)     │  │   (Next.js)        │   │
│  └───────┬────────┘  └───────┬────────┘  └────────┬───────────┘   │
│          │                   │                     │               │
│          └───────────────────┴─────────────────────┘               │
│                              │                                      │
│                    ┌─────────▼──────────┐                          │
│                    │   NestJS API       │                          │
│                    │   (REST/SSE)       │                          │
│                    │                   │                           │
│                    │  ┌─────────────┐  │                           │
│                    │  │  Auth       │  │                           │
│                    │  │  Tenant     │  │                           │
│                    │  │  Menu       │  │                           │
│                    │  │  Orders     │  │                           │
│                    │  │  Payments   │  │                           │
│                    │  │  Loyalty    │  │                           │
│                    │  │  Offers     │  │                           │
│                    │  │  Upsell     │  │                           │
│                    │  │  Analytics  │  │                           │
│                    │  │  Admin      │  │                           │
│                    │  └─────────────┘  │                           │
│                    └─────────┬─────────┘                           │
│                              │                                      │
│          ┌───────────────────┼───────────────────┐                 │
│          │                   │                   │                 │
│  ┌───────▼──────┐  ┌────────▼───────┐  ┌────────▼──────┐         │
│  │  PostgreSQL  │  │    Redis       │  │  R2/S3         │         │
│  │  (primary    │  │  (cache +      │  │  (image        │         │
│  │   database)  │  │   queues +     │  │   storage)     │         │
│  └──────────────┘  │   sessions)    │  └───────────────┘         │
│                    └────────────────┘                              │
│                                                                     │
│  External:  Razorpay (payments) · Resend/SES (email)              │
│             Sentry (errors) · BullMQ jobs (background)             │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 4. Component Responsibilities

### 4.1 NestJS Backend API

**Responsibility:**
- All business logic
- Authentication and authorization
- Tenant context enforcement
- Data validation
- Price calculation (server-side, canonical)
- Order state machine
- Payment verification
- Loyalty calculation
- Discount/coupon validation
- Real-time order events (SSE)

**Must NOT be responsible for:**
- Image resizing (handled by storage layer / client-side before upload)
- Email rendering infrastructure (delegated to Resend/SES)
- Static file serving in production (CDN handles this)

### 4.2 PostgreSQL 16

**Responsibility:**
- All relational data (restaurants, users, menus, orders, payments, loyalty, etc.)
- ACID transactions for critical operations (order creation, payment recording, loyalty ledger)
- Tenant isolation via `restaurant_id` foreign keys on every tenant-owned table
- JSONB fields only where structure is genuinely variable (e.g., gateway response payloads, dietary tags array)

**Must NOT be responsible for:**
- Caching frequently-read data (Redis handles this)
- Binary large object storage (R2/S3 handles this)
- Session state (Redis handles this)

### 4.3 Redis

**Responsibility:**
- Menu cache (key: `menu:{restaurant_id}`, TTL: 5 minutes)
- Restaurant configuration cache (key: `config:{restaurant_id}`, TTL: 10 minutes)
- Refresh token store (hashed tokens)
- BullMQ job queues (background jobs)
- SSE connection tracking per restaurant
- Rate limiting counters

**Must NOT be responsible for:**
- Persistent data (treat Redis as ephemeral; DB is source of truth)
- Cross-tenant data sharing (cache keys are always tenant-scoped)

### 4.4 Cloudflare R2 / AWS S3

**Responsibility:**
- Menu item images
- Restaurant logos and branding assets
- QR code image files

**Must NOT be responsible for:**
- Serving private/sensitive data (all buckets are public-read for images; private where required)
- Storing database records

### 4.5 Customer App (Next.js)

**Responsibility:**
- Mobile-first PWA experience
- QR scan → menu → cart → order → track → payment
- Branded per restaurant (colors, logo from restaurant config)
- Offline-capable menu browsing (cached menu data)

**Must NOT be responsible for:**
- Price calculation (display only; backend is canonical)
- Availability enforcement (display only; backend validates)
- Tenant identification (from QR token via API)

### 4.6 Restaurant Dashboard (Next.js)

**Responsibility:**
- Menu management UI
- Table and QR management
- Live order board (SSE connection)
- Order status management
- Offers, coupons, loyalty, upsell configuration
- Restaurant settings and analytics

### 4.7 DineLy Admin (Next.js)

**Responsibility:**
- Restaurant onboarding and management
- Subscription plan management
- Trial and access key management
- Platform analytics
- Audit log viewer
- Support tooling

### 4.8 BullMQ (Background Jobs)

**Responsibility:**
- Trial expiry processing (daily cron)
- Subscription renewal reminders
- Email notification queue
- Analytics aggregation (if needed)
- QR image generation queue (if heavy load)

**Must NOT be responsible for:**
- Synchronous request-critical operations

### 4.9 Razorpay

**Responsibility:**
- Payment gateway for online orders
- UPI, cards, net banking, wallets
- Webhook delivery for payment events

**Must NOT be responsible for:**
- Payment status authority (DineLy server-side verifies signatures independently)

---

## 5. Technology Stack

| Layer | Technology | Version | Justification |
|---|---|---|---|
| Backend framework | NestJS | 10.x | TypeScript-native, excellent DI, guards/interceptors ideal for RBAC + tenant middleware, module system enforces boundaries |
| Backend language | TypeScript | 5.x | Type safety across full stack, shared types with frontend |
| ORM | Prisma | 5.x | Type-safe migrations, excellent multi-tenant pattern support, readable schema |
| Primary database | PostgreSQL | 16 | ACID, JSON support, excellent full-text search, mature, free, widely hosted |
| Cache / Queue | Redis | 7.x | Industry standard for cache + BullMQ job queues; single dep for two purposes |
| Job queue | BullMQ | 5.x | Built on Redis, TypeScript-native, reliable retry/backoff |
| Frontend framework | Next.js | 14 App Router | SSR for fast initial loads, excellent mobile performance, TypeScript native |
| Frontend language | TypeScript | 5.x | Shared types with backend |
| Styling | Tailwind CSS | 3.x | Utility-first, mobile-first, fast to build with |
| State management | Zustand (client) + TanStack Query (server) | Latest | Lightweight; TanStack Query for server-state caching, Zustand for UI state |
| Auth tokens | JWT (access + refresh) | RFC 7519 | Stateless access tokens; refresh tokens stored in httpOnly cookie |
| Password hashing | bcrypt | cost 12 | Industry standard; cost 12 balances security vs performance |
| File storage | Cloudflare R2 (preferred) or AWS S3 | - | R2: zero egress cost, S3-compatible API. Fallback to S3 if needed |
| Email | Resend | Latest | Modern API, TypeScript SDK, excellent deliverability |
| Payment gateway | Razorpay | v2 API | India-first, UPI+cards+netbanking, webhook support, good Node.js SDK |
| Real-time | Server-Sent Events (SSE) | HTTP/1.1 | One-directional push (server→client) sufficient for order notifications; simpler than WS |
| Monorepo tooling | pnpm workspaces + Turborepo | Latest | Fast installs, incremental builds, task parallelism |
| Error tracking | Sentry | Latest | Production error capture with stack traces |
| Logging | Pino | Latest | Structured JSON logging, low overhead |
| Testing | Vitest + Supertest + Playwright | Latest | Fast unit/integration; Playwright for E2E |
| CI/CD | GitHub Actions | - | Free for public/private, excellent ecosystem |
| Containerisation | Docker + Docker Compose (dev) | Latest | Consistent dev environment |

---

## 6. Multi-Tenancy Strategy

Every tenant-owned entity in the database carries a `restaurant_id` foreign key. The backend enforces isolation at three layers:

1. **JWT layer**: The restaurant's `restaurantId` is embedded in the authenticated user's JWT payload.
2. **Middleware layer**: `TenantMiddleware` extracts `restaurantId` from the JWT and attaches it to the request context.
3. **Repository layer**: `BaseRepository` automatically appends `WHERE restaurant_id = :tenantId` to every query. No query can run without a tenant scope unless the caller holds the `SUPER_ADMIN` role.

See [MULTI-TENANCY.md](MULTI-TENANCY.md) for full design.

---

## 7. Scaling Strategy

### Immediate (1–100 restaurants)

- Single NestJS instance
- Single PostgreSQL instance
- Redis single node
- Horizontal scaling via load balancer if needed (NestJS is stateless; SSE connections require sticky sessions or Redis pub/sub upgrade)
- Read replicas for PostgreSQL at ~50+ restaurants

### Medium term (100–1,000 restaurants)

- PostgreSQL connection pooling via PgBouncer
- Redis Cluster for cache
- Multiple NestJS replicas + sticky sessions for SSE (or upgrade to Redis pub/sub fanout)
- CDN for all static assets and menu images
- Read replica for analytics queries

### Long term (1,000+ restaurants)

- Evaluate extracting high-traffic modules (orders, menu) to separate services
- Introduce dedicated read store for analytics
- Multi-region PostgreSQL read replicas
- Background jobs scaled independently

The modular monolith architecture ensures these extractions can happen module-by-module without rewriting the entire system.

---

## 8. Repository Structure

```
DineLy/
├── apps/
│   ├── api/                          # NestJS backend
│   │   ├── src/
│   │   │   ├── app.module.ts
│   │   │   ├── main.ts
│   │   │   ├── common/               # Guards, filters, interceptors, decorators
│   │   │   ├── config/               # App configuration (env vars)
│   │   │   ├── database/             # Prisma client, migrations
│   │   │   └── modules/              # Domain modules
│   │   │       ├── auth/
│   │   │       ├── users/
│   │   │       ├── restaurants/
│   │   │       ├── tables/
│   │   │       ├── qr-codes/
│   │   │       ├── menu/
│   │   │       ├── orders/
│   │   │       ├── payments/
│   │   │       ├── customers/
│   │   │       ├── loyalty/
│   │   │       ├── offers/
│   │   │       ├── upsell/
│   │   │       ├── analytics/
│   │   │       ├── subscriptions/
│   │   │       ├── access-keys/
│   │   │       ├── notifications/
│   │   │       ├── feedback/
│   │   │       └── admin/
│   │   └── prisma/
│   │       ├── schema.prisma
│   │       └── migrations/
│   ├── customer/                     # Next.js customer PWA
│   │   └── src/
│   │       ├── app/                  # App Router pages
│   │       ├── components/
│   │       ├── hooks/
│   │       └── stores/
│   ├── restaurant/                   # Next.js restaurant dashboard
│   │   └── src/
│   │       ├── app/
│   │       ├── components/
│   │       ├── hooks/
│   │       └── stores/
│   └── admin/                        # Next.js DineLy admin
│       └── src/
│           ├── app/
│           ├── components/
│           └── stores/
├── packages/
│   ├── types/                        # Shared TypeScript types & enums
│   ├── validators/                   # Shared Zod schemas
│   ├── ui/                           # Shared UI components (Radix + Tailwind)
│   └── utils/                        # Shared utility functions
├── docs/                             # Engineering documentation (this folder)
│   └── adr/
├── requirements/                     # Product requirements
├── scripts/                          # Dev/deployment scripts
├── .github/
│   └── workflows/                    # CI/CD pipelines
├── docker-compose.yml                # Local dev: PostgreSQL + Redis
├── turbo.json                        # Turborepo configuration
└── pnpm-workspace.yaml
```

---

## 9. Configuration Hierarchy

```
DineLy Platform Defaults
        ↓ (overridden by)
Subscription Plan Features
        ↓ (overridden by)
Restaurant Configuration
        ↓ (overridden by)
Restaurant Settings (per-feature overrides within plan limits)
```

No restaurant-specific values (prices, names, rules, hours) are present in source code. All values come from the database/configuration system.

See [RESTAURANT-CONFIG.md](RESTAURANT-CONFIG.md) for the complete configuration model.

---

## 10. Assumptions and Open Items

| # | Assumption | Impact | Revisit |
|---|---|---|---|
| A-001 | Currency is INR only for MVP | All prices in INR; no currency conversion logic needed | Post-MVP if expanding internationally |
| A-002 | Single branch per restaurant for MVP | No branch-level data partitioning needed | When multi-branch is requested |
| A-003 | Razorpay is the only online payment gateway for MVP | Payment adapter interface designed but only Razorpay implemented | When a restaurant requests a different gateway |
| A-004 | SSE is sufficient for real-time order notifications | Restaurant dashboard refreshes < 1s typically sufficient | If restaurants report missed orders |
| A-005 | Customer accounts are optional; guest ordering fully supported | Guest sessions are ephemeral; loyalty requires a customer record | - |
| A-006 | Email only for MVP notifications; SMS/WhatsApp deferred | Reduces integration complexity | When customer requests WhatsApp alerts |
| A-007 | Analytics are computed queries, not a separate OLAP store | May become slow at high order volume | When query time > 2s on analytics dashboard |
| A-008 | GST fields exist in DB but GST invoice generation is post-MVP | Tax-aware pricing present; formatted GST invoices deferred | When restaurants request GST compliance invoices |
| A-009 | No native mobile apps; web PWA only | Customer experience depends on mobile browser quality | If customer adoption suffers due to browser limitations |
| A-010 | Image optimization is client-side before upload (compressed < 2MB) | No server-side image processing pipeline needed for MVP | When large restaurant image libraries are reported as slow |
