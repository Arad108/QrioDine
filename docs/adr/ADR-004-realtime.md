# ADR-004 — Real-time Architecture: Server-Sent Events (SSE)

**Status:** Accepted
**Date:** 2026-08-26

---

## Context

The restaurant dashboard needs live order updates: when a customer places a new order, the restaurant should see it immediately without manual refresh. The chosen mechanism must:
- Push events from server to connected restaurant dashboards
- Be simple to implement and operate
- Handle reconnection gracefully
- Work within the existing NestJS HTTP server
- Enforce tenant isolation (Restaurant A cannot receive Restaurant B's orders)

---

## Options Considered

### Option A: Polling

Client sends `GET /orders?status=NEW` every N seconds.

**Pros:**
- Trivially simple
- No persistent connection management
- Works everywhere

**Cons:**
- Latency = polling interval (if polling every 5s, worst case 5s delay)
- Wasteful: most polls return no new data
- At 100 restaurants polling every 3s = 100 req/3s = 2,000 req/min just for polling

### Option B: WebSockets

Full-duplex bidirectional connection (ws:// or wss://).

**Pros:**
- True real-time
- Bidirectional (server and client can both push)
- Very low latency

**Cons:**
- Restaurant dashboard only needs server-to-client push — bidirectional is unnecessary
- NestJS WebSockets require a WebSocket gateway module with separate handling
- Stateful connection — horizontal scaling requires sticky sessions or Redis pub/sub for fanout
- More complex to implement, test, and debug
- Some proxy/corporate networks block WebSocket connections

### Option C: Server-Sent Events (SSE) (Chosen)

Server keeps an HTTP connection open and streams text/event-stream data to the client.

**Pros:**
- One-directional push — exactly what is needed (server pushes orders to restaurant)
- Works over standard HTTP/1.1 (no protocol upgrade issues)
- Built-in browser reconnection (EventSource API handles reconnects automatically)
- NestJS has built-in SSE support via `@Sse()` decorator + `Observable<MessageEvent>`
- Simpler than WebSockets for this use case
- Works through most proxies and CDNs (HTTP, not a custom protocol)

**Cons:**
- One-directional only (client cannot push via SSE channel — but restaurant uses REST for all writes)
- Stateful connection — horizontal scaling still requires Redis pub/sub for fanout to multiple API instances
- Maximum 6 connections per origin in HTTP/1.1 (not an issue: one SSE connection per restaurant dashboard tab)
- HTTP/2 removes the 6-connection limit

---

## Decision

**Server-Sent Events (SSE)** for restaurant dashboard order stream.

---

## Implementation

**Restaurant dashboard connects:**
```
GET /api/v1/restaurants/me/orders/stream
Authorization: Bearer <token>
Accept: text/event-stream
```

**Events pushed:**
- `order.created` — new order placed by customer
- `order.status_changed` — status updated (e.g., ACCEPTED → PREPARING)
- `item.availability_changed` — availability toggle propagated
- `ping` — keepalive every 30 seconds

**Fanout with multiple API instances:**
When a new order is created on Instance A but a restaurant dashboard is connected to Instance B, Instance A publishes to a Redis pub/sub channel `orders:{restaurantId}`. Instance B is subscribed and pushes the SSE event to the connected client.

**Tenant isolation:**
- Each SSE connection is authenticated via JWT
- Server only publishes events for `user.restaurantId` (from JWT)
- Redis pub/sub channel is keyed by `restaurant_id` — no cross-tenant event leakage

**Reconnection:**
- Browser `EventSource` auto-reconnects on disconnect with exponential backoff
- Server sends `id:` field with event ID; `Last-Event-ID` header on reconnect allows replaying missed events (optional optimisation for Phase 8+)

---

## Consequences

- Customer order tracking: polling (GET /orders/:id/status every 10 seconds) — acceptable for MVP as customers don't have a persistent dashboard
- If real-time order tracking for customers is needed, add SSE endpoint for customer order status in a later phase
- SSE connections are long-lived HTTP responses — ensure server timeouts are not configured shorter than desired keepalive interval
- Load balancer must support long-lived HTTP connections (disable aggressive request timeouts)
