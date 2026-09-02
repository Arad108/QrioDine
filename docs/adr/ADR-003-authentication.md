# ADR-003 — Authentication: JWT with Refresh Tokens

**Status:** Accepted
**Date:** 2026-08-26

---

## Context

DineLy needs an authentication strategy for restaurant staff and admins. The strategy must:
- Work across multiple frontend apps (customer, restaurant dashboard, admin)
- Support stateless horizontal scaling of the API
- Allow token revocation (logout, password reset, account deactivation)
- Be secure against common token theft patterns
- Not require external session storage for every request validation

---

## Options Considered

### Option A: Server-Side Sessions (cookies + session store)

**Pros:**
- Simple to revoke (delete session from store)
- No token expiry complexity on the client

**Cons:**
- Requires Redis session store lookups on every authenticated request (additional latency)
- Session store becomes a single point of failure
- Harder to scale horizontally without sticky sessions or a distributed session store

### Option B: Long-lived JWT (no refresh)

**Pros:**
- Stateless — no server-side state per request
- Simple to implement

**Cons:**
- If a token is stolen, it cannot be revoked until it expires
- Long expiry (e.g., 7 days) = long window for attackers
- Short expiry (e.g., 15 min) = user must log in every 15 minutes

### Option C: Short-lived JWT + Refresh Token (Chosen)

**Pros:**
- Access token is stateless (no DB lookup on every request)
- Short expiry (15 min) limits stolen token window
- Refresh token can be revoked (stored hashed in DB)
- Refresh token rotation prevents replay attacks
- Refresh token in httpOnly cookie prevents XSS theft

**Cons:**
- More complex to implement than Option A or B
- Refresh token DB check adds latency only at refresh time (not every request)

---

## Decision

**Short-lived JWT (15 min) + Long-lived refresh token (7 days) stored in httpOnly cookie.**

---

## Implementation Details

**Access Token:**
- Format: JWT signed with HS256 (HMAC-SHA256) using a strong secret from environment variables
- Payload: `{ sub, email, role, restaurantId, iat, exp }`
- Sent in `Authorization: Bearer <token>` header
- No server-side storage (validated by signature only)
- Expiry: 15 minutes

**Refresh Token:**
- Format: 32-byte cryptographically random hex string (opaque)
- Storage: SHA-256 hash stored in `refresh_tokens` table
- Transport: httpOnly, Secure, SameSite=Strict cookie on `/api/v1/auth/refresh` path only
- Expiry: 7 days
- Rotation: Every use issues a new refresh token and revokes the old one
- Revocation: Set `revoked_at` on the token record

**Why httpOnly cookie for refresh token:**
- XSS attacks cannot access httpOnly cookies
- SameSite=Strict prevents CSRF on the refresh endpoint
- Path restriction means the cookie is only sent to the refresh endpoint, not every API call

---

## Consequences

- Every API route validates the JWT (signature + expiry) — no DB lookup
- Refresh endpoint validates the hashed refresh token against DB — one DB lookup per 15 minutes
- Logout revokes the refresh token in DB — immediate effect
- Password reset revokes ALL refresh tokens for the user — forces re-login everywhere
- Account deactivation (`is_active = false`) is checked at JWT validation time — deactivated users are rejected even with valid tokens
- Token rotation detects refresh token replay: if a rotated (revoked) token is presented, all tokens for that user are revoked (breach detection)
