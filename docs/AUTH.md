# DineLy — Authentication and Authorization

> **Document type:** Auth design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Definitions

| Term | Meaning |
|---|---|
| **Authentication** | Proving identity: "Who are you?" |
| **Authorization** | Proving permission: "What are you allowed to do?" |
| **Tenant authorization** | "Which restaurant's data are you allowed to access?" |

These are three separate concerns enforced at three different layers.

---

## 2. User Roles

### 2.1 Role Hierarchy

```
SUPER_ADMIN              (DineLy internal — platform-wide access)
    │
    ├── RESTAURANT_OWNER   (Full access to one restaurant)
    │
    └── RESTAURANT_STAFF   (Scoped operational access to one restaurant)
```

**Future roles (not MVP):** KITCHEN, WAITER, MANAGER, BRANCH_MANAGER

### 2.2 Role Descriptions

| Role | Description | Scope |
|---|---|---|
| `SUPER_ADMIN` | DineLy internal admin. Full platform access. Cannot be created via API (seeded only or created by existing SUPER_ADMIN). | Platform-wide |
| `RESTAURANT_OWNER` | Created when a restaurant is onboarded. Full access to their restaurant. Cannot access other restaurants. | One restaurant |
| `RESTAURANT_STAFF` | Created by RESTAURANT_OWNER. Limited operational access (orders, availability). | One restaurant |

### 2.3 Permission Matrix

| Resource | SUPER_ADMIN | RESTAURANT_OWNER | RESTAURANT_STAFF |
|---|---|---|---|
| Create restaurant | ✅ | ❌ | ❌ |
| View all restaurants | ✅ | ❌ | ❌ |
| Manage subscription plans | ✅ | ❌ | ❌ |
| Manage own restaurant settings | ✅ | ✅ | ❌ |
| Manage menu | ✅ | ✅ | ❌ |
| Toggle item availability | ✅ | ✅ | ✅ |
| View orders (own restaurant) | ✅ | ✅ | ✅ |
| Update order status | ✅ | ✅ | ✅ |
| View analytics | ✅ (all) | ✅ (own) | ❌ |
| Manage staff | ✅ | ✅ | ❌ |
| Manage tables/QR | ✅ | ✅ | ❌ |
| Manage offers/coupons | ✅ | ✅ | ❌ |
| Manage loyalty | ✅ | ✅ | ❌ |
| Manage upsell rules | ✅ | ✅ | ❌ |
| View platform audit logs | ✅ | ❌ | ❌ |
| View own restaurant audit logs | ✅ | ✅ | ❌ |

---

## 3. Authentication Strategy

### 3.1 Token Architecture

**Access Token:** Short-lived JWT (15 minutes)
- Signed with `RS256` (asymmetric) or `HS256` (symmetric) — HS256 with a strong secret is acceptable for MVP
- Sent in `Authorization: Bearer <token>` header
- Contains: `sub` (userId), `role`, `restaurantId` (null for SUPER_ADMIN), `email`
- Never stored server-side (stateless)

**Refresh Token:** Long-lived opaque token (7 days)
- Stored as httpOnly, Secure, SameSite=Strict cookie
- Stored server-side as a SHA-256 hash in `refresh_tokens` table
- Used only at `POST /api/v1/auth/refresh` to obtain a new access token
- Rotated on each use (old token revoked, new token issued)

```
┌─────────────┐                          ┌─────────────┐
│   Client    │                          │   Server    │
└──────┬──────┘                          └──────┬──────┘
       │  POST /auth/login                       │
       │  {email, password}                      │
       │─────────────────────────────────────►   │
       │                                         │  Validate credentials
       │                                         │  Generate access token (15m)
       │                                         │  Generate refresh token (7d)
       │                                         │  Store refresh token hash in DB
       │  {accessToken} + Set-Cookie: refresh=   │
       │◄─────────────────────────────────────   │
       │                                         │
       │  [15 min later — access token expires]  │
       │                                         │
       │  POST /auth/refresh (cookie auto-sent)  │
       │─────────────────────────────────────►   │
       │                                         │  Validate refresh token
       │                                         │  Revoke old refresh token
       │                                         │  Issue new access + refresh tokens
       │  {accessToken} + new refresh cookie     │
       │◄─────────────────────────────────────   │
```

### 3.2 Password Storage

- **Algorithm:** bcrypt with cost factor 12
- Never log, transmit, or store raw passwords
- Minimum password length: 8 characters
- No maximum length restriction (bcrypt truncates at 72 bytes — documented behaviour)

### 3.3 JWT Payload

```typescript
interface JwtPayload {
  sub: string;          // userId (UUID)
  email: string;
  role: UserRole;       // 'SUPER_ADMIN' | 'RESTAURANT_OWNER' | 'RESTAURANT_STAFF'
  restaurantId: string | null;  // null for SUPER_ADMIN
  iat: number;
  exp: number;
}
```

**Important:** `restaurantId` in the JWT is set at login time from the `restaurant_staff` table. A staff member can only be associated with one restaurant at MVP. This may change for multi-branch in the future.

---

## 4. Auth Endpoints

### POST /api/v1/auth/login

**Request:**
```json
{
  "email": "owner@restaurant.com",
  "password": "SecurePassword123"
}
```

**Response:**
```json
{
  "accessToken": "eyJ...",
  "user": {
    "id": "uuid",
    "email": "owner@restaurant.com",
    "role": "RESTAURANT_OWNER",
    "restaurantId": "uuid",
    "firstName": "Priya",
    "lastName": "Sharma"
  }
}
```
+ `Set-Cookie: refresh_token=<opaque>; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth/refresh; Max-Age=604800`

**Failures:**
- 401 if credentials invalid (generic message — do not distinguish between "user not found" and "wrong password" to prevent user enumeration)
- 403 if account is inactive
- 429 if brute-force threshold exceeded (5 failed attempts per 15 minutes per IP)

### POST /api/v1/auth/refresh

**Request:** No body required (refresh token sent via cookie automatically)

**Response:** `{ "accessToken": "eyJ..." }` + new refresh cookie

**Failures:**
- 401 if refresh token missing, invalid, or expired
- 401 if refresh token has been revoked

### POST /api/v1/auth/logout

**Request:** Authenticated. No body required.

**Action:** Revoke current refresh token from DB. Clear cookie.

### POST /api/v1/auth/forgot-password

**Request:**
```json
{ "email": "owner@restaurant.com" }
```

**Response:** Always 200 (do not confirm whether email exists — prevents enumeration).

**Action:** If user exists and is active, generate a secure random token, hash it, store in `password_reset_tokens` with 1-hour expiry, send email with reset link.

### POST /api/v1/auth/reset-password

**Request:**
```json
{
  "token": "raw-reset-token",
  "newPassword": "NewSecurePassword123"
}
```

**Action:** Validate token, hash new password, update user, mark token as used, revoke all existing refresh tokens for user.

### GET /api/v1/auth/me

**Response:** Current authenticated user profile + restaurant context.

---

## 5. Authorization Architecture

### 5.1 NestJS Guards

Three guard layers execute in order on every authenticated route:

```
Request → JwtAuthGuard → RolesGuard → TenantGuard → Handler
```

**JwtAuthGuard:**
- Validates JWT signature and expiry
- Extracts `JwtPayload` and attaches to `request.user`
- Returns 401 if token is invalid

**RolesGuard:**
- Checks `request.user.role` against the `@Roles(...)` decorator on the handler
- Returns 403 if role is insufficient
- SUPER_ADMIN bypasses all role checks (passes everything)

**TenantGuard:**
- For restaurant-scoped routes: verifies `request.user.restaurantId` matches the `restaurantId` in the route or body
- For `RESTAURANT_OWNER` and `RESTAURANT_STAFF`: enforces that the accessed resource belongs to their restaurant
- For `SUPER_ADMIN`: allows access to any restaurant's resources
- Returns 403 with "Tenant mismatch" if a restaurant user attempts to access another restaurant's data

### 5.2 Guard Usage Example

```typescript
@Controller('restaurants/me/menu')
@UseGuards(JwtAuthGuard, RolesGuard, TenantGuard)
@Roles(Role.RESTAURANT_OWNER, Role.RESTAURANT_STAFF)
export class MenuController {
  @Get('items')
  getItems(@CurrentUser() user: JwtPayload) {
    // user.restaurantId is guaranteed correct by TenantGuard
    return this.menuService.getItems(user.restaurantId);
  }
}
```

### 5.3 Tenant Context

The `@CurrentTenant()` decorator extracts `restaurantId` from the authenticated JWT payload. Every service method that queries tenant-owned data receives `restaurantId` as a parameter — never trusted from the request body for writes.

```typescript
// WRONG — never do this:
createOrder(body.restaurantId, body.items) // body.restaurantId is attacker-controlled

// CORRECT:
createOrder(user.restaurantId, body.items) // restaurantId from verified JWT
```

### 5.4 Resource-Level Authorization

Beyond role and tenant checks, some operations require resource-level authorization:

- A `RESTAURANT_STAFF` member can only update orders belonging to their restaurant
- A `RESTAURANT_OWNER` can only update menu items belonging to their restaurant
- A customer can only view their own order status

Resource ownership checks are performed in service layer or via Prisma query constraints (always include `restaurant_id` in WHERE clause).

---

## 6. Customer Authentication

Customers are not restaurant staff. They interact via the public API.

### 6.1 Guest Ordering

No authentication required. A guest session is identified by:
- The QR token in the URL (identifies restaurant + table context)
- A client-generated idempotency key (UUID) on order submission

Guest orders have `customer_id = null`.

### 6.2 Customer Accounts (Optional)

When a customer provides a phone number (required for loyalty), a `customer` record is created scoped to the restaurant.

Customer identity: `(restaurant_id, phone_number)` unique pair.

Customers do NOT have platform-wide accounts in the MVP. A customer's identity at Restaurant A is separate from their identity at Restaurant B. This is intentional for tenant isolation.

**Authentication for customers:** Phone OTP or magic link (post-MVP). For MVP, customer phone number is provided at order time, and a customer record is looked up or created. No password-based customer auth in MVP.

---

## 7. Session Security

| Control | Implementation |
|---|---|
| Token storage | Access token in memory (JS variable); refresh token in httpOnly cookie |
| CSRF protection | SameSite=Strict cookie; Origin header validation for state-changing requests |
| Token rotation | Refresh tokens rotated on every use |
| Token revocation | Refresh tokens stored hashed in DB; revoked on logout, password reset, or account deactivation |
| Brute-force protection | 5 failed logins per 15 min per IP triggers rate limit (429) |
| Account lockout | After 10 consecutive failures, account flagged; manual admin unlock required |
| Idle timeout | Access token expires in 15 min; user prompted to re-authenticate if refresh also expired |

---

## 8. Password Reset Flow

```
1. User submits email to POST /auth/forgot-password
2. Server finds user (silently ignores if not found)
3. Server generates 32-byte cryptographic random token
4. Server stores SHA-256 hash of token in password_reset_tokens (expires 1 hour)
5. Server sends email with link: https://app.dinely.com/reset-password?token=<raw>
6. User clicks link, submits new password to POST /auth/reset-password
7. Server hashes received token, queries DB (must be unhashed match + not expired + not used)
8. Server updates password hash, marks reset token as used
9. Server revokes all existing refresh tokens for user (force re-login everywhere)
10. Server returns success
```

**Security notes:**
- Reset tokens are single-use
- Reset tokens expire in 1 hour
- Only the hash is stored in DB (raw token is in the email link only)
- Old refresh tokens invalidated after password reset (prevents session hijacking after compromise)

---

## 9. Staff Account Management

### Creating a Staff Member

A `RESTAURANT_OWNER` creates staff via `POST /api/v1/restaurants/me/staff`.

The system:
1. Creates a `users` record with role `RESTAURANT_STAFF` and a temporary password
2. Creates a `restaurant_staff` record linking user to restaurant with assigned permissions
3. Sends an invite email with a password-reset link

### Deactivating a Staff Member

Setting `is_active = false` on the user prevents login immediately (JwtAuthGuard checks active status).

Existing refresh tokens are revoked.

### Staff Permissions (MVP)

MVP uses role-level permissions. Fine-grained per-staff permissions (e.g., can view analytics but not manage menu) are stored in `restaurant_staff.permissions` as a JSON array but are only enforced for the following MVP permissions:

- `VIEW_ORDERS` — view live order board
- `MANAGE_ORDER_STATUS` — accept/prepare/ready/serve orders
- `TOGGLE_AVAILABILITY` — mark items available/unavailable
- `VIEW_MENU` — read-only menu access

All other permissions default to `RESTAURANT_OWNER` only.

---

## 10. SUPER_ADMIN Access

SUPER_ADMIN users:
- Are seeded at platform setup (not self-registerable)
- Have `restaurantId = null` in their JWT
- TenantGuard bypasses tenant check for SUPER_ADMIN
- All SUPER_ADMIN actions on restaurant data are audit-logged
- SUPER_ADMIN cannot be created via the public API (protected seed endpoint or manual DB operation + restart)

---

## 11. Audit Logging of Auth Events

The following auth events are written to `audit_logs`:

| Event | Logged data |
|---|---|
| Successful login | userId, IP, userAgent, timestamp |
| Failed login | email, IP, userAgent, timestamp, reason |
| Logout | userId, IP, timestamp |
| Password reset requested | userId, IP, timestamp |
| Password reset completed | userId, IP, timestamp |
| Refresh token rotation | userId, IP, timestamp |
| Staff account created | actorId, restaurantId, newUserId |
| Staff account deactivated | actorId, restaurantId, targetUserId |
| SUPER_ADMIN access to restaurant | adminId, restaurantId, action, timestamp |

See [SECURITY.md](SECURITY.md) for complete audit logging strategy.
