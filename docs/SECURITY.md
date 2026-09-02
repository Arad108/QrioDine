# DineLy — Security Architecture

> **Document type:** Security design and threat model
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Never-Trust-Client List

The following values **must never be trusted from the client**:

| Value | Why | Source of truth |
|---|---|---|
| `restaurant_id` | Attacker can supply any restaurant ID | JWT payload |
| `table_id` | Must be validated against the QR token and restaurant | QR token validation |
| Price of any item | Attacker can set ₹0 for everything | DB (server recalculates) |
| Discount amount | Can be inflated | Server-side offer engine |
| Tax amount | Can be zeroed | Server-side tax calculation |
| Order total | Always derived server-side | Calculated from above |
| Coupon discount amount | Client might inflate | Server validates coupon + calculates |
| Loyalty balance | Can be fabricated | DB (`loyalty_accounts.points_balance`) |
| Loyalty redemption value | Can be inflated | Server calculates from rewards config |
| User role | Can be escalated | JWT signed by server |
| Subscription status | Can be forged | DB subscription record |
| `is_available` of any item | Can be forced true | DB check at order time |
| Payment success status | Frontend Razorpay callback | Server-side signature verification |
| `idempotency_key` collision | Can replay | Handled by DB UNIQUE constraint |
| QR ownership | Token in URL might be guessed | Server validates token exists + is_active + restaurant matches |

---

## 2. Authentication Security

| Control | Implementation |
|---|---|
| Password hashing | bcrypt cost 12 — never plaintext, never MD5/SHA |
| Token signing | JWT HS256 with 256-bit secret from environment variable |
| Token expiry | Access token: 15 minutes |
| Refresh token storage | httpOnly, Secure, SameSite=Strict cookie |
| Refresh token in DB | SHA-256 hash stored — raw token only in cookie |
| Token rotation | Each refresh call rotates the token |
| Breach detection | If a revoked refresh token is presented, all user tokens revoked |
| Account lockout | After 10 failed logins, account flagged — admin unlock required |
| Brute force | 5 failed logins per 15 min per IP → rate limited |
| Password reset | Token: 32-byte cryptographic random, SHA-256 hash stored, 1-hour expiry, single-use |
| Logout | Revokes refresh token in DB; clears cookie |
| Password reset logs out all sessions | Revokes all refresh tokens for user |

---

## 3. Authorization Security

| Control | Implementation |
|---|---|
| Role enforcement | `RolesGuard` on every protected route |
| Tenant isolation | `TenantGuard` — no cross-tenant access for restaurant users |
| Resource ownership | Scoped queries — attacker knowing a UUID gets 404, not the record |
| SUPER_ADMIN audit | Every admin action on restaurant data is audit-logged |
| Feature gating | `SubscriptionEnforcementService` — feature check before every privileged operation |
| Staff permissions | `RESTAURANT_STAFF` permissions checked before order management operations |

---

## 4. Input Validation

All input validated with NestJS `ValidationPipe` using `class-validator`:

```typescript
// Global pipe configuration
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,           // Strip undeclared properties
  forbidNonWhitelisted: true, // Reject requests with extra properties
  transform: true,           // Transform to DTO types
  transformOptions: { enableImplicitConversion: true },
}));
```

Additional validations:
- String length limits on all text fields
- Numeric range checks (price >= 0, quantity 1–20, rating 1–5)
- UUID validation on all ID parameters
- ISO date validation on date fields
- File type + size validation on uploads (before presigning)
- SQL injection: prevented by Prisma's parameterised queries (no raw string interpolation in queries)

---

## 5. SQL Injection Prevention

Prisma uses parameterised queries for all database operations. Direct SQL interpolation is never used:

```typescript
// WRONG — never do this:
prisma.$queryRawUnsafe(`SELECT * FROM menu_items WHERE name = '${userInput}'`);

// CORRECT:
prisma.menuItem.findMany({
  where: { name: { contains: userInput } }
});
// Or with raw but parameterised:
prisma.$queryRaw`SELECT * FROM menu_items WHERE name = ${userInput}`;
```

Code reviews must reject any `$queryRawUnsafe` usage.

---

## 6. XSS Prevention

- All user-provided strings are stored as raw text in PostgreSQL
- Frontend frameworks (Next.js) auto-escape content when rendering HTML
- No `dangerouslySetInnerHTML` usage in frontend code unless explicitly reviewed
- Content-Security-Policy headers configured (see §11)
- Images loaded from CDN — no user-uploaded SVG execution

---

## 7. CSRF Protection

- Refresh token cookie: `SameSite=Strict` — prevents cross-site requests from sending the cookie
- State-changing API requests: Authenticated via `Authorization: Bearer` header (not cookies)
- Bearer token in header: Cannot be sent by cross-origin forms
- Refresh endpoint: Only accepts cookie (no body) — CSRF-safe by SameSite

---

## 8. File Upload Security

| Control | Implementation |
|---|---|
| File type | Only JPEG, PNG, WebP accepted (validated by MIME type, not extension) |
| File size | Maximum 5 MB enforced at presign request |
| Scan for malware | Not in MVP (post-MVP: virus scan before serving) |
| Storage path | Tenant-scoped: `menu/{restaurantId}/...` — no path traversal possible |
| Public access | Images publicly readable; no sensitive data stored in R2/S3 |
| URL signing | Upload uses presigned URL (expires in 5 min); download is public CDN URL |
| No executable uploads | SVG, HTML, JS files rejected |

---

## 9. Payment Security

| Control | Implementation |
|---|---|
| Amount validation | Server recalculates total; Razorpay captured amount verified to match |
| Signature verification | HMAC-SHA256 with timing-safe comparison |
| Credential encryption | Razorpay key_secret encrypted at rest (AES-256-GCM) |
| Webhook verification | X-Razorpay-Signature verified before processing |
| No frontend trust | Frontend payment success is not trusted — server verifies independently |
| Idempotency | Webhooks check for prior processing before updating state |

---

## 10. Rate Limiting

Implemented with `nestjs-throttler` backed by Redis:

| Endpoint | Limit | Action on breach |
|---|---|---|
| POST /auth/login | 5 per 15 min per IP | 429 Too Many Requests |
| POST /auth/forgot-password | 3 per 1 hour per IP | 429 |
| POST /public/orders | 10 per 1 min per IP | 429 |
| GET /public/qr/:token | 60 per 1 min per IP | 429 |
| GET /public/menu | 120 per 1 min per IP | 429 |
| Authenticated restaurant routes | 300 per 1 min per user | 429 |
| POST /payments/webhook | 1000 per 1 min (Razorpay IPs only) | 429 |

---

## 11. HTTP Security Headers

Applied via `helmet` middleware:

```typescript
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "https://cdn.dinely.com", "data:"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", "https://api.dinely.com"],
    },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true },
  frameguard: { action: 'deny' },
  noSniff: true,
  xssFilter: true,
}));
```

---

## 12. Secrets Management

| Secret | Storage | Access |
|---|---|---|
| Database URL | Environment variable | API server only |
| JWT secret | Environment variable | API server only |
| Redis URL + password | Environment variable | API server only |
| Razorpay platform key | Environment variable (if using one account) or encrypted DB | API server only |
| Per-restaurant Razorpay secrets | AES-256-GCM encrypted in DB | API server (decrypts at runtime) |
| Razorpay webhook secret | Environment variable | API server only |
| R2/S3 credentials | Environment variable | API server only |
| Resend API key | Environment variable | API server only |
| Encryption key (for DB secrets) | Environment variable | API server only |

**Rules:**
- No secrets in source code
- No secrets in frontend code (Next.js)
- No secrets in Docker images
- Environment variables loaded from `.env` files (never committed) or secret management service (Doppler, AWS Secrets Manager)
- Production secrets rotated quarterly

---

## 13. Audit Logging

The following events must be logged to `audit_logs`:

**Auth events:** login success/failure, logout, password reset, token rotation
**Menu events:** item created, item updated (price changes especially), item deleted, availability changed
**Order events:** order created, status changed, order cancelled/rejected
**Payment events:** payment created, payment succeeded, payment failed, refund initiated
**Loyalty events:** points awarded, points redeemed, manual adjustment
**Offer events:** offer created, offer activated/deactivated, coupon created
**Admin events:** restaurant created, subscription changed, plan modified
**Staff events:** staff created, deactivated, permissions changed
**SUPER_ADMIN access events:** every admin action on restaurant data

Audit logs:
- Are immutable (no UPDATE or DELETE on `audit_logs`)
- Include `old_value` and `new_value` JSONB for all mutations
- Include `ip_address` and `user_agent` for all user-initiated events
- Are retained for minimum 2 years

---

## 14. CORS Policy

```
Production restaurant dashboard: https://dashboard.dinely.com
Production customer app: https://app.dinely.com
Production admin: https://admin.dinely.com
```

Public endpoints (QR validation, menu, order placement) allow broader CORS since customers scan QR codes from any device. However, credentials-containing requests (with cookies) are restricted to known origins.

---

## 15. Data Protection

| Data | Protection |
|---|---|
| Passwords | bcrypt hash — never stored or logged as plaintext |
| Payment credentials | AES-256 encrypted at rest |
| Customer phone numbers | Stored as-is; treated as PII |
| API request bodies | Not logged (to prevent accidental credential logging) |
| Database backups | Encrypted at rest (PostgreSQL managed hosting) |
| Redis data | Password-protected; eviction policy `allkeys-lru` |

---

## 16. Security Anti-Patterns (Explicitly Forbidden)

```typescript
// FORBIDDEN: Trust client restaurant_id
const order = await createOrder(body.restaurantId, body.items);

// FORBIDDEN: Expose Razorpay key_secret to frontend
return { key_secret: restaurant.settings.razorpay_key_secret };

// FORBIDDEN: Use MD5 for passwords
const hash = md5(password);

// FORBIDDEN: Log request body containing credentials
logger.info('Login attempt:', request.body); // body may contain password

// FORBIDDEN: QueryRawUnsafe with user input
prisma.$queryRawUnsafe(`WHERE name = '${req.query.name}'`);

// FORBIDDEN: Trust payment success from frontend
if (body.paymentSuccess === true) { markAsPaid(); }

// FORBIDDEN: Cache without tenant key
redis.set('menu', JSON.stringify(menu)); // Leaks across tenants

// FORBIDDEN: Hard-code prices
const BURGER_PRICE = 180; // Bypasses restaurant configuration
```
