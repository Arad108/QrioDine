# DineLy — Master Engineering Plan

> **This is the entry point for all engineering documentation.**
> **Last updated:** 2026-08-26
> **Status:** Approved for implementation

---

## What Is DineLy?

DineLy is a multi-tenant SaaS restaurant ordering and operations platform. Restaurants subscribe to DineLy to give their customers a QR-code-based digital ordering experience, while restaurant staff manage menus, orders, and business growth tools through a web dashboard.

**Three application surfaces:**
1. **Customer App** — Mobile-first PWA. QR scan → menu → cart → order → pay → loyalty
2. **Restaurant Dashboard** — Operations management, live orders, menu, analytics
3. **DineLy Admin** — Platform management, subscriptions, onboarding

**Core principle:** Every restaurant is a completely independent tenant. No restaurant-specific values, prices, rules, or configuration exist in source code. Everything is data-driven and configurable.

---

## How to Navigate This Documentation

Start here → Read the documents in the order relevant to your work:

| If you are... | Read first |
|---|---|
| Understanding the product | [PRODUCT-SCOPE.md](PRODUCT-SCOPE.md) |
| Understanding the system | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Designing with the full system picture | [HLD.md](HLD.md) |
| Implementing a module | [LLD.md](LLD.md) |
| Working on the database | [DATABASE.md](DATABASE.md) |
| Working on auth/permissions | [AUTH.md](AUTH.md) |
| Working on APIs | [API.md](API.md) |
| Working on tenant isolation | [MULTI-TENANCY.md](MULTI-TENANCY.md) |
| Working on configuration | [RESTAURANT-CONFIG.md](RESTAURANT-CONFIG.md) |
| Working on orders | [ORDER-SYSTEM.md](ORDER-SYSTEM.md) |
| Working on payments | [PAYMENTS.md](PAYMENTS.md) |
| Working on loyalty | [LOYALTY.md](LOYALTY.md) |
| Working on upselling/offers | [RULE-ENGINE.md](RULE-ENGINE.md) |
| Working on security | [SECURITY.md](SECURITY.md) |
| Writing tests | [TESTING.md](TESTING.md) |
| Setting up deployment | [DEPLOYMENT.md](DEPLOYMENT.md) |
| Planning work | [DEVELOPMENT-PHASES.md](DEVELOPMENT-PHASES.md) |
| Picking up a task | [TASKS.md](TASKS.md) |

---

## Architecture Summary

| Decision | Choice | Rationale |
|---|---|---|
| Architecture | Modular Monolith (NestJS) | Atomic transactions; team size; simple ops; module extraction possible later |
| Database | PostgreSQL 16 + Prisma | ACID; JSONB; shared schema multi-tenancy |
| Multi-tenancy | Shared DB, shared schema | Single migration; dynamic tenant creation; standard SaaS pattern |
| Cache | Redis | Menu cache; BullMQ queues; rate limiting |
| Auth | JWT (15m) + httpOnly refresh (7d) | Stateless access; revocable refresh; XSS-safe cookie |
| Real-time | Server-Sent Events (SSE) | Server-to-client push only; simpler than WebSockets |
| Payments | Razorpay + modular adapter | India-first; UPI+cards; swap-able interface |
| File storage | Cloudflare R2 | Zero egress; S3-compatible |
| Background jobs | BullMQ on Redis | NestJS native; reliable; same Redis instance |
| Frontend | Next.js 14 App Router (3 apps) | SSR; TypeScript native; PWA-capable |
| Monorepo | pnpm + Turborepo | Fast installs; incremental builds; shared packages |

**ADRs:** [ADR-001](adr/ADR-001-architecture.md) · [ADR-002](adr/ADR-002-database.md) · [ADR-003](adr/ADR-003-authentication.md) · [ADR-004](adr/ADR-004-realtime.md) · [ADR-005](adr/ADR-005-payment.md) · [ADR-006](adr/ADR-006-storage.md) · [ADR-007](adr/ADR-007-caching.md) · [ADR-008](adr/ADR-008-background-jobs.md)

---

## Repository Structure

```
DineLy/
├── apps/
│   ├── api/          # NestJS backend — all business logic, API, auth
│   ├── customer/     # Next.js — customer QR ordering experience (mobile-first PWA)
│   ├── restaurant/   # Next.js — restaurant dashboard and operations
│   └── admin/        # Next.js — DineLy internal admin panel
├── packages/
│   ├── types/        # Shared TypeScript enums and types
│   ├── validators/   # Shared Zod validation schemas
│   ├── ui/           # Shared Radix/Tailwind UI components
│   └── utils/        # Shared utility functions
├── docs/             # Engineering documentation (this folder)
│   └── adr/          # Architecture Decision Records
├── requirements/     # Product requirements (source of truth)
├── scripts/          # Utility scripts
└── .github/
    └── workflows/    # CI/CD pipelines
```

---

## Technology Stack

| Layer | Technology |
|---|---|
| Backend | NestJS 10 + TypeScript 5 |
| ORM | Prisma 5 |
| Database | PostgreSQL 16 |
| Cache / Queue | Redis 7 + BullMQ 5 |
| Frontend | Next.js 14 App Router + TypeScript |
| Styling | Tailwind CSS 3 + Shadcn/ui |
| State | TanStack Query + Zustand |
| Auth | JWT (HS256) + bcrypt cost 12 |
| Real-time | Server-Sent Events |
| Payments | Razorpay v2 |
| File Storage | Cloudflare R2 (S3-compatible) |
| Email | Resend |
| Error Tracking | Sentry |
| Logging | Pino (structured JSON) |
| Testing | Vitest + Supertest + Playwright |
| CI/CD | GitHub Actions |
| Monorepo | pnpm workspaces + Turborepo |

---

## Multi-Tenant Architecture (Critical)

Every restaurant is a completely independent tenant. The system enforces isolation at multiple layers:

1. **Database:** `restaurant_id NOT NULL` FK on every tenant-owned table
2. **Middleware:** `TenantGuard` scopes every request to the authenticated restaurant
3. **Repository:** `BaseRepository` auto-appends `WHERE restaurant_id = :tenantId`
4. **Cache:** All keys prefixed with `restaurant_id` — no cross-tenant leakage
5. **Events:** SSE channels keyed by `restaurant_id`
6. **Jobs:** All background jobs carry `restaurant_id` payload

**Restaurant A can never access Restaurant B's data.** Tenant isolation is enforced server-side. Frontend filtering is not a security mechanism.

See [MULTI-TENANCY.md](MULTI-TENANCY.md) and [RESTAURANT-CONFIG.md](RESTAURANT-CONFIG.md).

---

## Domain Summary

| Domain | Document | Key entities |
|---|---|---|
| Auth & Users | [AUTH.md](AUTH.md) | users, refresh_tokens, restaurant_staff |
| Multi-tenancy | [MULTI-TENANCY.md](MULTI-TENANCY.md) | All tenant-scoped tables |
| Restaurant Config | [RESTAURANT-CONFIG.md](RESTAURANT-CONFIG.md) | restaurants, restaurant_settings |
| Subscriptions | [DEPLOYMENT.md](DEPLOYMENT.md) | subscription_plans, subscriptions, access_keys |
| Menu | [DATABASE.md](DATABASE.md) §4.12–4.17 | menu_categories, menu_items, variants, addons |
| Tables & QR | [DATABASE.md](DATABASE.md) §4.10–4.11 | tables, qr_codes |
| Orders | [ORDER-SYSTEM.md](ORDER-SYSTEM.md) | orders, order_items, snapshots |
| Payments | [PAYMENTS.md](PAYMENTS.md) | payments |
| Loyalty | [LOYALTY.md](LOYALTY.md) | loyalty_accounts, loyalty_transactions, rewards |
| Offers & Coupons | [RULE-ENGINE.md](RULE-ENGINE.md) | offers, coupons, offer_usages |
| Upselling | [RULE-ENGINE.md](RULE-ENGINE.md) | upsell_rules |
| Analytics | [LLD.md](LLD.md) §3.10 | Queries on orders, payments, feedback |
| Security | [SECURITY.md](SECURITY.md) | audit_logs, all domains |

---

## Development Phases

| Phase | Deliverable | Duration |
|---|---|---|
| 1 | Foundation: monorepo + auth + DB | 1.5 weeks |
| 2 | Restaurant + subscription management | 1 week |
| 3 | Menu system | 1.5 weeks |
| 4 | Tables + QR + customer menu | 1 week |
| 5 | Full ordering flow (end-to-end) | 2 weeks |
| 6 | Payment integration | 1.5 weeks |
| 7 | Promotions + loyalty + upselling | 2 weeks |
| 8 | Analytics + admin + polish | 1.5 weeks |

**Total estimated: ~12 weeks for full MVP**

See [DEVELOPMENT-PHASES.md](DEVELOPMENT-PHASES.md) for detailed phase specifications.

See [TASKS.md](TASKS.md) for 105 granular implementation tasks.

---

## MVP vs Post-MVP Boundary

**MVP includes:** QR ordering, digital menu, live availability, ordering, payment (Razorpay + cash), loyalty, offers/coupons, upselling, feedback, analytics, restaurant onboarding, subscription/trial management, tenant isolation, RBAC.

**Post-MVP (deferred):** AI/LLM features, multi-branch, delivery, KDS, inventory management, WhatsApp/SMS notifications, mobile apps, GST invoicing, DineLy Universal Loyalty, gift cards, referral programme.

See [PRODUCT-SCOPE.md](PRODUCT-SCOPE.md) §7 for complete list.

---

## Critical Design Rules (Enforce at Code Review)

1. **Never trust client-supplied restaurant_id, price, discount, tax, or loyalty balance**
2. **Every tenant-owned query must include `restaurant_id` — use BaseRepository**
3. **Price snapshots on order_items are immutable after order creation**
4. **Payment success from frontend is never trusted — server verifies signature**
5. **Razorpay key_secret never sent to frontend**
6. **Loyalty points only awarded after PaymentSucceededEvent**
7. **Cache keys always include restaurant_id**
8. **No restaurant-specific values in source code — all from DB/config**
9. **Subscriptions expire-check before feature-gated operations**
10. **Audit log every price change, financial event, and SUPER_ADMIN access**

---

## Documented Assumptions

| ID | Assumption | Impact |
|---|---|---|
| A-001 | INR only for MVP | No multi-currency code needed |
| A-002 | Single branch per restaurant | No branch partitioning |
| A-003 | Razorpay only payment gateway | Adapter interface allows future swap |
| A-004 | SSE sufficient for real-time | Redis pub/sub needed for multi-instance |
| A-005 | Customer accounts optional | Guest ordering fully supported |
| A-006 | Email only for notifications | SMS/WhatsApp deferred |
| A-007 | Computed analytics queries | May need read replica at scale |
| A-008 | GST fields exist, invoice generation deferred | Tax-aware pricing present |
| A-009 | Web PWA only, no native apps | Mobile browser quality matters |
| A-010 | Client-side image compression before upload | No server-side image pipeline |

---

## Risk Register (Top 5)

| Risk | Severity | Mitigation |
|---|---|---|
| Tenant data leakage (cross-restaurant query) | P0 | BaseRepository + TenantGuard + integration tests |
| Price tampering (client manipulates totals) | P0 | Server-side price calculation, never trust client |
| Payment inconsistency (order without payment record) | P1 | Single transaction for order + payment |
| Loyalty abuse (double redemption) | P1 | DB CHECK constraint + atomic deduction |
| Incorrect historical pricing | P1 | Price snapshots on order_items (immutable after creation) |

See [SECURITY.md](SECURITY.md) for complete threat model and the full risk register in [DEVELOPMENT-PHASES.md](DEVELOPMENT-PHASES.md).

---

*This document was last updated by the Principal Architect on 2026-08-26. All linked documents are in the same `docs/` directory. Questions → check the relevant document first; ambiguities are documented as assumptions.*
