# DineLy — High Level Design (HLD)

> **Document type:** System architecture and flow diagrams
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. System Architecture Overview

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              INTERNET                                        │
└──────────────────────────────┬───────────────────────────────────────────────┘
                               │
               ┌───────────────┼───────────────┐
               │               │               │
    ┌──────────▼──────┐ ┌─────▼──────┐ ┌──────▼──────────┐
    │  Customer PWA   │ │ Restaurant │ │  DineLy Admin   │
    │  apps/customer  │ │ Dashboard  │ │  apps/admin     │
    │  (Next.js 14)   │ │apps/restaur│ │  (Next.js 14)   │
    │  Mobile-first   │ │(Next.js 14)│ │  Internal only  │
    └────────┬────────┘ └─────┬──────┘ └──────┬──────────┘
             │                │               │
             └────────────────┼───────────────┘
                              │ HTTPS
                              │ REST + SSE
                   ┌──────────▼──────────┐
                   │   NestJS API Server │
                   │   apps/api          │
                   │                     │
                   │  ┌───────────────┐  │
                   │  │ TenantMiddle  │  │
                   │  │ JwtAuthGuard  │  │
                   │  │ RolesGuard    │  │
                   │  │ TenantGuard   │  │
                   │  └───────────────┘  │
                   │                     │
                   │  Domain Modules:    │
                   │  auth / users       │
                   │  restaurants        │
                   │  menu               │
                   │  tables / qr        │
                   │  orders             │
                   │  payments           │
                   │  loyalty / offers   │
                   │  upsell             │
                   │  analytics          │
                   │  subscriptions      │
                   │  admin              │
                   └──────────┬──────────┘
                              │
          ┌───────────────────┼───────────────────┐
          │                   │                   │
 ┌────────▼──────┐  ┌────────▼───────┐  ┌────────▼──────┐
 │  PostgreSQL   │  │    Redis       │  │ Cloudflare R2  │
 │  16           │  │  Cache + Queue │  │ Image Storage  │
 └───────────────┘  └────────────────┘  └───────────────┘
                              │
                    ┌─────────┴─────────┐
                    │   External APIs   │
                    │  Razorpay         │
                    │  Resend/SES       │
                    └───────────────────┘
```

---

## 2. Request Flow

### 2.1 Authenticated Restaurant Request

```
Client                  API Server              Database            Redis
  │                         │                       │                │
  │  GET /restaurants/me/   │                       │                │
  │  menu/items             │                       │                │
  │  Authorization: Bearer  │                       │                │
  │─────────────────────►   │                       │                │
  │                         │  JwtAuthGuard          │                │
  │                         │  ─ verify JWT sig      │                │
  │                         │  ─ check expiry        │                │
  │                         │  ─ attach user context │                │
  │                         │                       │                │
  │                         │  RolesGuard            │                │
  │                         │  ─ check role          │                │
  │                         │                       │                │
  │                         │  TenantGuard           │                │
  │                         │  ─ extract restaurantId│                │
  │                         │  ─ scope request       │                │
  │                         │                       │                │
  │                         │  Check cache ─────────────────────►    │
  │                         │                       │  MISS           │
  │                         │  Query DB ────────────►                │
  │                         │  WHERE restaurant_id=  │                │
  │                         │◄──────────────────────│                │
  │                         │  Cache result ─────────────────────►   │
  │                         │                       │                │
  │◄─────────────────────   │                       │                │
  │  200 { items: [...] }   │                       │                │
```

### 2.2 Unauthenticated Public Request

Public routes (customer menu, QR validation) do not require authentication but ARE rate-limited and validated.

---

## 3. Customer QR Ordering Flow

### Step-by-step

```
Customer              API (Public)           Database           Restaurant Dashboard
   │                      │                      │                     │
   │  Scans QR code        │                      │                     │
   │  URL: /qr/{token}    │                      │                     │
   │─────────────────────►│                      │                     │
   │                      │  1. Validate QR token │                     │
   │                      │  SELECT * FROM qr_codes WHERE token=?       │
   │                      │  Verify: is_active=true                     │
   │                      │─────────────────────►│                     │
   │                      │◄─────────────────────│                     │
   │                      │  2. Validate restaurant│                    │
   │                      │  is_active=true, subscription valid         │
   │                      │  3. Validate table: is_active=true          │
   │                      │                      │                     │
   │  3. Return restaurant │                      │                     │
   │  context + branding  │                      │                     │
   │◄─────────────────────│                      │                     │
   │                      │                      │                     │
   │  4. Customer loads menu: GET /restaurants/{id}/menu               │
   │─────────────────────►│                      │                     │
   │                      │  Check Redis cache   │                     │
   │                      │  ─ HIT: return cache │                     │
   │                      │  ─ MISS: query DB    │                     │
   │◄─────────────────────│                      │                     │
   │  Branded menu with   │                      │                     │
   │  categories, items   │                      │                     │
   │  variants, add-ons   │                      │                     │
   │                      │                      │                     │
   │  5. Customer builds cart                    │                     │
   │     Adds Burger + Extra Cheese              │                     │
   │     Upsell trigger evaluated client-side    │                     │
   │     Shows: "Add Fries +₹60?"               │                     │
   │                      │                      │                     │
   │  6. POST /orders     │                      │                     │
   │  {tableId, qrToken,  │                      │                     │
   │   items, coupon?,    │                      │                     │
   │   idempotencyKey}    │                      │                     │
   │─────────────────────►│                      │                     │
   │                      │  Server-side validation:                   │
   │                      │  ─ Validate QR still active               │
   │                      │  ─ Validate table belongs to restaurant    │
   │                      │  ─ Re-fetch all item prices from DB        │
   │                      │  ─ Validate all items available            │
   │                      │  ─ Validate coupon (if provided)           │
   │                      │  ─ Calculate total server-side             │
   │                      │  ─ Check idempotency key (no duplicate)   │
   │                      │                      │                     │
   │                      │  BEGIN TRANSACTION   │                     │
   │                      │  ─ INSERT order + items (with snapshots)   │
   │                      │  ─ INSERT payment record                  │
   │                      │  ─ Increment coupon usage (if used)       │
   │                      │  COMMIT               │                     │
   │                      │                      │                     │
   │                      │  Publish SSE event ──────────────────────►│
   │                      │  {type: "order.created", orderId, table}  │
   │                      │                      │                     │
   │◄─────────────────────│                      │                     │
   │  201 {orderId,       │                      │                     │
   │       orderNumber,   │                      │                     │
   │       totalAmount,   │                      │                     │
   │       paymentDetails}│                      │                     │
   │                      │                      │                     │
   │  7. Customer polls order status             │                     │
   │  GET /orders/{id}/status every 10s          │                     │
   │─────────────────────►│                      │                     │
   │◄─────────────────────│  {status: "ACCEPTED"}│                     │
```

---

## 4. Payment Flow

```
Customer              API Server            Razorpay              Database
   │                      │                     │                      │
   │  Order placed        │                     │                      │
   │  (order created with │                     │                      │
   │   payment PENDING)   │                     │                      │
   │                      │                     │                      │
   │  POST /payments/     │                     │                      │
   │  create-order        │                     │                      │
   │  {orderId}           │                     │                      │
   │─────────────────────►│                     │                      │
   │                      │  Create Razorpay    │                      │
   │                      │  order              │                      │
   │                      │  (amount, currency) │                      │
   │                      │────────────────────►│                      │
   │                      │◄────────────────────│                      │
   │                      │  {razorpay_order_id}│                      │
   │                      │  Store in payments  │                      │
   │                      │  table              │                      │
   │◄─────────────────────│                     │                      │
   │  {razorpayOrderId,   │                     │                      │
   │   keyId, amount}     │                     │                      │
   │                      │                     │                      │
   │  Customer pays via   │                     │                      │
   │  Razorpay checkout   │                     │                      │
   │  (UPI/card/etc.)     │                     │                      │
   │────────────────────────────────────────────►                     │
   │                      │                     │  Payment processed   │
   │◄────────────────────────────────────────────                     │
   │  {paymentId,         │                     │                      │
   │   signature}         │                     │                      │
   │                      │                     │                      │
   │  POST /payments/verify                     │                      │
   │  {orderId, razorpayPaymentId, signature}   │                      │
   │─────────────────────►│                     │                      │
   │                      │  Verify signature:  │                      │
   │                      │  HMAC-SHA256(       │                      │
   │                      │  orderId|paymentId, │                      │
   │                      │  key_secret)        │                      │
   │                      │  ────────────────── │                      │
   │                      │  If valid:          │                      │
   │                      │  UPDATE payments    │                      │
   │                      │  SET status=SUCCESS │                      │
   │                      │  Award loyalty pts  │                      │
   │◄─────────────────────│                     │                      │
   │  {success: true}     │                     │                      │
   │                      │                     │                      │
   │         [Separately: Razorpay webhook]      │                      │
   │                      │◄────────────────────│                      │
   │                      │  POST /webhook/     │                      │
   │                      │  razorpay           │                      │
   │                      │  Verify signature   │                      │
   │                      │  Idempotent update  │                      │
   │                      │─────────────────────────────────────────►  │
   │                      │  UPDATE payments if │                      │
   │                      │  not already SUCCESS│                      │
```

---

## 5. Restaurant Order Management Flow

```
Restaurant Dashboard        API Server              Database
        │                       │                       │
        │  Connect SSE stream   │                       │
        │  GET /orders/stream   │                       │
        │──────────────────────►│                       │
        │  (persistent HTTP)    │  Subscribe to         │
        │                       │  Redis channel:       │
        │                       │  orders:{restaurantId}│
        │                       │                       │
        │  [Customer places order on another tab]       │
        │                       │                       │
        │                       │◄── Redis pub/sub ─────│
        │◄──────────────────────│  SSE: order.created   │
        │  event: order.created │  {orderId, table,     │
        │  {order details}      │   items, total}       │
        │                       │                       │
        │  Staff clicks ACCEPT  │                       │
        │  PATCH /orders/{id}   │                       │
        │  /status              │                       │
        │  {status: "ACCEPTED"} │                       │
        │──────────────────────►│                       │
        │                       │  Validate transition  │
        │                       │  NEW → ACCEPTED ✅    │
        │                       │  UPDATE orders        │
        │                       │  SET status=ACCEPTED  │
        │                       │  SET accepted_at=now()│
        │                       │─────────────────────►│
        │                       │  Publish SSE event    │
        │                       │  (for customer status)│
        │◄──────────────────────│                       │
        │  200 {updated order}  │                       │
```

---

## 6. Loyalty Flow

```
Customer              API Server               Database
   │                      │                        │
   │  Order placed        │                        │
   │  (phone provided)    │                        │
   │                      │  POST-ORDER JOB:        │
   │                      │  1. Find/create customer│
   │                      │  record by phone        │
   │                      │─────────────────────────►
   │                      │  2. Find/create loyalty │
   │                      │  account for restaurant │
   │                      │─────────────────────────►
   │                      │  3. Read loyalty_config  │
   │                      │  earn_points_per_amount │
   │                      │─────────────────────────►
   │                      │  4. Calculate points:   │
   │                      │  pts = floor(           │
   │                      │   total / earn_amount_  │
   │                      │   divisor *             │
   │                      │   earn_points_per_amount│
   │                      │  )                      │
   │                      │  5. BEGIN TRANSACTION:  │
   │                      │  UPDATE loyalty_accounts│
   │                      │  SET points_balance +=  │
   │                      │  INSERT loyalty_transaction│
   │                      │  COMMIT                 │
   │                      │─────────────────────────►
   │                      │                        │
   │  [Later: Customer wants to redeem]             │
   │                      │                        │
   │  At checkout:        │                        │
   │  POST /orders with   │                        │
   │  {redeemPoints: 500} │                        │
   │─────────────────────►│                        │
   │                      │  1. Fetch loyalty_account│
   │                      │  2. Validate balance >= 500
   │                      │  3. Validate min_order   │
   │                      │  4. Calculate redemption │
   │                      │  value from rewards     │
   │                      │  5. Apply as discount in│
   │                      │  price calculation      │
   │                      │  6. Record in order     │
   │                      │  loyalty_points_redeemed│
   │                      │  7. TRANSACTION: deduct │
   │                      │  balance + log ledger   │
   │◄─────────────────────│                        │
   │  Order total reduced │                        │
   │  by redemption value │                        │
```

---

## 7. QR System Flow

```
Restaurant Admin          API Server              Storage (R2)       Customer
       │                      │                       │                 │
       │  POST /tables        │                       │                 │
       │  {name: "Table 5"}   │                       │                 │
       │─────────────────────►│                       │                 │
       │                      │  INSERT tables        │                 │
       │                      │  INSERT qr_codes      │                 │
       │                      │  token = uuid_v4()    │                 │
       │                      │                       │                 │
       │                      │  Enqueue job:         │                 │
       │                      │  generate-qr-image    │                 │
       │◄─────────────────────│                       │                 │
       │  201 {table, qrToken}│                       │                 │
       │                      │                       │                 │
       │  [Background job]    │                       │                 │
       │                      │  Generate QR image    │                 │
       │                      │  URL: /qr/{token}     │                 │
       │                      │─────────────────────►│                 │
       │                      │  Upload PNG to R2     │                 │
       │                      │◄─────────────────────│                 │
       │                      │  UPDATE qr_codes      │                 │
       │                      │  SET qr_image_url=... │                 │
       │                      │                       │                 │
       │  GET /tables         │                       │                 │
       │─────────────────────►│                       │                 │
       │◄─────────────────────│                       │                 │
       │  [{table, qr_image_url, download_url}]       │                 │
       │                      │                       │                 │
       │  [Admin prints QR code and places at table]  │                 │
       │                      │                       │                 │
       │  [Customer scans QR] │                       │  Scan QR →      │
       │                      │                       │  GET /qr/{token}│
       │                      │◄──────────────────────────────────────  │
       │                      │  Validate token        │                 │
       │                      │  Return restaurant +  │                 │
       │                      │  table context        │                 │
       │                      │──────────────────────────────────────►  │
       │                      │                       │                 │
       │  [Admin regenerates QR — old QR immediately revoked]          │
       │  POST /tables/{id}/  │                       │                 │
       │  regenerate-qr       │                       │                 │
       │─────────────────────►│                       │                 │
       │                      │  UPDATE old qr_codes  │                 │
       │                      │  SET is_active=false  │                 │
       │                      │  revoked_at=now()     │                 │
       │                      │  INSERT new qr_codes  │                 │
       │                      │  with new token       │                 │
       │                      │  (old QR → 404 on scan)│                │
```

---

## 8. Subscription / Trial Flow

```
DineLy Admin          API Server            Database           Restaurant Owner
      │                    │                     │                    │
      │  POST /admin/       │                     │                    │
      │  restaurants        │                     │                    │
      │  {name, email,      │                     │                    │
      │   planId, trial}    │                     │                    │
      │──────────────────►  │                     │                    │
      │                     │  CREATE restaurant  │                    │
      │                     │  CREATE subscription│                    │
      │                     │  status=TRIAL       │                    │
      │                     │  trial_ends_at=+30d │                    │
      │                     │  CREATE user (OWNER)│                    │
      │                     │  GENERATE access_key│                    │
      │                     │─────────────────────►                   │
      │                     │  Enqueue: send      │                    │
      │                     │  welcome email with │                    │
      │                     │  access key + creds │                    │
      │◄──────────────────  │                     │                    │
      │  201 {restaurantId} │                     │                    │
      │                     │                     │  Email: Welcome    │
      │                     │                     │◄─────────────────  │
      │                     │                     │  Credentials +     │
      │                     │                     │  dashboard link    │
      │                     │                     │                    │
      │  [30 days later — trial expiry check job] │                    │
      │                     │                     │                    │
      │                     │  CRON JOB:          │                    │
      │                     │  Find subscriptions │                    │
      │                     │  WHERE status=TRIAL │                    │
      │                     │  AND trial_ends_at  │                    │
      │                     │  < now()            │                    │
      │                     │─────────────────────►                   │
      │                     │  UPDATE status=EXPIRED                  │
      │                     │  Enqueue expiry     │                    │
      │                     │  reminder email     │                    │
      │                     │  Restaurant dashboard now shows         │
      │                     │  "Trial expired" banner                 │
      │                     │  Ordering may be restricted per config  │
```

---

## 9. Authentication Flow

```
User                  API Server            Database             Client
 │                        │                     │                  │
 │  POST /auth/login       │                     │                  │
 │  {email, password}      │                     │                  │
 │────────────────────────►│                     │                  │
 │                         │  1. Rate check      │                  │
 │                         │  2. Find user by email               │
 │                         │─────────────────────►                │
 │                         │◄─────────────────────                │
 │                         │  3. bcrypt.compare()│                  │
 │                         │  4. Check is_active │                  │
 │                         │  5. Find restaurantId from staff table│
 │                         │  6. Generate JWT (15m)               │
 │                         │  7. Generate refresh token (7d)      │
 │                         │  8. Hash + store refresh token       │
 │                         │─────────────────────►                │
 │                         │  9. Update last_login_at             │
 │◄────────────────────────│                     │                  │
 │  {accessToken}          │                     │                  │
 │  + Set-Cookie: refresh  │                     │                  │
 │                         │                     │                  │
 │  [Store accessToken     │                     │                  │
 │   in memory]            │                     │                  │
 │                         │                     │                  │
 │  [15 min later]         │                     │                  │
 │  POST /auth/refresh     │                     │                  │
 │  (cookie auto-sent)     │                     │                  │
 │────────────────────────►│                     │                  │
 │                         │  1. Extract refresh │                  │
 │                         │  token from cookie  │                  │
 │                         │  2. Hash and query DB               │
 │                         │─────────────────────►                │
 │                         │  3. Validate: not   │                  │
 │                         │  revoked, not expired               │
 │                         │  4. Revoke old token│                  │
 │                         │  5. Issue new access│                  │
 │                         │  + refresh tokens   │                  │
 │◄────────────────────────│                     │                  │
 │  {accessToken}          │                     │                  │
 │  + new refresh cookie   │                     │                  │
```

---

## 10. Admin Flow

```
DineLy SUPER_ADMIN              API Server               Database
          │                          │                        │
          │  GET /admin/restaurants  │                        │
          │  Authorization: Bearer   │                        │
          │─────────────────────────►│                        │
          │                          │  JwtAuthGuard: valid   │
          │                          │  RolesGuard: SUPER_ADMIN
          │                          │  TenantGuard: BYPASS   │
          │                          │  (restaurantId=null    │
          │                          │   in JWT)              │
          │                          │                        │
          │                          │  Query WITHOUT         │
          │                          │  restaurant_id filter  │
          │                          │  (SUPER_ADMIN path)    │
          │                          │─────────────────────►  │
          │◄─────────────────────────│                        │
          │  [{all restaurants +     │                        │
          │    subscription status + │                        │
          │    usage stats}]         │                        │
          │                          │                        │
          │  All SUPER_ADMIN actions │                        │
          │  are audit-logged:       │                        │
          │                          │  INSERT audit_logs     │
          │                          │  {adminId, action,     │
          │                          │   restaurantId targeted│
          │                          │   old/new values}      │
```

---

## 11. Menu Cache Invalidation Flow

```
Restaurant Admin          API Server            Redis          PostgreSQL
       │                       │                   │                 │
       │  PATCH /menu/items/{id}│                  │                 │
       │  {base_price: 220}    │                   │                 │
       │──────────────────────►│                   │                 │
       │                       │  Validate request │                 │
       │                       │  TenantGuard OK   │                 │
       │                       │                   │                 │
       │                       │  UPDATE menu_items│                 │
       │                       │  SET base_price=220               │
       │                       │─────────────────────────────────►  │
       │                       │◄─────────────────────────────────  │
       │                       │                   │                 │
       │                       │  DEL menu:{restaurantId}           │
       │                       │──────────────────►│                 │
       │                       │                   │  Cache cleared  │
       │◄──────────────────────│                   │                 │
       │  200 {updated item}   │                   │                 │
       │                       │                   │                 │
       │  [Next customer loads menu]               │                 │
       │                       │                   │                 │
       │              GET /public/menu/{restaurantId}               │
       │                       │  GET menu:{restaurantId}           │
       │                       │──────────────────►│                 │
       │                       │  MISS             │                 │
       │                       │  Query DB ────────────────────────►│
       │                       │◄───────────────────────────────────│
       │                       │  SET menu:{restaurantId} TTL=5m    │
       │                       │──────────────────►│                 │
       │                       │                   │  Cached         │
       │              ◄── 200 {menu with ₹220 price}               │
```

---

## 12. Upsell Rules Flow

```
Customer App          API Server
     │                    │
     │  Cart updated:     │
     │  Items: [Burger]   │
     │  POST /orders/     │
     │  evaluate-upsell   │
     │  {restaurantId,    │
     │   items: [...]}    │
     │───────────────────►│
     │                    │  1. Load upsell rules
     │                    │  from cache/DB for restaurant
     │                    │  WHERE is_active=true
     │                    │  AND (start_at IS NULL OR start_at <= now())
     │                    │  AND (end_at IS NULL OR end_at >= now())
     │                    │
     │                    │  2. Evaluate rules against cart:
     │                    │  Rule: trigger_type=item_added
     │                    │        trigger_item_id=Burger.id
     │                    │  → MATCH
     │                    │  Recommended: Fries (+₹60)
     │                    │  Message: "Add Fries for just ₹60!"
     │                    │
     │                    │  Rule: trigger_type=cart_amount
     │                    │        trigger_amount=450
     │                    │  cart_total=₹180 < ₹450 → NO MATCH
     │                    │
     │                    │  3. Sort by priority DESC
     │                    │  4. Return top N recommendations
     │◄───────────────────│
     │  [{              } │
     │   message: "Add   │
     │   Fries for ₹60!" │
     │   item: {Fries},  │
     │   discount: 0}]   │
     │                    │
     │  [Customer accepts │
     │   Fries added to   │
     │   cart]            │
```

---

## 13. Offer / Coupon Validation Flow

```
Customer App          API Server            Database
     │                    │                     │
     │  POST /orders      │                     │
     │  {items, coupon:   │                     │
     │   "HAPPYHOUR10"}   │                     │
     │───────────────────►│                     │
     │                    │  1. Lookup coupon:   │
     │                    │  SELECT c.*, o.*     │
     │                    │  FROM coupons c      │
     │                    │  JOIN offers o ON    │
     │                    │  WHERE c.code=       │
     │                    │  'HAPPYHOUR10'       │
     │                    │  AND c.restaurant_id │
     │                    │  = {tenantId}        │
     │                    │─────────────────────►│
     │                    │◄─────────────────────│
     │                    │                     │
     │                    │  2. Validate offer:  │
     │                    │  ─ is_active = true  │
     │                    │  ─ now() between start_at and end_at
     │                    │  ─ current time in happy hour window
     │                    │  ─ usage_count < usage_limit (if set)
     │                    │  ─ customer eligible (first_order/repeat)
     │                    │  ─ cart total >= min_order_amount
     │                    │                     │
     │                    │  3. Calculate discount:
     │                    │  type=percentage, value=10
     │                    │  cart_total=₹300
     │                    │  discount = ₹30
     │                    │  max_discount_cap? → apply if set
     │                    │                     │
     │                    │  4. Deduct from total
     │                    │  5. Record in offer_usages (in transaction)
     │◄───────────────────│                     │
     │  {total: ₹270,     │                     │
     │   discount: ₹30}   │                     │
```

---

## 14. Data Flow Summary

```
External Input → Validation → Business Logic → Repository → DB
                     │               │               │
               Client never     Server owns    restaurant_id
               trusted for:     all pricing:   always present
               - prices         - base_price    in WHERE clause
               - discounts      - variant delta
               - restaurant_id  - addon total
               - table_id       - coupon disc.
               - loyalty balance- loyalty redemp
               - availability   - tax
               - role           - final total
```
