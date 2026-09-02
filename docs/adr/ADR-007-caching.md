# ADR-007 — Caching Strategy: Redis with Tenant-Scoped Keys

**Status:** Accepted
**Date:** 2026-08-26

---

## Context

DineLy serves menus to customers scanning QR codes. The menu is the most frequently-read data and changes infrequently (restaurant updates items occasionally, not per-second). Database queries for full menu with categories, items, variants, and addons involve multiple JOINs and can be expensive under concurrent load.

Caching must:
- Reduce database load for frequently-read, rarely-changed data
- Never serve Restaurant A's cached data to Restaurant B (tenant isolation)
- Invalidate correctly when data changes
- Not cause stale pricing for order creation (price is always re-fetched at server-side order creation)

---

## Decision

**Redis 7.x with tenant-scoped cache keys.**

---

## What Gets Cached

| Data | Cache Key | TTL | Invalidated when |
|---|---|---|---|
| Full menu (categories + items + variants + addons) | `menu:{restaurantId}` | 5 minutes | Any menu item, category, variant, or addon changes |
| Restaurant configuration | `config:{restaurantId}` | 10 minutes | Restaurant settings updated |
| Active subscription/plan features | `plan:{restaurantId}` | 15 minutes | Subscription status changes |
| Restaurant public info (name, logo, branding) | `public:{restaurantId}` | 10 minutes | Restaurant profile updated |
| Upsell rules | `upsell:{restaurantId}` | 10 minutes | Any upsell rule changes |
| Active offers | `offers:{restaurantId}` | 5 minutes | Any offer changes |

---

## What Does NOT Get Cached

| Data | Reason |
|---|---|
| Orders | Always real-time; stale order state is unacceptable |
| Loyalty balances | Financial data; must be fresh on every redemption check |
| Coupon usage counts | Must be accurate to prevent abuse; checked in transaction |
| Prices at order time | Server always reads current price from DB at order creation |
| Authentication tokens | Refresh tokens stored in DB, not Redis, for reliable revocation |

**Critical:** Although menu is cached, the server ALWAYS reads prices from the database during order creation/validation — not from the cache. The menu cache is display-only.

---

## Invalidation Strategy

**Write-through invalidation:** When any mutation occurs (menu item updated, price changed, availability toggled), the corresponding cache key is deleted immediately. The next read re-populates the cache from the database.

```typescript
// Example: After updating a menu item
await this.menuItemRepository.update(id, data);
await this.cacheService.del(`menu:${restaurantId}`);
```

**No TTL-only strategy** for critical data: relying on TTL expiry alone would serve stale availability data for up to 5 minutes after an item is marked unavailable. Explicit invalidation on write is required.

---

## Tenant Isolation in Cache

All cache keys are prefixed with `restaurantId`. It is architecturally impossible for a query to receive a different restaurant's cached data because the key includes the restaurant ID.

**NEVER** use non-tenant-scoped keys for any restaurant-specific data.

---

## Redis as BullMQ Job Store

Redis also serves as the BullMQ backing store for background jobs. Jobs are stored in Redis queues, not in PostgreSQL. The same Redis instance handles both caching and job queues in MVP (separate instances at scale).

---

## Failure Behaviour

If Redis is unavailable:
- Cache miss → fall through to database query (cache is optional for reads)
- BullMQ jobs → queue unavailable → jobs fail (alert and retry on reconnect)
- Rate limiting counters → fall through to allow requests (availability over strict limiting during cache outage)

Redis is ephemeral — all authoritative data lives in PostgreSQL. A Redis flush clears caches and queued jobs but does not lose any persistent data.

---

## Consequences

- `CacheService` is a shared NestJS service injected into any module that needs caching
- Cache invalidation is the responsibility of the service layer, not the repository layer
- Redis connection string from environment variable only
- Redis AUTH password required in all environments
- Monitor Redis memory usage — eviction policy set to `allkeys-lru`
