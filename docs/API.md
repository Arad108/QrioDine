# DineLy — API Architecture

> This is the original plan. What was built, and where it differs, is in [MANAGEMENT.md](MANAGEMENT.md).

> **Document type:** API design specification
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. API Design Principles

- **REST** over HTTP/1.1 with JSON bodies
- **Versioned** at `/api/v1/` (future versions add `/v2/` without breaking v1)
- **No endpoint exists without a real use case** — endpoints map to actual user flows
- **Tenant context** extracted from JWT, never from request body
- **Server-side authoritative** for prices, discounts, availability, and loyalty balances
- **Idempotency** for all state-changing operations where duplication risk exists
- **Consistent error format** across all endpoints

---

## 2. Base URL and Versioning

```
Production:  https://api.dinely.com/api/v1
Staging:     https://api-staging.dinely.com/api/v1
Local:       http://localhost:3001/api/v1
```

---

## 3. Authentication

All authenticated endpoints require:
```
Authorization: Bearer <accessToken>
```

Public endpoints (customer menu, QR validation, order creation) require no auth token but are rate-limited.

---

## 4. Request / Response Conventions

### Request Headers
```
Content-Type: application/json
Authorization: Bearer <token>   (authenticated routes)
```

### Response Envelope
```json
{
  "success": true,
  "data": { },
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 20,
    "totalPages": 5
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "COUPON_EXPIRED",
    "message": "This coupon has expired",
    "details": []
  }
}
```

### HTTP Status Codes
| Status | Meaning |
|---|---|
| 200 | Success |
| 201 | Created |
| 204 | No content (DELETE) |
| 400 | Validation error / Bad request |
| 401 | Unauthenticated |
| 403 | Forbidden (wrong role, wrong tenant, feature not available) |
| 404 | Not found |
| 409 | Conflict (duplicate idempotency key, duplicate name) |
| 422 | Business rule violation (item unavailable, coupon invalid) |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error |

### Pagination Query Parameters
```
?page=1&limit=20&sortBy=created_at&sortOrder=desc
```

### Date Format
ISO 8601: `2026-08-26T11:00:00.000Z`

---

## 5. API Modules

### Module Map

| Module | Prefix | Auth | Tenant scoped |
|---|---|---|---|
| Auth | `/auth` | Mixed | No |
| Restaurants | `/restaurants/me` | Required | Yes |
| Staff | `/restaurants/me/staff` | Required | Yes |
| Tables | `/restaurants/me/tables` | Required | Yes |
| Menu | `/restaurants/me/menu` | Required | Yes |
| Orders (restaurant side) | `/restaurants/me/orders` | Required | Yes |
| Analytics | `/restaurants/me/analytics` | Required | Yes |
| Loyalty Config | `/restaurants/me/loyalty` | Required | Yes |
| Offers | `/restaurants/me/offers` | Required | Yes |
| Upsell Rules | `/restaurants/me/upsell-rules` | Required | Yes |
| Subscriptions | `/subscriptions` | Required | Yes |
| Payments | `/payments` | Mixed | Yes |
| Public Menu | `/public/menu` | None | By QR/restaurantId |
| Public Orders | `/public/orders` | None | By QR/restaurantId |
| Admin | `/admin` | Required (SUPER_ADMIN) | Cross-tenant |
| Uploads | `/uploads` | Required | Yes |

---

## 6. Endpoint Reference

### 6.1 Authentication Endpoints

```
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout
POST   /auth/forgot-password
POST   /auth/reset-password
GET    /auth/me
```

**POST /auth/login**
```json
Request:  { "email": "string", "password": "string" }
Response: { "accessToken": "string", "user": { "id", "email", "role", "restaurantId", "firstName", "lastName" } }
Cookie:   refresh_token (httpOnly)
```

**POST /auth/refresh**
```json
Request:  (cookie auto-sent)
Response: { "accessToken": "string" }
Cookie:   new refresh_token (httpOnly)
```

---

### 6.2 Restaurant Profile Endpoints

```
GET    /restaurants/me
PATCH  /restaurants/me
GET    /restaurants/me/settings
PATCH  /restaurants/me/settings
GET    /restaurants/me/dashboard
```

**GET /restaurants/me/dashboard** — Returns today's stats: order count, revenue, pending orders, top items.

---

### 6.3 Staff Management

```
GET    /restaurants/me/staff
POST   /restaurants/me/staff
GET    /restaurants/me/staff/:staffId
PATCH  /restaurants/me/staff/:staffId
DELETE /restaurants/me/staff/:staffId
```

**POST /restaurants/me/staff**
```json
Request:
{
  "email": "string",
  "firstName": "string",
  "lastName": "string",
  "phone": "string",
  "permissions": ["VIEW_ORDERS", "MANAGE_ORDER_STATUS", "TOGGLE_AVAILABILITY"]
}
Response: { "staff": { ... }, "temporaryPasswordSent": true }
```

---

### 6.4 Tables and QR Endpoints

```
GET    /restaurants/me/tables
POST   /restaurants/me/tables
GET    /restaurants/me/tables/:tableId
PATCH  /restaurants/me/tables/:tableId
DELETE /restaurants/me/tables/:tableId
POST   /restaurants/me/tables/:tableId/regenerate-qr
GET    /restaurants/me/tables/:tableId/qr-download
```

**POST /restaurants/me/tables/:tableId/regenerate-qr**
- Revokes current QR token (sets `is_active = false`)
- Creates new QR token
- Enqueues QR image generation
- Response: `{ "qrToken": "new-token", "qrImageUrl": null }` (image URL populated asynchronously)

---

### 6.5 Menu Categories

```
GET    /restaurants/me/menu/categories
POST   /restaurants/me/menu/categories
GET    /restaurants/me/menu/categories/:categoryId
PATCH  /restaurants/me/menu/categories/:categoryId
DELETE /restaurants/me/menu/categories/:categoryId
PATCH  /restaurants/me/menu/categories/reorder
```

**PATCH /restaurants/me/menu/categories/reorder**
```json
Request: { "order": [{ "id": "uuid", "sort_order": 0 }, { "id": "uuid", "sort_order": 1 }] }
```

---

### 6.6 Menu Items

```
GET    /restaurants/me/menu/items
POST   /restaurants/me/menu/items
GET    /restaurants/me/menu/items/:itemId
PATCH  /restaurants/me/menu/items/:itemId
DELETE /restaurants/me/menu/items/:itemId
PATCH  /restaurants/me/menu/items/:itemId/availability
PATCH  /restaurants/me/menu/items/bulk-availability
```

**PATCH /restaurants/me/menu/items/:itemId/availability**
```json
Request:  { "is_available": false }
Response: { "id": "uuid", "is_available": false }
Side effect: Immediately invalidates menu cache for restaurant
```

---

### 6.7 Variants and Add-ons

```
GET    /restaurants/me/menu/items/:itemId/variant-groups
POST   /restaurants/me/menu/items/:itemId/variant-groups
PATCH  /restaurants/me/menu/items/:itemId/variant-groups/:groupId
DELETE /restaurants/me/menu/items/:itemId/variant-groups/:groupId

POST   /restaurants/me/menu/items/:itemId/variant-groups/:groupId/variants
PATCH  .../:variantId
DELETE .../:variantId

GET    /restaurants/me/menu/items/:itemId/addon-groups
POST   /restaurants/me/menu/items/:itemId/addon-groups
(similar CRUD for addon groups and addons)
```

---

### 6.8 Orders (Restaurant Side)

```
GET    /restaurants/me/orders
GET    /restaurants/me/orders/:orderId
PATCH  /restaurants/me/orders/:orderId/status
GET    /restaurants/me/orders/stream        (SSE endpoint)
GET    /restaurants/me/orders/stats         (summary counts by status)
```

**GET /restaurants/me/orders** — Query params:
```
?status=NEW,ACCEPTED&date=2026-08-26&tableId=uuid&page=1&limit=20
```

**PATCH /restaurants/me/orders/:orderId/status**
```json
Request:  { "status": "ACCEPTED" }
          { "status": "REJECTED", "reason": "Kitchen capacity full" }
Response: { "order": { ...updated order } }
Errors:   422 INVALID_ORDER_STATUS_TRANSITION if transition not allowed
```

**GET /restaurants/me/orders/stream** — SSE
```
Content-Type: text/event-stream

event: order.created
data: {"orderId":"uuid","table":"Table 5","items":[...],"total":350}

event: order.status_changed
data: {"orderId":"uuid","previousStatus":"NEW","status":"ACCEPTED"}

event: ping
data: {}
```

---

### 6.9 Analytics

```
GET    /restaurants/me/analytics/dashboard
GET    /restaurants/me/analytics/orders
GET    /restaurants/me/analytics/items
GET    /restaurants/me/analytics/revenue
GET    /restaurants/me/analytics/customers
GET    /restaurants/me/analytics/loyalty
GET    /restaurants/me/analytics/offers
GET    /restaurants/me/analytics/feedback
```

All analytics endpoints accept `?from=date&to=date` query params.

---

### 6.10 Loyalty Configuration

```
GET    /restaurants/me/loyalty/config
PUT    /restaurants/me/loyalty/config
GET    /restaurants/me/loyalty/rewards
POST   /restaurants/me/loyalty/rewards
PATCH  /restaurants/me/loyalty/rewards/:rewardId
DELETE /restaurants/me/loyalty/rewards/:rewardId
GET    /restaurants/me/loyalty/accounts
GET    /restaurants/me/loyalty/accounts/:customerId
GET    /restaurants/me/loyalty/accounts/:customerId/transactions
POST   /restaurants/me/loyalty/accounts/:customerId/adjust  (admin adjustment)
```

---

### 6.11 Offers and Coupons

```
GET    /restaurants/me/offers
POST   /restaurants/me/offers
GET    /restaurants/me/offers/:offerId
PATCH  /restaurants/me/offers/:offerId
DELETE /restaurants/me/offers/:offerId
PATCH  /restaurants/me/offers/:offerId/toggle

GET    /restaurants/me/offers/:offerId/coupons
POST   /restaurants/me/offers/:offerId/coupons
DELETE /restaurants/me/offers/:offerId/coupons/:couponId
```

---

### 6.12 Upsell Rules

```
GET    /restaurants/me/upsell-rules
POST   /restaurants/me/upsell-rules
GET    /restaurants/me/upsell-rules/:ruleId
PATCH  /restaurants/me/upsell-rules/:ruleId
DELETE /restaurants/me/upsell-rules/:ruleId
```

---

### 6.13 Feedback (Restaurant View)

```
GET    /restaurants/me/feedback
GET    /restaurants/me/feedback/summary
GET    /restaurants/me/feedback/:feedbackId
```

---

### 6.14 Subscriptions

```
GET    /subscriptions/current
GET    /subscriptions/plans
GET    /subscriptions/invoices
```

---

### 6.15 File Uploads

```
POST   /uploads/presign      → Returns presigned R2/S3 URL for direct upload
```

**POST /uploads/presign**
```json
Request:
{
  "context": "menu_item" | "restaurant_logo" | "restaurant_banner",
  "filename": "burger.jpg",
  "contentType": "image/jpeg",
  "fileSize": 512000
}
Response:
{
  "uploadUrl": "https://r2.cloudflare.com/...",  (presigned, valid 5min)
  "fileUrl": "https://cdn.dinely.com/menu/..."   (final CDN URL to store in DB)
}
```

---

### 6.16 Public Endpoints (No Authentication)

Built: `GET /public/qr/:token` and `GET /public/qr/:token/menu`. The other routes in this section are planned.

**QR Validation**
```
GET    /public/qr/:token
```
Returns the restaurant and table to display. Internal IDs are not returned.

**Public Menu**
```
GET    /public/qr/:token/menu
```
Returns the restaurant's categories and dishes. The token decides the restaurant, so no restaurant ID is accepted (see MULTI-TENANCY.md §3.2). `dietaryType` is `null` when the restaurant has not stated it.

Errors for both:
- 404 `QR_INVALID` — token not found
- 410 `QR_REVOKED` — token revoked
- 404 `TABLE_INACTIVE` — table deactivated
- 503 `RESTAURANT_INACTIVE` — restaurant not active

**Table QR management (signed in)**

| Route | Who |
|---|---|
| `GET /restaurants/me/tables` | owner, staff |
| `GET /restaurants/me/tables/:tableId/qr` | owner, staff |
| `GET /restaurants/me/tables/:tableId/qr-download?format=png\|svg` | owner, staff |
| `POST /restaurants/me/tables/:tableId/regenerate-qr` | owner |
| `POST /restaurants/me/tables/:tableId/revoke-qr` | owner |

Regenerating or revoking stops the printed QR from working.

**Validate Cart (pre-order check)**
```
POST   /public/restaurants/:restaurantId/cart/validate
```
Request: Same structure as CreateOrderDto minus idempotency_key.
Response: Validated totals, any unavailable items, applied discounts.
This endpoint allows the customer app to show accurate server-calculated totals before final submission.

**Evaluate Upsell**
```
POST   /public/restaurants/:restaurantId/upsell/evaluate
```
Request: `{ "items": [...cartItems], "cartTotal": number }`
Response: Array of UpsellRecommendation

**Place Order**
```
POST   /public/restaurants/:restaurantId/orders
```
See section 6.17.

**Order Status (polling)**
```
GET    /public/orders/:orderId/status
```
Response:
```json
{
  "orderId": "uuid",
  "orderNumber": "ORD-20260826-0042",
  "status": "PREPARING",
  "table": "Table 5",
  "estimatedReadyMinutes": 15
}
```

**Submit Feedback**
```
POST   /public/orders/:orderId/feedback
```
Request: `{ "rating": 4, "comment": "Great food!" }`
Idempotent — one feedback per order.

---

### 6.17 Place Order (Detail)

```
POST /public/restaurants/:restaurantId/orders
```

**Request:**
```json
{
  "table_id": "uuid",
  "qr_token": "abc123token",
  "items": [
    {
      "menu_item_id": "uuid",
      "quantity": 2,
      "variant_id": "uuid",
      "addon_ids": ["uuid1", "uuid2"],
      "special_instructions": "No onions"
    }
  ],
  "special_instructions": "Birthday table — please add candle",
  "coupon_code": "HAPPYHOUR10",
  "loyalty_points_to_redeem": 500,
  "customer_phone": "+919876543210",
  "payment_method": "razorpay",
  "idempotency_key": "client-uuid-v4"
}
```

**Server actions (in order):**
1. Validate QR token → extract restaurant_id + table_id (ignore client-supplied restaurant_id)
2. Validate restaurant is active
3. Validate table belongs to restaurant and is active
4. Check idempotency key — if exists, return existing order
5. For each item:
   a. Fetch from DB with restaurant scoping
   b. Verify `is_available = true`
   c. Verify variant belongs to item and restaurant
   d. Verify each addon belongs to item and restaurant
6. Calculate price server-side (base + variant_delta + addons) × qty
7. Validate coupon if provided
8. Calculate loyalty redemption if requested
9. Calculate tax if gst_enabled
10. Compute final total
11. BEGIN TRANSACTION:
    - INSERT order
    - INSERT order_items + order_item_variants + order_item_addons (with snapshots)
    - INSERT payment record (status=PENDING or PAY_AT_RESTAURANT)
    - If coupon used: INSERT offer_usages, UPDATE offers.usage_count
    - COMMIT
12. Publish SSE event to restaurant channel
13. Enqueue loyalty points award job (post-order, async)
14. Return order details

**Response (201 Created):**
```json
{
  "orderId": "uuid",
  "orderNumber": "ORD-20260826-0042",
  "subtotal": 360,
  "discount": 0,
  "couponDiscount": 30,
  "loyaltyRedemption": 0,
  "tax": 0,
  "total": 330,
  "payment": {
    "method": "razorpay",
    "status": "PENDING",
    "razorpayOrderId": "order_xyz"  // If online payment selected
  }
}
```

**Error responses:**
- 409 `ORDER_DUPLICATE` — idempotency key already used
- 422 `ITEM_UNAVAILABLE` — one or more items no longer available
- 422 `COUPON_INVALID` — coupon validation failed
- 422 `INSUFFICIENT_LOYALTY_POINTS` — not enough points to redeem
- 404 `QR_INVALID` — QR token expired or invalid

---

### 6.18 Payments

```
POST   /payments/create-order        → Create Razorpay order
POST   /payments/verify              → Verify payment after checkout
POST   /payments/webhook/razorpay    → Razorpay webhook (no auth, signature-verified)
```

**POST /payments/create-order**
```json
Request:  { "orderId": "uuid" }
Response: {
  "razorpayOrderId": "order_xyz",
  "amount": 33000,         // In paise
  "currency": "INR",
  "keyId": "rzp_live_...",
  "orderId": "uuid"
}
```

**POST /payments/verify**
```json
Request:
{
  "orderId": "uuid",
  "razorpayPaymentId": "pay_xyz",
  "razorpayOrderId": "order_xyz",
  "razorpaySignature": "abc123hash"
}
Response: { "success": true, "orderId": "uuid" }
```

---

### 6.19 Admin Endpoints (SUPER_ADMIN only)

```
GET    /admin/restaurants
POST   /admin/restaurants
GET    /admin/restaurants/:restaurantId
PATCH  /admin/restaurants/:restaurantId
DELETE /admin/restaurants/:restaurantId

GET    /admin/restaurants/:restaurantId/subscription
PATCH  /admin/restaurants/:restaurantId/subscription

POST   /admin/restaurants/:restaurantId/access-keys
GET    /admin/restaurants/:restaurantId/access-keys

GET    /admin/plans
POST   /admin/plans
PATCH  /admin/plans/:planId
DELETE /admin/plans/:planId

GET    /admin/analytics/platform
GET    /admin/analytics/mrr
GET    /admin/analytics/restaurants

GET    /admin/audit-logs
GET    /admin/audit-logs/:restaurantId
```

---

## 7. Rate Limiting

| Endpoint group | Limit |
|---|---|
| POST /auth/login | 5 requests / 15 min / IP |
| POST /auth/forgot-password | 3 requests / 1 hour / IP |
| POST /public/orders | 10 requests / 1 min / IP |
| GET /public/qr/:token | 60 requests / 1 min / IP |
| GET /public/qr/:token/menu | 120 requests / 1 min / IP |
| Authenticated restaurant routes | 300 requests / 1 min / user |
| Admin routes | 60 requests / 1 min / user |

The public QR limits use Redis, falling back to per-process memory when Redis is unavailable (`src/common/rate-limit`).

---

## 8. Idempotency

The following endpoints require or support idempotency keys:

| Endpoint | Key location | Behaviour on duplicate |
|---|---|---|
| POST /public/orders | `body.idempotency_key` (required, UUID) | Returns existing order without re-processing |
| POST /payments/verify | Implicit (one verification per order) | Returns existing payment status |

---

## 9. API Versioning Strategy

- Current version: v1 (`/api/v1/`)
- When breaking changes are needed, v2 is introduced alongside v1
- v1 is maintained for at least 6 months after v2 release
- Deprecation communicated via `Deprecation` and `Sunset` HTTP headers

---

## 10. CORS Policy

```typescript
// Allowed origins per environment
const allowedOrigins = {
  production: [
    'https://app.dinely.com',       // Customer app
    'https://dashboard.dinely.com', // Restaurant dashboard
    'https://admin.dinely.com',     // DineLy admin
  ],
  staging: ['https://*.dinely-staging.com'],
  development: ['http://localhost:3000', 'http://localhost:3002', 'http://localhost:3003'],
};
```

Public endpoints (QR validation, menu, order creation) use relaxed CORS as customers scan QR codes on any device. Authenticated endpoints restrict to known origins.
