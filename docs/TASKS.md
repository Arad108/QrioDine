# DineLy — Implementation Task Breakdown

> This is the original plan. What was built, and where it differs, is in [MANAGEMENT.md](MANAGEMENT.md).

> **Document type:** Granular implementation tasks
> **Status:** Approved
> **Last updated:** 2026-08-26

Each task is small enough to be implemented independently. Dependencies are listed. Every task includes acceptance criteria and required tests.

---

## Phase 1: Foundation

---

### SETUP-001 — Initialize pnpm Monorepo with Turborepo

**Phase:** 1 | **Dependencies:** None

**Goal:** Create the project structure with pnpm workspaces and Turborepo for parallel builds.

**Files affected:**
- `pnpm-workspace.yaml`
- `turbo.json`
- `package.json` (root)
- `apps/api/package.json`
- `apps/customer/package.json`
- `apps/restaurant/package.json`
- `apps/admin/package.json`

**Requirements:**
- Root `package.json` with workspace definition
- `turbo.json` with pipeline for: `build`, `test`, `lint`, `typecheck`, `dev`
- `pnpm-workspace.yaml` listing all apps and packages
- `.gitignore` with node_modules, dist, .env files

**Acceptance criteria:**
- [ ] `pnpm install` from root installs all workspace deps
- [ ] `pnpm turbo build` successfully runs (even with empty apps)
- [ ] `pnpm turbo lint` runs ESLint across all packages

---

### SETUP-002 — Create NestJS Backend App Structure

**Phase:** 1 | **Dependencies:** SETUP-001

**Goal:** Scaffold the NestJS API application with all module directories, global middleware, and configuration.

**Files affected:**
- `apps/api/src/` (full structure per LLD.md §1)
- `apps/api/package.json`
- `apps/api/tsconfig.json`
- `apps/api/.env.example`

**Requirements:**
- NestJS 10 with Fastify adapter (better performance than Express)
- Pino logger via `nestjs-pino`
- Helmet for security headers
- Global `ValidationPipe` (whitelist: true, forbidNonWhitelisted: true, transform: true)
- Global `TransformInterceptor` (wraps responses in `{ success, data, meta }`)
- Global `GlobalExceptionFilter`
- ConfigModule with environment variable validation (class-validator based config schema)
- Docker Compose with PostgreSQL 16 + Redis 7
- `apps/api/prisma/schema.prisma` (placeholder until DB-001)

**Acceptance criteria:**
- [ ] `pnpm dev` starts NestJS on port 3001
- [ ] GET /health returns 200 `{ status: "ok" }`
- [ ] Unknown routes return 404 in standard error format
- [ ] Validation errors return 400 in standard error format
- [ ] Server does not start if required env vars are missing

---

### SETUP-003, 004, 005 — Create Next.js Frontend Apps

**Phase:** 1 | **Dependencies:** SETUP-001

**Goal:** Scaffold the three Next.js 14 App Router applications.

**Files affected:**
- `apps/customer/`, `apps/restaurant/`, `apps/admin/`

**Requirements:**
- Next.js 14 with App Router
- TypeScript + Tailwind CSS configured
- Shadcn/ui base components installed
- TanStack Query configured in root layout
- Zustand store setup
- `NEXT_PUBLIC_API_URL` environment variable configured
- Basic `not-found.tsx` and `error.tsx` pages

**Acceptance criteria:**
- [ ] All three apps start locally
- [ ] Tailwind styles render correctly
- [ ] TanStack Query DevTools visible in development

---

### SETUP-006 — Create Shared Packages

**Phase:** 1 | **Dependencies:** SETUP-001

**Files:** `packages/types/`, `packages/validators/`, `packages/ui/`, `packages/utils/`

**Requirements:**
- `packages/types`: Export all TypeScript enums (OrderStatus, PaymentStatus, UserRole, DietaryType, SubscriptionStatus, TriggerType, etc.)
- `packages/validators`: Export Zod schemas for shared validation
- `packages/ui`: Shared Radix/Shadcn components (Button, Input, Card, Badge, etc.)
- `packages/utils`: Shared utility functions (date formatting, currency formatting)

---

### DB-001 — Write Complete Prisma Schema

**Phase:** 1 | **Dependencies:** SETUP-002

**Goal:** Define all database tables in Prisma schema exactly as specified in DATABASE.md.

**Files affected:** `apps/api/prisma/schema.prisma`

**Requirements:**
- All 33 tables from DATABASE.md §4
- Correct field types, nullability, defaults
- All foreign key relationships
- All unique constraints
- All ENUMs defined as Prisma enums
- `createdAt`, `updatedAt` on all tables (auto-managed)
- `deletedAt` on tables requiring soft delete

**Acceptance criteria:**
- [ ] `prisma validate` passes without errors
- [ ] Schema matches DATABASE.md specification exactly
- [ ] `prisma generate` generates TypeScript client without errors

---

### DB-002 — Create Initial Migration

**Phase:** 1 | **Dependencies:** DB-001

**Goal:** Generate and verify the initial Prisma migration.

**Files affected:** `apps/api/prisma/migrations/0001_initial/`

**Requirements:**
- `prisma migrate dev --name initial` generates migration
- Migration SQL reviewed for correctness
- All indexes from DATABASE.md §5 added (either in Prisma schema or raw SQL in migration)
- Migration tested against clean PostgreSQL instance

**Acceptance criteria:**
- [ ] `prisma migrate deploy` runs without errors on a fresh database
- [ ] All tables exist with correct columns
- [ ] All indexes exist

---

### DB-003 — Seed Scripts

**Phase:** 1 | **Dependencies:** DB-002

**Goal:** Create seed data for development and platform initialization.

**Files affected:** `apps/api/prisma/seed.ts`

**Requirements:**
- Seed script creates SUPER_ADMIN user (credentials from environment variables — never hard-coded)
- Seed script creates default subscription plan (price from env var)
- Development seed creates 2 test restaurants with menus, tables, and test orders
- Seed is idempotent (can be run multiple times safely)

**Acceptance criteria:**
- [ ] `prisma db seed` creates SUPER_ADMIN with hashed password
- [ ] `prisma db seed` creates default "DineLy Standard" plan
- [ ] Seed can be run twice without errors (idempotent)

---

### AUTH-001 — User Model and Repository

**Phase:** 1 | **Dependencies:** DB-002

**Goal:** User repository with scoped and unscoped queries.

**Files affected:**
- `apps/api/src/modules/users/users.repository.ts`
- `apps/api/src/modules/users/users.service.ts`
- `apps/api/src/modules/users/users.module.ts`

**Requirements:**
- `findByEmail(email: string)`: Find user by email (case-insensitive)
- `findById(id: string)`: Find user by ID
- `createUser(dto)`: Create user with bcrypt-hashed password
- `updateLastLogin(id: string)`: Update `last_login_at`
- Password never returned in any service method response

**Acceptance criteria:**
- [ ] Unit tests for all repository methods
- [ ] Password hash stored correctly (bcrypt cost 12)
- [ ] Email normalized to lowercase on creation and lookup

---

### AUTH-002 — Login Endpoint

**Phase:** 1 | **Dependencies:** AUTH-001

**Goal:** POST /api/v1/auth/login — validates credentials, issues JWT + refresh token.

**Files affected:**
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/auth/auth.service.ts`

**Requirements:**
- Accepts `{ email, password }`
- Returns `{ accessToken, user }` + httpOnly refresh cookie
- Generic error for invalid credentials (no email enumeration)
- Updates `last_login_at`
- Creates audit log entry
- Rate limiting: 5 attempts per 15 min per IP

**Acceptance criteria:**
- [ ] Valid credentials → 200 with accessToken and cookie
- [ ] Wrong password → 401 "Invalid credentials"
- [ ] Unknown email → 401 "Invalid credentials" (same message)
- [ ] Inactive account → 403
- [ ] Rate limit: 6th attempt within 15 min → 429

**Tests required:** Integration test with database

---

### AUTH-003 — JWT Validation and Refresh

**Phase:** 1 | **Dependencies:** AUTH-002

**Goal:** `JwtAuthGuard`, refresh token rotation, and `POST /auth/refresh`.

**Files affected:**
- `apps/api/src/common/guards/jwt-auth.guard.ts`
- `apps/api/src/modules/auth/strategies/jwt.strategy.ts`

**Requirements:**
- `JwtAuthGuard`: Validates JWT, attaches decoded payload to `request.user`
- `POST /auth/refresh`: Validates cookie, revokes old token, issues new pair
- Refresh token stored as SHA-256 hash in DB
- Token rotation on every refresh
- If revoked token presented: revoke ALL tokens for user (breach detection)

**Acceptance criteria:**
- [ ] Valid JWT → request proceeds
- [ ] Expired JWT → 401
- [ ] Tampered JWT → 401
- [ ] Valid refresh token → new access + refresh tokens
- [ ] Revoked refresh token → 401 + all tokens revoked

---

### AUTH-004 — Logout

**Phase:** 1 | **Dependencies:** AUTH-003

**Goal:** POST /auth/logout — revokes refresh token, clears cookie.

**Acceptance criteria:**
- [ ] After logout, old refresh token returns 401
- [ ] Cookie is cleared

---

### AUTH-005 — Roles and Tenant Guards

**Phase:** 1 | **Dependencies:** AUTH-003

**Goal:** Implement `RolesGuard` and `TenantGuard`.

**Files affected:**
- `apps/api/src/common/guards/roles.guard.ts`
- `apps/api/src/common/guards/tenant.guard.ts`
- `apps/api/src/common/decorators/roles.decorator.ts`
- `apps/api/src/common/decorators/current-user.decorator.ts`
- `apps/api/src/common/decorators/current-tenant.decorator.ts`

**Requirements:**
- `@Roles(...roles)` decorator
- `RolesGuard`: Checks `user.role` against required roles; SUPER_ADMIN bypasses all
- `TenantGuard`: Validates `user.restaurantId` matches route context; SUPER_ADMIN bypasses with audit log
- `@CurrentUser()`: Extracts `JwtPayload` from request
- `@CurrentTenant()`: Extracts `restaurantId` from request

**Acceptance criteria:**
- [ ] RESTAURANT_OWNER cannot access SUPER_ADMIN-only route → 403
- [ ] RESTAURANT_STAFF cannot access RESTAURANT_OWNER-only route → 403
- [ ] Restaurant A staff accessing Restaurant B resource → 403
- [ ] SUPER_ADMIN can access any route
- [ ] All access attempts logged to audit_logs

---

### AUTH-006 — Password Reset Flow

**Phase:** 1 | **Dependencies:** AUTH-003

**Goal:** POST /auth/forgot-password and POST /auth/reset-password.

**Requirements:**
- Forgot password: Always returns 200; sends email if user exists; token expires in 1 hour
- Reset: Validates token, hashes new password, revokes all refresh tokens
- Token: 32-byte crypto random, stored as SHA-256 hash

**Acceptance criteria:**
- [ ] Forgot with unknown email → 200 (no enumeration)
- [ ] Valid reset token → password changed + all sessions revoked
- [ ] Expired token → 422
- [ ] Reused token → 422

---

## Phase 2: Restaurant & Subscription

---

### TENANT-001 — BaseRepository Pattern

**Phase:** 2 | **Dependencies:** DB-002

**Goal:** Implement `BaseRepository` that auto-scopes all queries to `restaurant_id`.

**Files affected:** `apps/api/src/database/base.repository.ts`

**Requirements:**
- `scopedFindMany(model, restaurantId, args)` — always adds `restaurant_id` to WHERE
- `scopedFindUnique(model, restaurantId, where)` — verifies ownership
- `unscopedFindMany(model, args)` — admin only, clearly named to signal danger

**Acceptance criteria:**
- [ ] Unit test: scoped query cannot return records from different restaurant
- [ ] `unscopedFindMany` cannot be called without explicit admin context

---

### TENANT-002 — Restaurant CRUD (Admin)

**Phase:** 2 | **Dependencies:** AUTH-005, TENANT-001

**Goal:** SUPER_ADMIN can create and manage restaurants.

**Files affected:**
- `apps/api/src/modules/admin/admin-restaurants.controller.ts`
- `apps/api/src/modules/restaurants/restaurants.service.ts`
- `apps/api/src/modules/restaurants/restaurants.repository.ts`

**Requirements:**
- POST /admin/restaurants: Create restaurant + restaurant_settings (defaults) + subscription (TRIAL)
- GET /admin/restaurants: List all with subscription status
- PATCH /admin/restaurants/:id: Update restaurant fields
- Restaurant slug auto-generated from name (unique)

**Acceptance criteria:**
- [ ] Creating a restaurant auto-creates restaurant_settings with defaults
- [ ] Creating a restaurant auto-creates a TRIAL subscription
- [ ] Restaurant slug is URL-safe and unique

---

### RESTAURANT-001 — Restaurant Profile (Self-service)

**Phase:** 2 | **Dependencies:** TENANT-002

**Goal:** RESTAURANT_OWNER can update their own restaurant profile and settings.

**Files affected:**
- `apps/api/src/modules/restaurants/restaurants.controller.ts`

**Requirements:**
- GET /restaurants/me → returns restaurant + settings
- PATCH /restaurants/me → update name, description, logo, contact
- GET /restaurants/me/settings → returns operational settings
- PATCH /restaurants/me/settings → update ordering settings, notification settings, branding

**Acceptance criteria:**
- [ ] Owner can update their own restaurant
- [ ] Owner cannot update another restaurant (tenant guard)
- [ ] Settings update invalidates `config:{restaurantId}` cache

---

### SUBSCRIPTION-001 — Subscription Enforcement

**Phase:** 2 | **Dependencies:** TENANT-002

**Goal:** `SubscriptionEnforcementService` that gates features and resource limits.

**Requirements:**
- `getFeatures(restaurantId)` → reads subscription → reads plan → returns PlanFeatures
- Cached in Redis for 15 min
- `isFeatureEnabled(restaurantId, feature)` → checks plan features
- Applied as guard or service-level check before privileged operations

**Acceptance criteria:**
- [ ] Restaurant on plan with `loyalty_enabled=false` → 403 when accessing loyalty endpoints
- [ ] Restaurant with `max_tables=10` → 422 when creating 11th table
- [ ] Feature check is cached (only 1 DB query per 15 min per restaurant)

---

### SUBSCRIPTION-002 — Trial Expiry Background Job

**Phase:** 2 | **Dependencies:** SUBSCRIPTION-001

**Goal:** Daily cron job marks expired trials as EXPIRED.

**Requirements:**
- BullMQ repeatable job: `check-trial-expiry` at 06:00 IST daily
- Finds subscriptions WHERE `status = TRIAL AND trial_ends_at < now()`
- Updates to `status = EXPIRED`
- Enqueues trial expiry notification email

**Acceptance criteria:**
- [ ] Expired trial subscriptions marked EXPIRED
- [ ] Notification email enqueued (not necessarily sent in this task)
- [ ] Job is idempotent (can run twice safely)

---

### STAFF-001 — Staff Management

**Phase:** 2 | **Dependencies:** RESTAURANT-001

**Goal:** RESTAURANT_OWNER can create and manage staff accounts.

**Requirements:**
- POST /restaurants/me/staff: Create staff user + restaurant_staff membership
- Generates temporary password, sends invite email
- GET /restaurants/me/staff: List staff
- PATCH /restaurants/me/staff/:id: Update permissions
- DELETE /restaurants/me/staff/:id: Deactivate (sets is_active=false, revokes tokens)

**Acceptance criteria:**
- [ ] Created staff can log in with temporary password
- [ ] Staff with only VIEW_ORDERS permission cannot access menu management
- [ ] Deactivated staff cannot log in

---

## Phase 3: Menu System

---

### MENU-001 — Menu Categories CRUD

**Phase:** 3 | **Dependencies:** RESTAURANT-001

**Goal:** Full CRUD for menu categories.

**Files:** `apps/api/src/modules/menu/categories/`

**Requirements:**
- GET /restaurants/me/menu/categories — list active categories with item counts
- POST /restaurants/me/menu/categories — create
- PATCH /restaurants/me/menu/categories/:id — update name, description, image
- DELETE /restaurants/me/menu/categories/:id — soft delete
- PATCH /restaurants/me/menu/categories/reorder — update sort_order array
- Automatically invalidates menu cache on any mutation

**Acceptance criteria:**
- [ ] Categories are scoped to restaurant (tenant isolation)
- [ ] Soft delete preserves category for historical order purposes
- [ ] Reorder accepts array of `{id, sort_order}` and updates atomically
- [ ] Menu cache invalidated on create/update/delete

---

### MENU-002 — Menu Items CRUD

**Phase:** 3 | **Dependencies:** MENU-001

**Goal:** Full CRUD for menu items.

**Requirements:**
- Standard CRUD endpoints
- `base_price` validated: >= 0, max 2 decimal places
- `dietary_type` validated against enum
- `dietary_tags` stored as text array
- Menu cache invalidated on any mutation
- Item cannot be assigned to a category from a different restaurant

**Acceptance criteria:**
- [ ] Negative prices rejected (400)
- [ ] Item creation with non-existent category_id fails gracefully
- [ ] Price updates captured in audit log with old and new values

---

### MENU-003, 004 — Variants and Add-ons CRUD

**Phase:** 3 | **Dependencies:** MENU-002

**Goal:** CRUD for variant groups/variants and addon groups/addons.

**Requirements:**
- Variant and addon groups are item-scoped
- Variants can have positive or negative `price_delta`
- Addon `price` must be >= 0
- All records carry `restaurant_id` for tenant scoping

**Acceptance criteria:**
- [ ] Variant with negative price_delta accepted (e.g., Small size = -₹20)
- [ ] Variant from Restaurant A cannot be assigned to item from Restaurant B
- [ ] Menu cache invalidated on variant/addon changes

---

### MENU-005 — Image Upload Service

**Phase:** 3 | **Dependencies:** SETUP-002

**Goal:** Presigned URL upload flow for menu images and branding.

**Requirements:**
- POST /uploads/presign: Returns presigned R2/S3 URL + final CDN URL
- Validate: file size <= 5MB, MIME type in [image/jpeg, image/png, image/webp]
- URLs are tenant-scoped paths: `menu/{restaurantId}/items/{itemId}/...`
- Return `fileUrl` (the CDN URL to store in DB)

**Acceptance criteria:**
- [ ] Presign rejects files > 5MB
- [ ] Presign rejects non-image MIME types
- [ ] Generated URL path includes restaurantId (cannot guess another tenant's path)

---

### MENU-006 — Item Availability Toggle

**Phase:** 3 | **Dependencies:** MENU-002

**Goal:** Instant availability toggle for menu items.

**Requirements:**
- PATCH /restaurants/me/menu/items/:id/availability `{ is_available: boolean }`
- PATCH /restaurants/me/menu/items/bulk-availability `{ item_ids: [], is_available: bool }`
- Immediately invalidates menu cache: `DEL menu:{restaurantId}`
- Audit log entry for availability changes

**Acceptance criteria:**
- [ ] Toggle takes effect immediately for new customer menu loads
- [ ] Unavailable item cannot be ordered (server-side enforcement in Phase 5)
- [ ] Bulk toggle updates all specified items atomically

---

### MENU-007, 008, 009, 010 — Menu Cache, Sort, Featured, Bulk

**Phase:** 3 | **Dependencies:** MENU-002

**Goals:**
- MENU-007: Sort order management for categories and items
- MENU-008: Redis menu cache with `getFullMenu()` — caches categories + items + variants + addons
- MENU-009: Featured and today's special management
- MENU-010: Public menu endpoint (GET /public/restaurants/:id/menu)

**Acceptance criteria for MENU-008:**
- [ ] First request queries DB, caches result with 5-min TTL
- [ ] Second request served from cache (no DB query)
- [ ] Cache invalidated on any menu mutation
- [ ] Cache key is `menu:{restaurantId}` — cannot leak across tenants

---

## Phase 4: Tables and QR System

---

### TABLE-001 — Tables CRUD

**Phase:** 4 | **Dependencies:** RESTAURANT-001

**Goal:** Table management.

**Requirements:**
- Standard CRUD for tables
- Table names unique per restaurant
- Deactivating a table sets `is_active = false` (historical orders preserved)
- Cannot exceed `max_tables` plan limit

**Acceptance criteria:**
- [ ] Duplicate table name in same restaurant → 409
- [ ] Same table name in different restaurant → 201 (OK — scoped)
- [ ] Exceeding plan limit → 422 PLAN_LIMIT_REACHED

---

### TABLE-002, 003 — QR Code Generation

**Phase:** 4 | **Dependencies:** TABLE-001

**Goal:** QR code token generation and image generation.

**Requirements:**
- TABLE-002: On table creation, generate a cryptographically random QR token (UUID v4 or 32-byte hex), store in `qr_codes`
- TABLE-003: BullMQ job generates QR image (using `qrcode` npm package), uploads to R2, updates `qr_codes.qr_image_url`
- QR URL: `https://app.dinely.com/qr/{token}`
- POST /restaurants/me/tables/:id/regenerate-qr: Revokes old QR (is_active=false, revoked_at=now()), creates new token

**Acceptance criteria:**
- [ ] QR token is cryptographically random (not sequential)
- [ ] Old token is invalid after regeneration (revoked)
- [ ] QR image URL populated within seconds of creation (async job)

---

### QR-001 — QR Validation Endpoint

**Phase:** 4 | **Dependencies:** TABLE-003

**Goal:** GET /public/qr/:token — validate and return restaurant + table context.

**Requirements:**
- Look up token in `qr_codes` (UNIQUE index)
- Validate: `is_active = true`
- Validate: restaurant exists and `is_active = true`
- Validate: restaurant subscription not EXPIRED (configurable — may allow ordering during suspension)
- Validate: table `is_active = true`
- Return: restaurant public info (name, logo, primaryColor, description) + table (id, name)

**Error codes:**
- 404 `QR_INVALID` — token not found
- 410 `QR_REVOKED` — revoked_at is set
- 404 `TABLE_INACTIVE` — table deactivated
- 503 `RESTAURANT_INACTIVE` — restaurant or subscription inactive

**Acceptance criteria:**
- [ ] Valid token → 200 with restaurant + table
- [ ] Unknown token → 404
- [ ] Revoked token → 410
- [ ] Deactivated table → 404
- [ ] Rate limited (60 req/min/IP)

---

### QR-002, 003 — Public Menu and Table Context

**Phase:** 4 | **Dependencies:** QR-001, MENU-010

**Goals:**
- QR-002: Customer app uses QR validation response to load branded menu
- QR-003: Table context stored in client session (restaurantId + tableId + qrToken) for order submission

**Acceptance criteria:**
- [ ] Customer app shows restaurant name, logo, and brand colours
- [ ] Table name shown in customer app header
- [ ] Table context persists for order submission

---

## Phase 5: Ordering System

---

### ORDER-001 — Cart Validation Service

**Phase:** 5 | **Dependencies:** QR-001, MENU-010

**Goal:** Server-side cart validation — all price calculation logic.

**Files:** `apps/api/src/modules/orders/order-validation.service.ts`

**Requirements:** Full implementation of `validateAndCalculate()` as specified in ORDER-SYSTEM.md §3.
- Re-fetch all item prices from DB
- Validate availability
- Calculate line totals with variant deltas and addon sums
- Calculate subtotal
- Apply auto-offer discounts
- Validate and apply coupon
- Validate and apply loyalty redemption
- Calculate tax if enabled
- Return `OrderCalculationResult`

**Acceptance criteria:**
- [ ] 100% unit test coverage on calculation logic
- [ ] Client-supplied prices completely ignored
- [ ] Unavailable item → validation error
- [ ] Variant from wrong restaurant → validation error
- [ ] Addon from wrong item → validation error

---

### ORDER-002 — Price Calculation Unit Tests

**Phase:** 5 | **Dependencies:** ORDER-001

**Goal:** Exhaustive unit tests for price calculation.

**Tests required** (all from TESTING.md §4.1):
- Base price calculation
- Variant price delta
- Addon prices
- Quantity multiplication
- GST calculation
- Coupon discount
- Loyalty redemption
- Maximum discount cap
- Client price ignored
- Multiple items in cart

---

### ORDER-003 — Order Creation Endpoint

**Phase:** 5 | **Dependencies:** ORDER-001

**Goal:** POST /public/restaurants/:restaurantId/orders

**Requirements:** Full transactional order creation as specified in ORDER-SYSTEM.md §4.
- Idempotency check
- Full validation + calculation
- Single transaction: order + items (with snapshots) + payment record + coupon usage
- Redis pub/sub publish for SSE
- Enqueue loyalty points job
- Return order details

**Acceptance criteria:**
- [ ] Successful order → 201 with complete order details
- [ ] Duplicate idempotency key → 200 with same order (not re-processed)
- [ ] Unavailable item → 422
- [ ] Invalid QR token → 404
- [ ] Price snapshots captured (verified by reading order_items directly)

---

### ORDER-004 — Order Numbering

**Phase:** 5 | **Dependencies:** ORDER-003

**Goal:** Generate human-readable order numbers (ORD-YYYYMMDD-NNNN).

**Acceptance criteria:**
- [ ] Order numbers are sequential per restaurant per day
- [ ] Order number restarts at 0001 each day
- [ ] Concurrent order creation does not produce duplicate numbers

---

### ORDER-005 — Price Snapshot Immutability

**Phase:** 5 | **Dependencies:** ORDER-003

**Goal:** Verify price snapshots are immutable after order creation.

**Tests required:**
- Create order with Burger at ₹180
- Update Burger price to ₹220
- Retrieve order → order_items.unit_price_snapshot must still be 180
- New order → uses ₹220

---

### ORDER-006, 007 — Order State Machine

**Phase:** 5 | **Dependencies:** ORDER-003

**Goal:** Implement and enforce the order state machine.

**Requirements:**
- `order-state-machine.ts`: `VALID_TRANSITIONS` map and `canTransition()` function
- PATCH /restaurants/me/orders/:id/status: Validates transition, updates status + timestamp
- Optimistic concurrency: `WHERE status = :currentStatus`

**Acceptance criteria:**
- [ ] All valid transitions succeed
- [ ] All invalid transitions → 422 INVALID_ORDER_STATUS_TRANSITION
- [ ] `accepted_at`, `prepared_at`, etc. set correctly
- [ ] Concurrent conflicting transitions handled gracefully

---

### ORDER-008, 009, 010, 011 — Order Management and SSE

**Phase:** 5 | **Dependencies:** ORDER-006

**Goals:**
- ORDER-008: Restaurant order list (with filters: status, date, table)
- ORDER-009: Order filters and pagination
- ORDER-010: SSE implementation (Redis pub/sub + SSE stream endpoint)
- ORDER-011: Restaurant SSE endpoint GET /restaurants/me/orders/stream

**Acceptance criteria for ORDER-010:**
- [ ] New order appears in restaurant dashboard within 1 second
- [ ] Order status change published to restaurant's SSE channel
- [ ] SSE connections are authenticated (JWT required)
- [ ] Restaurant A's SSE cannot receive Restaurant B's events

---

### ORDER-012, 013, 014, 015 — Customer Status, Cancellation, Concurrency, History

**Phase:** 5 | **Dependencies:** ORDER-010

**Goals:**
- ORDER-012: GET /public/orders/:id/status (polling endpoint for customers)
- ORDER-013: Order cancellation with reason
- ORDER-014: Concurrent order duplicate prevention test suite
- ORDER-015: Customer order history endpoint

---

## Phase 6: Payments

---

### PAY-001 — Payment Adapter Interface and Razorpay Adapter

**Phase:** 6 | **Dependencies:** ORDER-003

**Goal:** Implement `IPaymentAdapter` interface and `RazorpayAdapter`.

**Files:**
- `apps/api/src/modules/payments/adapters/payment-adapter.interface.ts`
- `apps/api/src/modules/payments/adapters/razorpay.adapter.ts`

**Requirements:**
- Interface: `createOrder`, `verifySignature`, `parseWebhookEvent`, `initiateRefund`
- RazorpayAdapter: Implement all methods using official `razorpay` npm package
- `verifySignature` uses `crypto.timingSafeEqual`

**Acceptance criteria:**
- [ ] Unit tests for `verifySignature` with valid + invalid signatures
- [ ] Timing-safe comparison prevents timing attacks

---

### PAY-002, 003 — Create Payment Order

**Phase:** 6 | **Dependencies:** PAY-001

**Goal:** POST /payments/create-order — creates Razorpay order.

**Requirements:**
- Fetches restaurant's Razorpay credentials from `restaurant_settings`
- Decrypts `razorpay_key_secret_encrypted` using `ENCRYPTION_KEY` env var
- Creates Razorpay order via API (amount in paise)
- Stores `gateway_order_id` in payments record

**Acceptance criteria:**
- [ ] Returns `razorpayOrderId`, `amount`, `keyId`
- [ ] Key secret never returned to client
- [ ] Idempotent: same order → same razorpay order (if already created)

---

### PAY-004, 005 — Payment Verification and Webhook

**Phase:** 6 | **Dependencies:** PAY-002

**Goals:**
- PAY-004: POST /payments/verify — server-side signature verification
- PAY-005: POST /payments/webhook/razorpay — webhook handler with HMAC verification

**Acceptance criteria for PAY-004:**
- [ ] Valid signature → payment marked SUCCESS
- [ ] Invalid signature → 422 PAYMENT_VERIFICATION_FAILED
- [ ] Payment status not updated on invalid signature
- [ ] Loyalty points award job enqueued on SUCCESS

**Acceptance criteria for PAY-005:**
- [ ] Fake webhook (wrong signature) → 400 rejected
- [ ] Valid webhook → payment updated idempotently
- [ ] Duplicate webhook → no double update

---

### PAY-006, 007 — Pay-at-Restaurant and Failure Handling

**Phase:** 6 | **Dependencies:** ORDER-003

**Goals:**
- PAY-006: Cash/counter order workflow (PAY_AT_RESTAURANT status + staff marks as paid)
- PAY-007: Payment failure + retry flow
- PAY-008: Payment failure notification
- PAY-009, 010: Reconciliation query and refund

---

## Phase 7: Promotions and Loyalty

---

### LOYALTY-001 — Loyalty Config CRUD

**Phase:** 7 | **Dependencies:** SUBSCRIPTION-001

**Goal:** Restaurant configures their loyalty programme.

**Requirements:**
- GET + PUT /restaurants/me/loyalty/config
- Feature gate: subscription plan must have `loyalty_enabled=true`
- Validates earn rate values are positive numbers

---

### LOYALTY-002 — Customer Account Creation

**Phase:** 7 | **Dependencies:** ORDER-003

**Goal:** Create customer record and loyalty account when phone is provided at checkout.

**Requirements:**
- On order creation: if `customer_phone` provided, UPSERT customer by `(restaurant_id, phone)`
- Create loyalty_account if not exists
- Store `customer_id` on order

---

### LOYALTY-003 — Points Earn Job

**Phase:** 7 | **Dependencies:** LOYALTY-002, PAY-004

**Goal:** BullMQ job awards loyalty points after payment confirmed.

**Requirements:**
- Job triggered by PaymentSucceededEvent
- Reads loyalty_config earn rate
- Calculates points to earn
- Transaction: UPDATE loyalty_accounts + INSERT loyalty_transactions

**Acceptance criteria:**
- [ ] Points awarded correctly for configured earn rate
- [ ] Points NOT awarded for guest orders (no customer_id)
- [ ] Points NOT awarded when loyalty disabled
- [ ] Job is idempotent (can run twice without double-awarding)

---

### LOYALTY-004, 005 — Points Redemption and Ledger

**Phase:** 7 | **Dependencies:** LOYALTY-003

**Goals:**
- LOYALTY-004: Redemption validation and deduction at order creation time
- LOYALTY-005: Ledger verification — `balance_after` snapshots correct

**Acceptance criteria:**
- [ ] Cannot redeem more points than balance → 422
- [ ] Concurrent redemption: only one succeeds (DB constraint prevents negative balance)
- [ ] Every earn/redeem has correct `balance_after` snapshot

---

### LOYALTY-006, 007 — Rewards CRUD and Redemption

**Phase:** 7 | **Dependencies:** LOYALTY-004

**Goals:**
- LOYALTY-006: Rewards CRUD for restaurant
- LOYALTY-007: Customer can select a reward at checkout (applies to order as loyalty_redemption_amount)

---

### OFFER-001, 002 — Offers and Coupons CRUD

**Phase:** 7 | **Dependencies:** SUBSCRIPTION-001

**Goal:** Restaurants can create and manage offers and coupons.

**Requirements:**
- Offers: all fields from DATABASE.md §28
- Coupons: linked to offer, unique code per restaurant
- Feature gate: `coupons_enabled` on plan

---

### OFFER-003, 004, 005, 006, 007 — Offer Validation Engine

**Phase:** 7 | **Dependencies:** OFFER-001, ORDER-003

**Goals:**
- OFFER-003: Full offer validation service (all conditions from RULE-ENGINE.md §3.3)
- OFFER-004: Discount calculation (percentage + flat + cap)
- OFFER-005: Coupon redemption tracking in offer_usages
- OFFER-006: Happy hour time-based validation (restaurant timezone)
- OFFER-007: Per-customer usage limit enforcement

**Acceptance criteria:**
- [ ] Expired offer → validation error
- [ ] Usage limit reached → validation error
- [ ] Per-customer limit → validation error
- [ ] Concurrent coupon use: usage_count not exceeded even under race condition
- [ ] Discount capped correctly at max_discount_amount

---

### UPSELL-001, 002, 003, 004 — Upsell Rules Engine

**Phase:** 7 | **Dependencies:** MENU-010

**Goals:**
- UPSELL-001: Upsell rules CRUD
- UPSELL-002: Rule evaluation engine (all trigger types from RULE-ENGINE.md §2)
- UPSELL-003: POST /public/restaurants/:id/upsell/evaluate endpoint
- UPSELL-004: Cart-based trigger integration in customer app

**Acceptance criteria:**
- [ ] `item_added` trigger fires correctly
- [ ] `cart_amount` trigger fires at correct threshold
- [ ] Recommended items already in cart are not re-suggested
- [ ] Rules sorted by priority (highest first)
- [ ] Rules cached per restaurant (invalidated on rule change)

---

## Phase 8: Analytics, Admin, and Polish

---

### ANALYTICS-001 — Restaurant Dashboard Stats

**Phase:** 8 | **Dependencies:** Phase 5, 6 complete

**Goal:** GET /restaurants/me/analytics/dashboard

**Requirements:**
- Today's order count, revenue, average order value
- Live order counts by status (NEW, ACCEPTED, PREPARING, READY)
- Date range support (?from=&to=)

---

### ANALYTICS-002, 003, 004, 005 — Extended Analytics

**Goals:**
- ANALYTICS-002: Top selling items (by quantity and by revenue)
- ANALYTICS-003: Orders by time of day (hourly breakdown)
- ANALYTICS-004: Revenue over time (daily/weekly)
- ANALYTICS-005: Customer analytics (new vs returning, total customers)

**Acceptance criteria:**
- [ ] All queries scoped to restaurant (no cross-tenant data)
- [ ] Queries execute in < 500ms for typical restaurant (verified with EXPLAIN ANALYZE)

---

### ADMIN-001, 002, 003, 004 — DineLy Admin

**Phase:** 8

**Goals:**
- ADMIN-001: Admin restaurant overview (list, filters by status, search)
- ADMIN-002: Admin subscription management (change plan, extend trial, suspend)
- ADMIN-003: Admin platform analytics (MRR, churn, active counts)
- ADMIN-004: Audit log viewer with filters (by restaurant, by action, by date)

---

### FEEDBACK-001, 002 — Feedback System

**Phase:** 8 | **Dependencies:** ORDER-007

**Goals:**
- FEEDBACK-001: POST /public/orders/:id/feedback (one per order, 1-5 stars + comment)
- FEEDBACK-002: GET /restaurants/me/feedback (list + summary stats)

---

### NOTIF-001 — Email Notifications

**Phase:** 8 | **Dependencies:** SETUP-002

**Goal:** Send transactional emails via Resend.

**Emails to implement:**
- Welcome email (new restaurant created)
- Trial expiry warning (7 days before)
- Trial expired notice
- New order notification (to restaurant notification_email)
- Password reset email

**Acceptance criteria:**
- [ ] Emails sent via BullMQ job (not synchronously blocking requests)
- [ ] Email failures retried 3 times with backoff
- [ ] No credentials or sensitive data in email templates

---

## Task Dependency Summary

```
Phase 1:  SETUP-001 → SETUP-002,003,004,005 → SETUP-006
          SETUP-002 → DB-001 → DB-002 → DB-003
          DB-002 → AUTH-001 → AUTH-002 → AUTH-003 → AUTH-004
          AUTH-003 → AUTH-005
          AUTH-003 → AUTH-006

Phase 2:  AUTH-005 → TENANT-001 → TENANT-002 → RESTAURANT-001
          TENANT-002 → SUBSCRIPTION-001 → SUBSCRIPTION-002
          RESTAURANT-001 → STAFF-001

Phase 3:  RESTAURANT-001 → MENU-001 → MENU-002 → MENU-003,004
          SETUP-002 → MENU-005
          MENU-002 → MENU-006,007,008,009,010

Phase 4:  RESTAURANT-001 → TABLE-001 → TABLE-002 → TABLE-003
          TABLE-003 → QR-001 → QR-002,003
          MENU-010 → QR-002

Phase 5:  QR-001 + MENU-010 → ORDER-001 → ORDER-002 → ORDER-003
          ORDER-003 → ORDER-004,005
          ORDER-003 → ORDER-006 → ORDER-007
          ORDER-007 → ORDER-008,009
          ORDER-007 → ORDER-010 → ORDER-011
          ORDER-003 → ORDER-012,013,014,015

Phase 6:  ORDER-003 → PAY-001 → PAY-002 → PAY-003 → PAY-004,005
          ORDER-003 → PAY-006,007,008,009,010

Phase 7:  SUBSCRIPTION-001 → LOYALTY-001
          ORDER-003 → LOYALTY-002
          LOYALTY-002 + PAY-004 → LOYALTY-003 → LOYALTY-004 → LOYALTY-005
          LOYALTY-004 → LOYALTY-006 → LOYALTY-007
          SUBSCRIPTION-001 → OFFER-001 → OFFER-002
          OFFER-001 + ORDER-003 → OFFER-003 → OFFER-004,005,006,007
          MENU-010 → UPSELL-001 → UPSELL-002 → UPSELL-003 → UPSELL-004

Phase 8:  Phase5,6 → ANALYTICS-001 → 002,003,004,005
          TENANT-002 → ADMIN-001 → ADMIN-002,003,004
          ORDER-007 → FEEDBACK-001,002
          SETUP-002 → NOTIF-001
```

**Total task count:** 105 implementation tasks

**Parallelizable groups:**
- SETUP-003/004/005 can run in parallel (independent frontend apps)
- SETUP-006 can run in parallel with DB-001
- AUTH-005 and AUTH-006 can run in parallel (independent features)
- MENU-003 and MENU-004 can run in parallel (variants vs addons)
- Phase 6 (PAY) can start as soon as ORDER-003 is complete — frontend and backend in parallel
- Phase 7 (LOYALTY) and (OFFERS) can run in parallel after their shared dependencies
