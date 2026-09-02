# ADR-001 — Architecture Style: Modular Monolith

**Status:** Accepted
**Date:** 2026-08-26
**Deciders:** Principal Architect

---

## Context

DineLy is a multi-tenant SaaS platform for restaurants. At MVP, the system must support 1 to ~100 restaurants with a single team and minimal operational complexity. The architecture must be:

- Maintainable by a small team
- Simple to deploy and operate
- Capable of enforcing tenant isolation
- Able to handle multiple concurrent domains (menu, orders, payments, loyalty) with atomic transactions
- Extensible for future growth without rewriting

Three architecture styles were evaluated: Simple Monolith, Modular Monolith, and Microservices.

---

## Options Considered

### Option 1: Simple Monolith

**Description:** Single application with no internal module boundaries. All code in one project without enforced separation.

**Pros:**
- Fastest to start
- Simplest deployment

**Cons:**
- No domain boundaries → coupling accumulates rapidly
- No clear path to scale or extract services later
- Hard to reason about responsibility as codebase grows
- Testing becomes harder as everything is interconnected

### Option 2: Modular Monolith

**Description:** Single deployable unit with clearly defined internal domain modules. Modules communicate through explicit interfaces, not direct cross-module database access. Uses NestJS module system to enforce boundaries.

**Pros:**
- Single deployment unit — simple to operate
- In-process function calls (no distributed transaction complexity)
- NestJS module system naturally enforces boundaries
- Atomic transactions across domain boundaries (single DB connection)
- Clean path to extract modules to standalone services later
- Easy to debug, trace, and test

**Cons:**
- Modules share memory space — a crash in one affects all
- Horizontal scaling applies to the entire application (cannot scale only the orders module)

### Option 3: Microservices

**Description:** Separate deployable services per domain (auth-service, menu-service, order-service, payment-service, loyalty-service, etc.).

**Pros:**
- Independent scaling of hot modules
- Independent deployment
- Technology heterogeneity

**Cons:**
- Distributed transactions required for order creation + loyalty + payment (saga pattern or two-phase commit)
- Network latency between services for every inter-domain call
- Service discovery, inter-service auth, circuit breakers needed from day 1
- Significant operational overhead (separate pipelines, health checks, logging, tracing)
- Team size does not justify the coordination cost
- Order creation involves: validating menu, calculating price, applying coupon, creating order record, charging payment, awarding loyalty — all of which need to be atomic. Microservices makes this a distributed transaction problem.

---

## Decision

**Modular Monolith** using NestJS.

---

## Rationale

1. **Atomic transactions matter.** Order creation, payment recording, and loyalty awarding must be atomic. A modular monolith handles this naturally with a single PostgreSQL transaction. Microservices would require a saga pattern or two-phase commit, adding substantial complexity for no benefit at this scale.

2. **Team size.** A small engineering team cannot efficiently manage 8–10 microservices with separate deployment pipelines, service meshes, distributed tracing, and inter-service auth.

3. **NestJS modules are the right abstraction.** NestJS enforces domain boundaries through its module/DI system without requiring separate processes. A module cannot access another module's database without importing its repository — which is a code review-level boundary.

4. **Extraction is possible later.** If the orders module needs independent scaling, it can be extracted to a standalone service with an API interface replacement. The modular boundary already exists — it just runs in-process today.

5. **Operational simplicity.** A single container to deploy, monitor, and debug is appropriate for MVP.

---

## Trade-offs

| Trade-off | Mitigation |
|---|---|
| Full process restart on code deploy | Blue-green deployment; sub-second restart with NestJS |
| Shared memory — one bug can crash all | Proper error handling, NestJS exception filters, health checks, auto-restart |
| Cannot scale individual modules independently | Vertical scaling is sufficient at MVP scale; add read replicas for DB |
| Harder to enforce strict module isolation than separate services | NestJS module system + code review discipline; no direct cross-module DB access |

---

## Consequences

- Backend implemented as a single NestJS application with explicit domain modules
- Modules communicate through NestJS `@Injectable()` services, never directly querying each other's tables
- Shared database connection with Prisma; all tenant queries scoped by `restaurant_id`
- Single Docker container in production; can run multiple replicas behind a load balancer
- Future extraction of any module requires: creating a new standalone service, replacing in-process calls with HTTP/gRPC calls, handling distributed state where needed
