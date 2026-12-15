# DineLy — Payments Architecture

> This is the original plan. What was built, and where it differs, is in [MANAGEMENT.md](MANAGEMENT.md).

> **Document type:** Payment system design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Payment Architecture Principles

1. **Order status and payment status are separate concepts.** An order can be NEW/ACCEPTED/PREPARING while its payment is PENDING.
2. **The frontend is never trusted for payment success.** Only server-side signature verification determines payment success.
3. **Payment amounts are always compared server-side.** The amount charged by Razorpay must equal the amount calculated by DineLy.
4. **Idempotency is enforced.** Webhooks and verification calls are idempotent.
5. **Payment methods are modular.** Adding a new gateway requires implementing `IPaymentAdapter`, not changing business logic.

---

## 2. Payment States

```
PENDING           → Payment initiated; awaiting completion
SUCCESS           → Payment verified and confirmed server-side
FAILED            → Payment failed or rejected by gateway
REFUNDED          → Payment was refunded (partially or fully)
NOT_REQUIRED      → No payment needed (e.g., loyalty fully covers order)
PAY_AT_RESTAURANT → Customer will pay offline (cash/counter)
```

### State Transitions

```
                    ┌──────────┐
  [order created] ─►│ PENDING  │
  (razorpay method) └────┬─────┘
                         │
              ┌──────────┼──────────┐
              │          │          │
              ▼          ▼          ▼
          SUCCESS      FAILED   (timeout)
              │                     │
              ▼                     ▼
          REFUNDED              → retry or
                                  abandon
```

For PAY_AT_RESTAURANT: Created directly in `PAY_AT_RESTAURANT` state. Restaurant marks it as "paid" through the dashboard.

---

## 3. Payment Methods

| Method | How | Config requirement |
|---|---|---|
| `razorpay` | Online via Razorpay checkout | Restaurant must have Razorpay key_id + key_secret in settings |
| `cash` | Customer pays cash at table | None |
| `counter` | Customer pays at restaurant counter | None |
| `upi` | Direct UPI (via Razorpay) | Same as razorpay |

Available payment methods are gated by:
1. Subscription plan: `online_payment_enabled` must be true for `razorpay`/`upi`
2. Restaurant settings: `payment_methods` array defines what methods the restaurant has enabled

---

## 4. Razorpay Integration Flow

```
Step 1: Customer places order
        POST /public/restaurants/:id/orders
        payment_method: "razorpay"
        → Creates order (status: NEW) + payment record (status: PENDING)
        → Returns { razorpayOrderId: "order_xyz", amount: 33000, currency: "INR", keyId: "rzp_..." }

Step 2: DineLy backend creates Razorpay order
        Razorpay API: POST /orders
        amount = order.total_amount * 100 (convert to paise)
        currency = "INR"
        receipt = order.id
        → Returns { id: "order_xyz" }
        → Stored in payments.gateway_order_id

Step 3: Customer pays on Razorpay checkout (client-side Razorpay.js)
        Customer completes payment
        Razorpay.js callback returns:
        { razorpay_payment_id, razorpay_order_id, razorpay_signature }

Step 4: Frontend sends to DineLy for verification
        POST /payments/verify
        { orderId, razorpayPaymentId, razorpayOrderId, razorpaySignature }

Step 5: DineLy verifies signature
        expected_signature = HMAC-SHA256(
          razorpay_order_id + "|" + razorpay_payment_id,
          key_secret
        )
        if expected_signature !== razorpaySignature: FAIL

Step 6: Verify payment amount (optional but recommended)
        Fetch payment details from Razorpay API
        Verify payment.amount === order.total_amount * 100

Step 7: Update payment record
        SET status = SUCCESS
        SET gateway_payment_id = razorpayPaymentId
        SET gateway_signature = razorpaySignature
        SET paid_at = now()

Step 8: Award loyalty points (async job)
Step 9: Send order confirmation notification (async job)
```

### Signature Verification

```typescript
// razorpay.adapter.ts
verifySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const body = `${params.orderId}|${params.paymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', params.keySecret)
    .update(body)
    .digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(params.signature)
  );
}
```

`timingSafeEqual` prevents timing attacks on the comparison.

---

## 5. Webhook Handling

Razorpay sends webhooks for payment events. These serve as an independent confirmation channel.

**Webhook endpoint:** `POST /api/v1/payments/webhook/razorpay`
- No JWT authentication (public endpoint)
- Signature verified via `X-Razorpay-Signature` header

```typescript
// Webhook signature verification
const webhookSignature = request.headers['x-razorpay-signature'];
const expectedSignature = crypto
  .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
  .update(rawBody)  // Must use raw body bytes, not parsed JSON
  .digest('hex');

if (!timingSafeEqual(expectedSignature, webhookSignature)) {
  return 400; // Reject fake webhooks
}
```

**Idempotent processing:**
```typescript
// Check if already processed
const existingPayment = await this.paymentRepository.findByGatewayPaymentId(paymentId);
if (existingPayment?.status === PaymentStatus.SUCCESS) {
  return { processed: false, reason: 'Already processed' };
}
// Process...
```

**Handled webhook events:**

| Event | Action |
|---|---|
| `payment.captured` | Update payment to SUCCESS if not already SUCCESS |
| `payment.failed` | Update payment to FAILED |
| `refund.created` | Update payment to REFUNDED, store refund_id |
| `order.paid` | Cross-check with order status |

**Response strategy:** Always respond with 200 to Razorpay within 5 seconds. If processing takes longer, acknowledge immediately and process in background.

---

## 6. Pay-at-Restaurant Flow

When the customer selects cash or counter payment:

1. Order is created with payment method `cash` or `counter`
2. Payment record created with `status = PAY_AT_RESTAURANT`
3. Order proceeds normally through kitchen
4. When customer pays at the counter/to the waiter:
   - Restaurant staff marks payment as collected via `PATCH /restaurants/me/orders/:orderId/payment`
   - `{ "status": "paid", "method": "cash" }`
5. Payment record updated to `SUCCESS`

This does not involve Razorpay at all.

---

## 7. Payment Security

| Control | Implementation |
|---|---|
| Amount validation | Server calculates total; amount compared with Razorpay captured amount |
| Signature verification | HMAC-SHA256 with key_secret (never in frontend) |
| Credential storage | Razorpay key_secret encrypted at rest (AES-256-GCM) in DB |
| Webhook verification | Razorpay webhook signature verified before processing |
| Idempotency | Payment records have idempotency_key; webhooks checked for prior processing |
| TLS | All Razorpay API calls over HTTPS |
| Timing attacks | `crypto.timingSafeEqual` for all signature comparisons |
| Key rotation | Razorpay keys can be rotated; update in restaurant settings |

---

## 8. Refund Flow

Refunds are initiated by RESTAURANT_OWNER or SUPER_ADMIN:

```
1. POST /admin/payments/:paymentId/refund or
   POST /restaurants/me/payments/:paymentId/refund
   { "amount": optional (partial refund), "reason": "string" }

2. Backend validates:
   - Payment status = SUCCESS
   - refund amount <= paid amount
   - Restaurant has permission to refund

3. Call Razorpay Refunds API:
   POST /refunds
   { payment_id, amount (in paise), notes }

4. Update payment record:
   SET status = REFUNDED
   SET refund_id = razorpay_refund_id
   SET refunded_at = now()
   SET refund_amount = amount

5. Loyalty points reversal (if points were earned on this order):
   Enqueue job to deduct loyalty points with ADJUST transaction type
```

**Partial refund:** `refund_amount < payment.amount` → status stays SUCCESS but `refund_amount` is recorded. Full refund changes status to REFUNDED.

---

## 9. Payment Reconciliation

For accounting purposes:

```
GET /admin/analytics/payments/reconciliation
?from=2026-08-01&to=2026-08-31&restaurantId=optional

Returns:
- Total orders by payment method
- Total amount collected (Razorpay vs cash)
- Refunds issued
- Failed payments
- Orders with payment mismatch
```

The `gateway_response` JSONB field stores the full Razorpay response for every transaction — enabling audit without querying Razorpay's API retroactively.

---

## 10. Duplicate Payment Prevention

1. One `payment` record per order (enforced by application logic)
2. `idempotency_key` UNIQUE on payments table
3. Before creating a Razorpay order: check if `payments.gateway_order_id IS NOT NULL` for this order
4. If a Razorpay order already exists for this order: return existing `gateway_order_id` instead of creating a new one

---

## 11. Per-Restaurant Payment Credentials

Each restaurant has its own Razorpay account (MVP model):

```typescript
// PaymentsService: load restaurant-specific credentials
async getRazorpayAdapter(restaurantId: string): Promise<IPaymentAdapter> {
  const settings = await this.settingsService.getSettings(restaurantId);
  if (!settings.razorpay_key_id || !settings.razorpay_key_secret_encrypted) {
    throw new ForbiddenException('Online payment not configured for this restaurant');
  }
  const keySecret = await this.encryptionService.decrypt(settings.razorpay_key_secret_encrypted);
  return new RazorpayAdapter(settings.razorpay_key_id, keySecret);
}
```

The encryption key is in environment variables — never in the database.
