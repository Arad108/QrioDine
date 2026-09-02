# DineLy — Development Phases

> **Document type:** Development roadmap
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## Phase Structure

Each phase is a vertical slice of working functionality. At the end of each phase, the system reaches a testable, demonstrable milestone. Frontend work is included in each phase — screens are built after the backend contracts for that domain are stable.

**Total phases:** 8
**Estimated timeline:** 10–14 weeks for MVP

---

## Phase 1: Foundation

**Objective:** Working monorepo with database, authentication, and base infrastructure. A developer can log in and authenticate.

**Prerequisites:** None

### Technical Work

- Initialize pnpm monorepo with Turborepo
- Create `apps/api` (NestJS), `apps/customer` (Next.js), `apps/restaurant` (Next.js), `apps/admin` (Next.js)
- Create shared packages: `types`, `validators`, `ui`, `utils`
- Configure TypeScript across all apps
- Set up Prisma with full initial schema (all tables from DATABASE.md)
- Write and test initial database migration
- Set up Docker Compose for local PostgreSQL + Redis
- Implement Pino structured logging
- Implement global exception filter and response transform interceptor
- Implement JWT auth module (login, refresh, logout)
- Implement password reset flow
- Implement `JwtAuthGuard`, `RolesGuard`, `TenantGuard`
- Seed: SUPER_ADMIN user, default subscription plan
- Set up Vitest for unit and integration tests
- GitHub Actions CI pipeline (lint + type-check + unit tests)

### Database Work

- Full Prisma schema with all entities
- Initial migration
- Seed scripts

### Frontend Work

- Login page for restaurant dashboard (minimal — POST /auth/login)
- Login page for admin dashboard

### Tests

- AUTH-001 to AUTH-006: Full auth test suite
- Tenant isolation unit tests

### Acceptance Criteria

- [ ] SUPER_ADMIN can log in and receive a JWT
- [ ] RESTAURANT_OWNER can log in and receive a JWT with `restaurantId`
- [ ] Invalid credentials return 401
- [ ] Expired access token returns 401
- [ ] Refresh token rotation works
- [ ] Password reset email sent and reset works
- [ ] CI pipeline passes

### Tasks

SETUP-001, SETUP-002, SETUP-003, SETUP-004, SETUP-005, SETUP-006, DB-001, DB-002, DB-003, AUTH-001, AUTH-002, AUTH-003, AUTH-004, AUTH-005, AUTH-006

---

## Phase 2: Restaurant & Subscription Management

**Objective:** DineLy admin can create restaurants, assign subscription plans, generate access keys, and manage trials. Restaurant owner can update their profile and settings.

**Prerequisites:** Phase 1 complete

### Technical Work

- Implement `TenantMiddleware` + `BaseRepository` pattern
- Implement restaurant CRUD (admin-only)
- Implement `restaurant_settings` with defaults
- Implement subscription plans CRUD (admin-only)
- Implement subscription creation and trial management
- Implement access key generation and validation
- Implement `SubscriptionEnforcementService` (feature gates)
- Implement trial expiry background job (BullMQ)
- Implement restaurant staff CRUD (owner-only)
- Implement staff permissions enforcement

### Database Work

- Verify all Phase 2 tables exist in migration
- Index verification on `subscriptions`, `access_keys`

### Frontend Work

- Admin: Restaurant list, create restaurant, view restaurant detail
- Admin: Subscription plans management
- Admin: Access key generation
- Restaurant Dashboard: Restaurant settings page (name, logo, branding, contact)
- Restaurant Dashboard: Payment settings page

### Tests

- TENANT-001 to TENANT-003: Tenant isolation tests
- SUBSCRIPTION-001 to SUBSCRIPTION-005
- STAFF-001
- Feature gate tests (loyalty disabled on plan → 403 when restaurant tries to configure)

### Acceptance Criteria

- [ ] SUPER_ADMIN can create a restaurant via admin API
- [ ] Created restaurant gets a TRIAL subscription
- [ ] Access key can be generated and validated
- [ ] Trial expiry job marks subscription as EXPIRED after trial_ends_at passes
- [ ] RESTAURANT_OWNER can update their restaurant profile
- [ ] RESTAURANT_STAFF cannot access menu management (role-protected)
- [ ] Restaurant A staff cannot access Restaurant B data (tenant isolation verified by tests)

### Tasks

TENANT-001, TENANT-002, TENANT-003, RESTAURANT-001, RESTAURANT-002, RESTAURANT-003, SUBSCRIPTION-001, SUBSCRIPTION-002, SUBSCRIPTION-003, SUBSCRIPTION-004, SUBSCRIPTION-005, STAFF-001

---

## Phase 3: Menu System

**Objective:** Restaurant owner can build a complete digital menu with categories, items, variants, add-ons, images, and availability controls. Redis menu cache is operational.

**Prerequisites:** Phase 2 complete

### Technical Work

- Implement menu categories CRUD
- Implement menu items CRUD
- Implement variant groups + variants CRUD
- Implement addon groups + addons CRUD
- Implement image upload (R2/S3 presigned URLs)
- Implement item availability toggle (with cache invalidation)
- Implement menu sort order management
- Implement featured/special items management
- Implement Redis menu cache with invalidation
- Implement public menu endpoint (unauthenticated)

### Database Work

- Verify indexes on menu tables
- Confirm soft delete for categories and items

### Frontend Work

- Restaurant Dashboard: Menu categories list and management
- Restaurant Dashboard: Menu item list (with availability toggle)
- Restaurant Dashboard: Item create/edit form (name, price, description, image, dietary, variants, add-ons)
- Restaurant Dashboard: Variant/addon builder
- Restaurant Dashboard: Bulk availability toggle

### Tests

- MENU-001 to MENU-010: Menu management tests
- Cache invalidation test (item updated → cache cleared → new price visible)
- Availability enforcement test (unavailable item cannot be ordered)

### Acceptance Criteria

- [ ] Restaurant can create categories, items, variants, and add-ons
- [ ] Item images can be uploaded via presigned URL flow
- [ ] Toggling availability immediately invalidates menu cache
- [ ] Public menu endpoint returns only available items by default
- [ ] Menu is returned from Redis cache on second request
- [ ] Menu reflects correct restaurant branding

### Tasks

MENU-001, MENU-002, MENU-003, MENU-004, MENU-005, MENU-006, MENU-007, MENU-008, MENU-009, MENU-010

---

## Phase 4: Tables and QR System

**Objective:** Restaurant can manage tables and QR codes. Customers can scan a QR code and see the restaurant's branded menu.

**Prerequisites:** Phase 3 complete (menu must be visible)

### Technical Work

- Implement tables CRUD
- Implement QR code generation (UUID token)
- Implement QR image generation (qrcode library) via BullMQ job
- Implement QR validation endpoint (GET /public/qr/:token)
- Implement QR revocation + regeneration
- Implement QR download endpoint (returns image URL)

### Database Work

- Verify UNIQUE index on `qr_codes.token`
- Test revocation + new token creation

### Frontend Work

- Restaurant Dashboard: Tables list with QR codes
- Restaurant Dashboard: Table create/edit
- Restaurant Dashboard: QR download / print view
- Customer App: QR landing page (shows restaurant name + table name, redirects to menu)
- Customer App: Full menu browsing (categories, items, images, dietary tags, variants, add-ons)

### Tests

- TABLE-001 to TABLE-003: Table management tests
- QR-001 to QR-003: QR validation tests
- Revoked QR returns 410
- Cross-restaurant QR isolation (QR for Restaurant A cannot open Restaurant B)

### Acceptance Criteria

- [ ] Restaurant can create tables and QR codes are auto-generated
- [ ] QR code image downloadable for printing
- [ ] Scanning QR shows correct restaurant and table
- [ ] Scanning revoked QR shows appropriate error
- [ ] Customer can browse full menu after scanning QR
- [ ] Menu shows restaurant branding (name, logo, colours)

### Tasks

TABLE-001, TABLE-002, TABLE-003, QR-001, QR-002, QR-003

---

## Phase 5: Ordering System

**Objective:** Customers can build a cart and place orders. Restaurant receives live order notifications via SSE. Restaurant staff can manage order states.

**Prerequisites:** Phase 4 complete

### Technical Work

- Implement cart validation endpoint (server-side price check without creating order)
- Implement price calculation engine
- Implement order creation with all validations
- Implement order idempotency
- Implement order number generation
- Implement price and item snapshots
- Implement order state machine
- Implement SSE order stream (with Redis pub/sub for multi-instance)
- Implement Redis pub/sub event publishing on order creation/update
- Implement restaurant order management API (list, detail, status update)
- Implement customer order status endpoint

### Database Work

- Verify order and order_item indexes
- Verify idempotency_key UNIQUE constraint
- Test concurrent order submission (race condition handling)

### Frontend Work

- Customer App: Cart view (items, quantities, totals)
- Customer App: Custom instructions input (per item + order level)
- Customer App: Checkout page (coupon field, loyalty display)
- Customer App: Order confirmation / status tracking screen
- Restaurant Dashboard: Live order board (SSE-powered, card-based layout)
- Restaurant Dashboard: Order detail view (items, instructions, table, timestamps)
- Restaurant Dashboard: Order status action buttons (Accept, Prepare, Ready, Serve)

### Tests

- ORDER-001 to ORDER-015
- Idempotency tests
- Price manipulation prevention (client cannot set price)
- Unavailable item rejection
- Concurrent order submission

### Acceptance Criteria

- [ ] Customer can place an order via QR → menu → cart → submit
- [ ] Server recalculates price — client-supplied prices are ignored
- [ ] Unavailable items are rejected server-side
- [ ] Order appears in restaurant dashboard within 1 second (SSE)
- [ ] Restaurant can accept, prepare, and serve orders
- [ ] Invalid state transitions (e.g., SERVED → NEW) are rejected
- [ ] Duplicate orders with same idempotency key return same order
- [ ] Historical order prices unchanged after menu price update

### Tasks

ORDER-001, ORDER-002, ORDER-003, ORDER-004, ORDER-005, ORDER-006, ORDER-007, ORDER-008, ORDER-009, ORDER-010, ORDER-011, ORDER-012, ORDER-013, ORDER-014, ORDER-015

---

## Phase 6: Payments

**Objective:** Customers can pay online via Razorpay. Pay-at-restaurant workflow functional. Payment records are accurate and tamper-proof.

**Prerequisites:** Phase 5 complete

### Technical Work

- Implement payment adapter interface
- Implement Razorpay adapter
- Implement payment order creation endpoint
- Implement server-side payment signature verification
- Implement Razorpay webhook handler
- Implement pay-at-restaurant workflow
- Implement payment failure handling
- Implement refund flow (admin)
- Integrate payment status with loyalty awarding

### Database Work

- Verify payment record schema
- Test idempotency on payment creation
- Test webhook duplicate prevention

### Frontend Work

- Customer App: Payment method selection (Razorpay / Pay at restaurant)
- Customer App: Razorpay checkout integration (Razorpay.js)
- Customer App: Payment success screen
- Customer App: Payment failure + retry screen
- Restaurant Dashboard: Payment settings page (Razorpay key_id setup)
- Restaurant Dashboard: Order payment status display
- Restaurant Dashboard: Mark as paid (for cash/counter orders)

### Tests

- PAY-001 to PAY-010
- Signature verification tests (valid + invalid)
- Webhook idempotency tests
- Amount mismatch rejection
- Pay-at-restaurant flow test

### Acceptance Criteria

- [ ] Customer can complete online payment via Razorpay
- [ ] Invalid payment signature is rejected
- [ ] Frontend payment success callback alone does NOT mark payment as success
- [ ] Razorpay webhook independently confirms payment
- [ ] Pay-at-restaurant orders marked as paid by staff
- [ ] Loyalty points only awarded after payment confirmed

### Tasks

PAY-001, PAY-002, PAY-003, PAY-004, PAY-005, PAY-006, PAY-007, PAY-008, PAY-009, PAY-010

---

## Phase 7: Promotions and Loyalty

**Objective:** Full loyalty programme, offers, coupons, and upsell rules are operational. Customer can earn and redeem points. Restaurant can create discount rules.

**Prerequisites:** Phase 6 complete

### Technical Work

- Implement loyalty config CRUD
- Implement loyalty account creation (on customer phone provision)
- Implement loyalty points earn job (post-payment)
- Implement loyalty points redemption at checkout
- Implement loyalty transaction ledger
- Implement rewards CRUD
- Implement offers CRUD
- Implement coupon CRUD
- Implement offer validation engine
- Implement coupon validation
- Implement discount calculation
- Implement offer usage tracking and limits
- Implement upsell rules CRUD
- Implement upsell evaluation engine
- Implement upsell endpoint
- Implement customer accounts (creation, history)
- Implement feedback submission and listing

### Database Work

- Verify loyalty_accounts CHECK constraint (balance >= 0)
- Test concurrent redemption prevention
- Test offer usage atomic increment

### Frontend Work

- Customer App: Loyalty balance display
- Customer App: Redemption at checkout
- Customer App: Upsell popup/banner
- Customer App: Feedback form (post-order)
- Restaurant Dashboard: Loyalty configuration
- Restaurant Dashboard: Rewards management
- Restaurant Dashboard: Customer loyalty accounts view
- Restaurant Dashboard: Offers create/edit/list
- Restaurant Dashboard: Coupons create/list (linked to offers)
- Restaurant Dashboard: Upsell rules create/edit/list

### Tests

- LOYALTY-001 to LOYALTY-007
- OFFER-001 to OFFER-007
- UPSELL-001 to UPSELL-004
- Tenant isolation for loyalty (points at Restaurant A not usable at B)
- Coupon abuse prevention tests

### Acceptance Criteria

- [ ] Customer earns loyalty points after successful payment
- [ ] Customer can redeem points at checkout
- [ ] Points at Restaurant A cannot be used at Restaurant B
- [ ] Coupon codes validated server-side (expired, usage limits, eligibility)
- [ ] Upsell recommendations appear when cart matches rule trigger
- [ ] Discount calculated server-side — client cannot manipulate discount
- [ ] Offer usage limits enforced atomically (no over-usage on concurrent requests)

### Tasks

LOYALTY-001, LOYALTY-002, LOYALTY-003, LOYALTY-004, LOYALTY-005, LOYALTY-006, LOYALTY-007, OFFER-001, OFFER-002, OFFER-003, OFFER-004, OFFER-005, OFFER-006, OFFER-007, UPSELL-001, UPSELL-002, UPSELL-003, UPSELL-004

---

## Phase 8: Analytics, Admin, and Platform Polish

**Objective:** Restaurant owners have useful analytics. DineLy admin can manage the full platform. Audit logs operational. Notification emails functional. System is production-ready.

**Prerequisites:** Phase 7 complete

### Technical Work

- Implement restaurant dashboard analytics (revenue, orders, top items, customer data)
- Implement DineLy admin analytics (MRR, active restaurants, churn)
- Implement full audit logging across all domains
- Implement email notifications (welcome, trial expiry, new order alert)
- Implement trial expiry + subscription expiry background jobs
- Implement token cleanup background job
- Implement error tracking (Sentry integration)
- Performance testing and query optimisation
- Security hardening review
- Load testing (target: 100 concurrent orders)

### Database Work

- Add missing indexes based on query analysis
- Verify analytics query performance (< 500ms for typical dashboard)
- Production seed data preparation

### Frontend Work

- Restaurant Dashboard: Analytics dashboard (charts, date range filters)
- Restaurant Dashboard: Customer list and loyalty overview
- Restaurant Dashboard: Feedback/reviews section
- Admin: Full restaurant overview with usage metrics
- Admin: Audit log viewer with filters
- Admin: Platform analytics dashboard
- All apps: Error states, empty states, loading skeletons
- All apps: Mobile responsive polish pass
- Customer App: Restaurant branding theming (custom colours, logo)

### Tests

- ANALYTICS-001 to ANALYTICS-005
- ADMIN-001 to ADMIN-004
- NOTIF-001
- FEEDBACK-001, FEEDBACK-002
- E2E Playwright tests for complete customer ordering flow
- E2E Playwright tests for restaurant order management flow
- Load test: 100 concurrent order submissions

### Acceptance Criteria

- [ ] Restaurant dashboard shows today's sales, order count, top items
- [ ] DineLy admin sees MRR and active subscription counts
- [ ] All menu price changes are captured in audit logs
- [ ] Welcome email sent on restaurant creation
- [ ] Trial expiry email sent 7 days before expiry
- [ ] System handles 100 concurrent order submissions without errors
- [ ] All 8 ADRs implemented as designed
- [ ] Full E2E test suite passes

### Tasks

ANALYTICS-001, ANALYTICS-002, ANALYTICS-003, ANALYTICS-004, ANALYTICS-005, ADMIN-001, ADMIN-002, ADMIN-003, ADMIN-004, FEEDBACK-001, FEEDBACK-002, NOTIF-001

---

## Phase Summary

| Phase | Duration | Core Deliverable | Key Risk |
|---|---|---|---|
| 1: Foundation | 1.5 weeks | Monorepo + Auth | Schema changes late in project |
| 2: Restaurant & Subscription | 1 week | Tenant architecture | Subscription state complexity |
| 3: Menu System | 1.5 weeks | Full digital menu | Image upload flow |
| 4: Tables & QR | 1 week | Customer menu access | QR security design |
| 5: Ordering | 2 weeks | End-to-end ordering | Price calculation correctness |
| 6: Payments | 1.5 weeks | Payment flow | Razorpay integration complexity |
| 7: Promotions & Loyalty | 2 weeks | Growth features | Concurrent abuse prevention |
| 8: Analytics & Polish | 1.5 weeks | Production-ready | Performance at scale |

**Total: ~12 weeks** (with some parallelism possible for frontend work in Phases 3–7)
