# DineLy — Order System Design

> This is the original plan. What was built, and where it differs, is in [MANAGEMENT.md](MANAGEMENT.md).

> **Document type:** Order domain design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Order Lifecycle

### 1.1 States

```
PENDING     → Order submitted by customer; awaiting restaurant acknowledgement
NEW         → Order received by restaurant system (auto-transition from PENDING in simple flow)
ACCEPTED    → Restaurant has accepted the order
PREPARING   → Kitchen is preparing the order
READY       → Order is ready for service/pickup
SERVED      → Order has been served (terminal state)
CANCELLED   → Order cancelled (by customer or restaurant) (terminal state)
REJECTED    → Restaurant rejected the order (terminal state)
```

**Note on PENDING vs NEW:**
- For MVP, `PENDING` is a brief transitional state. Orders auto-advance to `NEW` immediately after successful creation.
- `PENDING` could represent "waiting for payment confirmation" in future flows. For MVP with both payment-first and pay-at-restaurant models, the order is `NEW` as soon as it is confirmed by the backend.

### 1.2 State Machine

```
                  ┌─────────────────────────────────────────┐
                  │                                         │
     create()    ▼                                         │
  ──────────► PENDING ──auto──► NEW                        │
                                 │                         │
                     ┌───────────┤                         │
                     │           │                         │
                  REJECTED    ACCEPTED ──────────────┐     │
                  (terminal)     │                   │     │
                                 │                   ▼     │
                              PREPARING ──────────── CANCELLED
                                 │                (from: NEW,
                                 ▼                 ACCEPTED,
                               READY              PREPARING)
                                 │
                                 ▼
                               SERVED
                             (terminal)
```

### 1.3 Valid Transitions

| From | To | Who can trigger | Condition |
|---|---|---|---|
| PENDING | NEW | System (auto) | Order successfully created |
| NEW | ACCEPTED | RESTAURANT_OWNER, RESTAURANT_STAFF | None |
| NEW | REJECTED | RESTAURANT_OWNER, RESTAURANT_STAFF | Rejection reason required |
| NEW | CANCELLED | RESTAURANT_OWNER (only) | Cancellation reason required |
| ACCEPTED | PREPARING | RESTAURANT_OWNER, RESTAURANT_STAFF | None |
| ACCEPTED | CANCELLED | RESTAURANT_OWNER (only) | Cancellation reason required |
| PREPARING | READY | RESTAURANT_OWNER, RESTAURANT_STAFF | None |
| READY | SERVED | RESTAURANT_OWNER, RESTAURANT_STAFF | None |

**All other transitions are invalid and will return 422 `INVALID_ORDER_STATUS_TRANSITION`.**

### 1.4 Timestamp Tracking

When a state changes, the corresponding timestamp is recorded:
- `accepted_at` — set when status → ACCEPTED
- `prepared_at` — set when status → PREPARING
- `ready_at` — set when status → READY
- `served_at` — set when status → SERVED
- `cancelled_at` — set when status → CANCELLED

These timestamps are never nullable on the reached state (set atomically with status change).

---

## 2. Price Snapshot Architecture

### 2.1 The Problem

Restaurant A has Burger at ₹180 today. An order is placed. Tomorrow, the restaurant changes the price to ₹220. The original order must still show ₹180.

**If prices were read from `menu_items.base_price` at query time, historical orders would show incorrect totals.** This is a data integrity failure.

### 2.2 The Solution: Price Snapshots

When an order is created, the system snapshots all pricing at that moment:

```sql
-- order_items stores the snapshot — never changes after creation
unit_price_snapshot     = menu_items.base_price    (at order time)
variant_price_snapshot  = sum(variants.price_delta) (at order time)
addon_total_snapshot    = sum(addons.price × qty)   (at order time)
line_total              = (unit_price + variant + addon) × quantity

-- order_item_variants stores variant snapshot
variant_name            = variants.name             (at order time)
price_delta_snapshot    = variants.price_delta      (at order time)

-- order_item_addons stores addon snapshot
addon_name              = addons.name               (at order time)
price_snapshot          = addons.price              (at order time)
```

After order creation, these snapshot columns are **never updated**. They are immutable records of the transaction.

### 2.3 Order-Level Snapshots

```sql
orders:
  subtotal_amount         = sum of all line_totals (snapshot)
  discount_amount         = offer/automatic discount applied (snapshot)
  coupon_discount_amount  = coupon discount applied (snapshot)
  coupon_code             = coupon code string (snapshot — coupon may be deleted later)
  loyalty_redemption_amount = points redeemed converted to INR (snapshot)
  tax_amount              = GST/tax calculated (snapshot)
  total_amount            = final payable amount (snapshot)
  loyalty_points_earned   = points awarded on this order (snapshot)
  loyalty_points_redeemed = points consumed (snapshot)
```

All order-level amounts are set at creation time and never modified after the order is ACCEPTED (payment is confirmed).

### 2.4 What Can Change After Order Creation

The following fields CAN change after creation:
- `orders.status` — the order progresses through states
- `orders.accepted_at`, `prepared_at`, `ready_at`, `served_at`, `cancelled_at` — timestamps set on transition
- `orders.cancelled_reason`, `rejected_reason` — set when order is cancelled/rejected

**Financial fields (`total_amount`, snapshots) are immutable after creation.**

---

## 3. Server-Side Price Calculation

The client NEVER controls prices. The calculation happens entirely server-side:

```typescript
// OrderValidationService.validateAndCalculate()
async validateAndCalculate(
  restaurantId: string,
  cartItems: CartItemDto[],
  couponCode?: string,
  loyaltyPointsToRedeem?: number
): Promise<OrderCalculationResult> {

  // Step 1: Fetch all referenced items from DB (scoped to restaurant)
  const itemIds = cartItems.map(i => i.menu_item_id);
  const menuItems = await this.menuItemRepository.findManyByIds(restaurantId, itemIds);

  // Step 2: Validate availability
  const unavailableItems = menuItems.filter(i => !i.is_available);
  if (unavailableItems.length > 0) {
    throw new UnprocessableEntityException({
      code: ErrorCode.ITEM_UNAVAILABLE,
      items: unavailableItems.map(i => i.id),
    });
  }

  // Step 3: Build line items with server-fetched prices
  let subtotal = 0;
  const validatedItems = [];

  for (const cartItem of cartItems) {
    const menuItem = menuItems.find(m => m.id === cartItem.menu_item_id);
    // Validate variant belongs to this item and restaurant
    const variant = cartItem.variant_id
      ? await this.variantRepository.findByIdScoped(restaurantId, cartItem.variant_id, menuItem.id)
      : null;
    // Validate addons
    const addons = cartItem.addon_ids?.length
      ? await this.addonRepository.findManyByIdsScoped(restaurantId, cartItem.addon_ids)
      : [];

    const unitPrice = menuItem.base_price;
    const variantDelta = variant?.price_delta ?? 0;
    const addonTotal = addons.reduce((sum, a) => sum + a.price, 0);
    const lineTotal = (unitPrice + variantDelta + addonTotal) * cartItem.quantity;

    subtotal += lineTotal;
    validatedItems.push({ menuItem, variant, addons, unitPrice, variantDelta, addonTotal, lineTotal });
  }

  // Step 4: Apply automatic offers (non-coupon)
  const autoOfferDiscount = await this.offerValidationService.calculateAutoDiscount(restaurantId, subtotal, cartItems);

  // Step 5: Apply coupon if provided
  let couponDiscount = 0;
  let appliedCoupon = null;
  if (couponCode) {
    const result = await this.offerValidationService.validateCoupon(restaurantId, couponCode, subtotal);
    couponDiscount = result.discountAmount;
    appliedCoupon = result.coupon;
  }

  // Step 6: Apply loyalty redemption
  let loyaltyRedemptionAmount = 0;
  if (loyaltyPointsToRedeem > 0) {
    const redemptionResult = await this.loyaltyService.validateRedemption(restaurantId, customerId, loyaltyPointsToRedeem);
    loyaltyRedemptionAmount = redemptionResult.redemptionValue;
  }

  // Step 7: Calculate tax
  const settings = await this.restaurantSettingsService.getSettings(restaurantId);
  const preTaxAmount = subtotal - autoOfferDiscount - couponDiscount - loyaltyRedemptionAmount;
  const taxAmount = settings.gst_enabled
    ? Math.round(preTaxAmount * settings.gst_percentage) / 100
    : 0;

  // Step 8: Final total
  const total = Math.max(0, preTaxAmount + taxAmount);

  return {
    validatedItems,
    subtotalAmount: subtotal,
    discountAmount: autoOfferDiscount,
    couponDiscountAmount: couponDiscount,
    loyaltyRedemptionAmount,
    taxAmount,
    totalAmount: total,
    appliedCoupon,
    loyaltyPointsEarned: await this.loyaltyService.calculatePointsToEarn(restaurantId, total),
  };
}
```

---

## 4. Order Creation (Transactional)

Order creation is a single database transaction:

```typescript
async createOrder(restaurantId: string, dto: CreateOrderDto): Promise<Order> {
  // Idempotency check (outside transaction — fast rejection)
  const existing = await this.orderRepository.findByIdempotencyKey(dto.idempotency_key);
  if (existing) return existing;

  // Validate + calculate (may throw if items unavailable)
  const calculation = await this.orderValidationService.validateAndCalculate(
    restaurantId, dto.table_id, dto.qr_token, dto.items, dto.coupon_code, dto.loyalty_points_to_redeem
  );

  // Single transaction for all order records
  return await this.prisma.$transaction(async (tx) => {
    // Generate order number
    const orderNumber = await this.orderNumberService.generate(restaurantId);

    // Create order
    const order = await tx.order.create({
      data: {
        restaurant_id: restaurantId,
        table_id: dto.table_id,
        qr_code_id: calculation.qrCodeId,
        customer_id: calculation.customerId ?? null,
        order_number: orderNumber,
        status: OrderStatus.NEW,
        subtotal_amount: calculation.subtotalAmount,
        discount_amount: calculation.discountAmount,
        coupon_discount_amount: calculation.couponDiscountAmount,
        coupon_id: calculation.appliedCoupon?.id ?? null,
        coupon_code: calculation.appliedCoupon?.code ?? null,
        loyalty_redemption_amount: calculation.loyaltyRedemptionAmount,
        loyalty_points_earned: calculation.loyaltyPointsEarned,
        loyalty_points_redeemed: dto.loyalty_points_to_redeem ?? 0,
        tax_amount: calculation.taxAmount,
        total_amount: calculation.totalAmount,
        idempotency_key: dto.idempotency_key,
        special_instructions: dto.special_instructions,
      }
    });

    // Create order items with snapshots
    for (const item of calculation.validatedItems) {
      const orderItem = await tx.orderItem.create({
        data: {
          restaurant_id: restaurantId,
          order_id: order.id,
          menu_item_id: item.menuItem.id,
          item_name: item.menuItem.name,           // SNAPSHOT
          unit_price_snapshot: item.unitPrice,     // SNAPSHOT
          variant_price_snapshot: item.variantDelta, // SNAPSHOT
          addon_total_snapshot: item.addonTotal,   // SNAPSHOT
          quantity: item.cartItem.quantity,
          line_total: item.lineTotal,
          special_instructions: item.cartItem.special_instructions,
        }
      });

      // Snapshot variants
      if (item.variant) {
        await tx.orderItemVariant.create({
          data: {
            order_item_id: orderItem.id,
            variant_id: item.variant.id,
            variant_name: item.variant.name,          // SNAPSHOT
            price_delta_snapshot: item.variant.price_delta, // SNAPSHOT
          }
        });
      }

      // Snapshot addons
      for (const addon of item.addons) {
        await tx.orderItemAddon.create({
          data: {
            order_item_id: orderItem.id,
            addon_id: addon.id,
            addon_name: addon.name,     // SNAPSHOT
            price_snapshot: addon.price, // SNAPSHOT
            quantity: 1,
          }
        });
      }
    }

    // Create payment record
    await tx.payment.create({
      data: {
        restaurant_id: restaurantId,
        order_id: order.id,
        status: dto.payment_method === 'razorpay' ? PaymentStatus.PENDING : PaymentStatus.PAY_AT_RESTAURANT,
        method: dto.payment_method,
        amount: calculation.totalAmount,
        currency: 'INR',
        idempotency_key: dto.idempotency_key,
      }
    });

    // Record coupon usage (atomic with order)
    if (calculation.appliedCoupon) {
      await tx.offerUsage.create({
        data: {
          restaurant_id: restaurantId,
          offer_id: calculation.appliedCoupon.offerId,
          coupon_id: calculation.appliedCoupon.id,
          order_id: order.id,
          customer_id: calculation.customerId ?? null,
          discount_amount: calculation.couponDiscountAmount,
        }
      });
      // Atomically increment usage count
      await tx.offer.update({
        where: { id: calculation.appliedCoupon.offerId },
        data: { usage_count: { increment: 1 } }
      });
    }

    return order;
  });
  // Post-transaction (outside):
  // - Publish SSE event
  // - Enqueue loyalty points award job
  // - Enqueue notification job
}
```

---

## 5. Order Numbering

Order numbers are human-readable for restaurant staff use:

```
Format: ORD-{YYYYMMDD}-{NNNN}
Example: ORD-20260826-0042
```

- Date portion: Local date in restaurant's timezone
- Counter: Daily counter per restaurant, padded to 4 digits (up to 9999 orders/day)
- Implementation: PostgreSQL sequence per restaurant per day, or a Redis counter with daily reset

**The order number is for display only.** The system always uses the UUID `id` internally.

---

## 6. Concurrency and Duplicate Prevention

### 6.1 Idempotency Key

The client generates a UUID v4 before submitting the order. If the network fails and the customer retries, the same idempotency key is sent. The server:
1. Checks `orders.idempotency_key` (UNIQUE index)
2. If found: returns the existing order without re-processing
3. If not found: processes as new order

```sql
-- If duplicate: PostgreSQL UNIQUE constraint raises an error
-- Application catches the unique violation and returns the existing order
INSERT INTO orders (idempotency_key, ...) VALUES ('uuid', ...)
ON CONFLICT (idempotency_key) DO NOTHING
RETURNING *;
```

### 6.2 Concurrent Same-Key Submission

Two concurrent requests with the same idempotency key:
- PostgreSQL UNIQUE constraint ensures only one succeeds
- The second request catches the constraint violation and reads the existing order

### 6.3 Status Update Concurrency

Two restaurant staff members simultaneously accepting/rejecting the same order:
- The first `UPDATE orders SET status = 'ACCEPTED' WHERE id = ? AND status = 'NEW'` succeeds
- The second has `WHERE status = 'NEW'` which no longer matches — returns 0 rows updated
- Application treats 0 rows as "transition already occurred" — re-fetches and returns current state

---

## 7. Failure Scenarios

### Scenario 1: Payment succeeds but order record creation fails
- Payment is created but order INSERT fails (e.g., DB connection error)
- **Mitigation:** Payment record is created within the same transaction as the order. If the transaction rolls back, neither the order nor the payment record exists.
- Razorpay has captured the payment but DineLy has no record.
- **Recovery:** Razorpay webhook (async) arrives with `payment.captured` event. Webhook handler checks if `gateway_payment_id` has a matching payment record. If not, it creates an alert for manual reconciliation.

### Scenario 2: Order submitted twice (network retry)
- Customer submits order, network times out, customer retries.
- **Mitigation:** Idempotency key. Same key → same order returned. No duplicate order created.

### Scenario 3: Item becomes unavailable during checkout
- Customer adds Burger to cart at 12:00. At 12:01, restaurant marks Burger unavailable. Customer submits at 12:02.
- **Mitigation:** Server validates availability at order creation time (step 5 in `validateAndCalculate`). Order rejected with 422 `ITEM_UNAVAILABLE`. Customer shown updated menu.

### Scenario 4: Customer refreshes during checkout
- Cart state is client-side (no server-side cart for MVP). Customer refreshes, cart is rebuilt from session/local storage.
- Idempotency key is regenerated on new submission attempt.
- **Mitigation:** Stateless cart is acceptable; server recalculates everything fresh on submission.

### Scenario 5: Two staff update the same order
- Staff A and Staff B both see order in NEW state. Staff A clicks ACCEPT. Staff B clicks ACCEPT.
- **Mitigation:** Optimistic concurrency via status check in WHERE clause. Only one UPDATE succeeds. Second receives current state.

### Scenario 6: Subscription expires during active session
- Restaurant staff are logged in. Subscription expires.
- **Mitigation:** Subscription status is checked on each authenticated request via `SubscriptionEnforcementService`. After expiry, write operations (menu changes, order management) return 403 `SUBSCRIPTION_EXPIRED`. Read operations may continue per policy.

### Scenario 7: Restaurant changes price while customer has old cart
- Customer loaded menu at ₹180. Restaurant changed price to ₹220. Customer submits cart.
- **Mitigation:** Server calculates price from DB (₹220) at order submission. Customer is shown the updated total. The price displayed in the cart (₹180) was stale — the authoritative total from the server is ₹220.
- Cart validation endpoint (`POST /cart/validate`) can be called to update displayed totals before final order.

### Scenario 8: Loyalty redemption happens twice (concurrent requests)
- Customer submits order twice (race condition on slow network).
- **Mitigation:** Idempotency key prevents duplicate orders. Loyalty deduction is part of the order creation transaction — only one order can be created.

### Scenario 9: QR revoked while customer is ordering
- Customer loads menu. Admin regenerates QR. Customer submits order with old QR token.
- **Mitigation:** Server validates QR token at order creation time. Revoked QR → 404/410 error. Customer must rescan.

### Scenario 10: Database temporarily unavailable
- All write operations fail with 503.
- **Mitigation:** NestJS returns 503. Client retries with idempotency key. Once DB recovers, idempotent submission succeeds.
