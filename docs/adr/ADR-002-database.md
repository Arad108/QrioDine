# ADR-002 — Database: PostgreSQL with Shared Schema Multi-Tenancy

**Status:** Accepted
**Date:** 2026-08-26

---

## Context

DineLy needs a relational database that supports:
- ACID transactions for orders and payments
- Multi-tenant data isolation
- JSON/JSONB for semi-structured fields (gateway responses, dietary tags)
- Full-text search (menu items)
- Reliable hosted options
- Prisma ORM compatibility

Three multi-tenancy database strategies were evaluated.

---

## Options Considered

### Option A: Separate Database Per Tenant

Each restaurant gets its own PostgreSQL database.

**Pros:**
- Strongest isolation (a bug in one tenant's data cannot affect another)
- Simple per-tenant backup and restore
- Easy tenant deletion

**Cons:**
- 100 restaurants = 100 databases to manage, monitor, migrate
- Schema migrations must be applied to every database separately
- Connection pooling per database is expensive at scale
- Not practical for SaaS with dynamic tenant creation
- No cross-tenant analytics without complex federation

### Option B: Separate Schema Per Tenant

Each restaurant gets its own schema in a shared PostgreSQL instance.

**Pros:**
- Better isolation than shared schema
- Per-schema migrations possible

**Cons:**
- Still requires applying migrations to every schema
- Schema proliferation at 100+ tenants
- Cross-tenant queries require schema federation
- PostgreSQL has limits on efficient schema switching at high tenant counts

### Option C: Shared Database, Shared Schema (Chosen)

All tenants share tables. Every tenant-owned table has a `restaurant_id` column (NOT NULL FK) that scopes all queries.

**Pros:**
- Single schema → single migration
- Cross-tenant analytics trivial (SUPER_ADMIN queries)
- Efficient connection pooling (single pool for all tenants)
- Dynamic tenant creation = just insert a row in `restaurants`
- Simple to operate at any scale
- Well-understood pattern for SaaS

**Cons:**
- Application code must enforce tenant isolation (cannot rely on DB-level schema isolation alone)
- A bug bypassing `restaurant_id` filtering could leak cross-tenant data
- Noisy-neighbour risk (one restaurant's heavy queries affecting others)

---

## Decision

**PostgreSQL 16 with Shared Database, Shared Schema.**

---

## Rationale

1. **Shared schema is the industry-standard approach** for SaaS at this scale (Stripe, Shopify, and most SaaS platforms use this model).
2. **Application-layer enforcement** is sufficient when implemented with a `BaseRepository` pattern that auto-appends `restaurant_id` to every query — no query can execute without tenant scoping unless explicitly calling a SUPER_ADMIN bypass method.
3. **Migration simplicity.** One schema, one migration to apply. Adding a new restaurant is a single INSERT.
4. **PostgreSQL JSONB** handles semi-structured data (gateway responses, dietary tags, permission arrays) without requiring a separate document store.
5. **ACID transactions** are essential for order creation + payment + loyalty in a single atomic operation.

---

## Tenant Isolation Hardening

On top of application-level enforcement, PostgreSQL Row-Level Security (RLS) policies can be added as a defence-in-depth layer:

```sql
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON menu_items
  USING (restaurant_id = current_setting('app.restaurant_id')::uuid);
```

This is optional for MVP but recommended for critical tables (orders, payments) as an additional safeguard.

---

## Noisy Neighbour Mitigation

- Read replicas for analytics queries (Phase 8+)
- Statement-level timeouts (30 seconds) to prevent runaway queries
- PgBouncer connection pooling when connection count grows
- Separate connection pools for OLTP (orders/menu) and analytics paths

---

## Consequences

- All queries include `WHERE restaurant_id = :tenantId` enforced by `BaseRepository`
- `restaurant_id` column is NOT NULL on every tenant-owned table, enforced by DB constraint
- SUPER_ADMIN queries bypass tenant filter via explicit `findAllTenants()` methods
- A noisy-neighbour query can be identified by restaurant_id and throttled
- Cross-tenant analytics available to SUPER_ADMIN without complex joins
