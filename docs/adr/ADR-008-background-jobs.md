# ADR-008 — Background Jobs: BullMQ on Redis

**Status:** Accepted
**Date:** 2026-08-26

---

## Context

Some DineLy operations should not block the HTTP request/response cycle:
- Sending email notifications (new order, trial expiry warning)
- Processing trial/subscription expiry checks (daily)
- QR image generation (can be async after table creation)
- Analytics aggregation (if needed at scale)
- Loyalty expiry processing

A background job system must:
- Be reliable (jobs must not be silently dropped)
- Support retries with backoff on failure
- Support scheduled/recurring jobs (cron)
- Be simple to operate
- Integrate well with NestJS and TypeScript

---

## Decision

**BullMQ 5.x backed by Redis.**

---

## Rationale

1. **BullMQ is the NestJS ecosystem standard** for job queues. `@nestjs/bull` / `@nestjs/bullmq` packages provide first-class integration.
2. **Reliable at-least-once delivery** with acknowledgement after successful processing.
3. **Configurable retry with exponential backoff** — failed jobs are retried with increasing delays.
4. **Cron-style recurring jobs** built in — no need for a separate cron service.
5. **Same Redis instance** as caching (MVP) — reduces infrastructure complexity.
6. **Job priority and delays** supported natively.

---

## Job Queues Defined

| Queue Name | Jobs | Trigger |
|---|---|---|
| `notifications` | `send-email`, `send-order-notification` | On order created, status changed |
| `subscriptions` | `check-trial-expiry`, `check-subscription-expiry`, `send-renewal-reminder` | Daily cron |
| `maintenance` | `purge-expired-tokens`, `purge-old-job-results`, `aggregate-daily-analytics` | Daily cron |
| `media` | `generate-qr-image`, `process-uploaded-image` | On table create/QR regeneration |

---

## Job Reliability

- Jobs are persisted in Redis until acknowledged by a worker
- Max retries: 3 (configurable per job type)
- Retry backoff: exponential (1s, 5s, 25s)
- Failed jobs moved to `failed` queue for inspection
- Dead-letter jobs alerted via Sentry

---

## Cron Schedule

```
check-trial-expiry        → Every day at 06:00 IST
check-subscription-expiry → Every day at 06:00 IST
send-renewal-reminder     → Every day at 09:00 IST (7 days before expiry)
purge-expired-tokens      → Every day at 02:00 IST
aggregate-daily-analytics → Every day at 00:30 IST
```

---

## Concurrency

- `notifications` queue: concurrency 5 (5 parallel email sends)
- `subscriptions` queue: concurrency 1 (sequential, idempotent)
- `maintenance` queue: concurrency 1

---

## Consequences

- Synchronous operations that must not fail silently (e.g., payment recording) are NOT moved to background queues
- Email sending failures are retried — idempotent email design required (use `idempotency_key` in email service)
- BullMQ dashboard (Bull Board) can be added for job monitoring in admin panel (post-MVP)
- In development: all queues run in-process with the NestJS application
- In production: workers can be extracted to a separate process if queue load grows
