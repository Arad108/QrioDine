# ADR-005 — Payment Gateway: Razorpay with Modular Adapter

**Status:** Accepted
**Date:** 2026-08-26

---

## Context

DineLy needs to support online payments. The system must:
- Work in India (UPI, cards, net banking, wallets)
- Allow server-side payment verification (never trust frontend payment success)
- Support webhooks for asynchronous payment events
- Be modular enough to add a second gateway in future without rewriting business logic
- Support per-restaurant payment credentials

---

## Decision

**Razorpay as the primary gateway, wrapped in a modular payment adapter interface.**

---

## Rationale

1. **Razorpay is India's leading payment gateway.** Supports UPI, IMPS, NEFT, credit/debit cards, net banking, wallets — all the payment methods Indian restaurant customers use.
2. **Well-documented Node.js SDK.** Official `razorpay` npm package with TypeScript definitions.
3. **Webhook support.** Razorpay sends signed webhooks for payment events, enabling reliable asynchronous verification.
4. **Competitive pricing.** ~2% per transaction, no monthly fee for standard accounts.
5. **Payment Link and QR payment support.** Future features (table-QR-as-payment-link) are possible.

---

## Payment Adapter Interface

```typescript
interface IPaymentAdapter {
  createPaymentOrder(params: CreateOrderParams): Promise<PaymentOrderResult>;
  verifyPayment(params: VerifyParams): Promise<VerificationResult>;
  handleWebhook(payload: Buffer, signature: string): Promise<WebhookEvent>;
  initiateRefund(params: RefundParams): Promise<RefundResult>;
}
```

The `RazorpayAdapter` implements this interface. Future gateways (Stripe, PayU, Cashfree) implement the same interface.

---

## Per-Restaurant Credentials

Each restaurant manages its own Razorpay account credentials:
- `razorpay_key_id`: stored in `restaurant_settings`
- `razorpay_key_secret`: stored encrypted (AES-256-GCM) in `restaurant_settings`
- Encryption key from environment variable (never in DB)

Alternatively, DineLy can act as a payment aggregator (single Razorpay account) with split settlements — this is a future model. MVP: per-restaurant credentials.

---

## Payment Verification Flow

```
1. Customer initiates payment
2. Backend creates Razorpay order (server-side) → returns razorpay_order_id
3. Customer completes payment on Razorpay checkout
4. Razorpay returns payment_id + signature to frontend
5. Frontend sends payment_id + signature to DineLy backend (NEVER trusts frontend payment_id alone)
6. Backend verifies: HMAC-SHA256(razorpay_order_id|razorpay_payment_id) using key_secret
7. If verified: mark payment SUCCESS, update order
8. If not verified: mark payment FAILED, do not fulfil order
9. Razorpay webhook (backup): confirms payment status independently
```

**Frontend payment success is never trusted.** Step 6 (server-side signature verification) is the authoritative check.

---

## Webhook Handling

- Webhook endpoint: `POST /api/v1/payments/webhook/razorpay`
- Verify `X-Razorpay-Signature` header before processing
- Idempotency: check if `gateway_payment_id` already processed before updating state
- Respond with 200 quickly; process in background worker if needed

---

## Consequences

- Restaurants must create their own Razorpay account (or DineLy can operate one account for all — post-MVP decision)
- Payment secrets stored encrypted in DB — encryption key must be in environment variables, never in code
- All payment amounts compared server-side: `payment.amount` from gateway must equal `order.total_amount`
- Refunds handled via Razorpay refund API — stored in `payments` table with `refund_id`
