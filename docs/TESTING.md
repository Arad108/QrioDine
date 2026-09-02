# DineLy — Testing Strategy

> **Document type:** Testing architecture and critical test cases
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Testing Principles

1. **Test business-critical paths exhaustively.** Price calculation, tenant isolation, payment verification, order state transitions, and coupon validation are high-risk — any bug here causes financial or security consequences.
2. **Test at the right level.** Unit tests for pure logic, integration tests for service + DB, E2E tests for full flows.
3. **Never test implementation details.** Test behaviour and outcomes, not internal function calls.
4. **Tenant isolation tests are mandatory.** Cross-tenant data leakage is a P0 security issue.
5. **Happy path + edge cases + error cases** for every critical operation.

---

## 2. Testing Stack

| Type | Tool | Location |
|---|---|---|
| Unit tests | Vitest | `apps/api/src/**/*.spec.ts` |
| Integration tests | Vitest + Prisma Test Client + Testcontainers | `apps/api/test/integration/**/*.spec.ts` |
| E2E tests (API) | Supertest + Vitest | `apps/api/test/e2e/**/*.spec.ts` |
| Frontend component tests | Vitest + Testing Library | `apps/*/src/**/*.spec.tsx` |
| E2E browser tests | Playwright | `tests/e2e/**/*.spec.ts` |

**Test database:** Each test run spins up a PostgreSQL container via Testcontainers (or uses a separate test DB). Tests never run against the development or production database.

---

## 3. Test Coverage Priorities

### Priority 1 (Critical — must have 100% coverage)

- Price calculation engine
- Tenant isolation (cross-tenant data access attempts)
- Payment signature verification
- Order state machine transitions
- Coupon/offer validation
- Loyalty balance calculation and redemption
- JWT validation and role checking

### Priority 2 (Important — aim for 90%+ coverage)

- Order creation (happy path + all error cases)
- QR token validation
- Menu availability enforcement
- Subscription enforcement (feature gating)
- Staff permission checks

### Priority 3 (Should have — aim for 70%+)

- Menu CRUD operations
- Table/QR management
- Analytics queries
- Admin operations
- Notification jobs

---

## 4. Critical Test Cases

### 4.1 Price Calculation Tests

```typescript
describe('OrderValidationService.validateAndCalculate', () => {
  test('calculates base price correctly', async () => {
    // Burger: ₹180 × 2 = ₹360
    const result = await svc.validateAndCalculate(restaurantId, tableId, qrToken, [
      { menu_item_id: burgerId, quantity: 2 }
    ]);
    expect(result.subtotalAmount).toBe(360);
    expect(result.totalAmount).toBe(360);
  });

  test('adds variant price delta', async () => {
    // Burger (Large): ₹180 + ₹40 = ₹220 × 1
    const result = await svc.validateAndCalculate(restaurantId, tableId, qrToken, [
      { menu_item_id: burgerId, quantity: 1, variant_id: largeVariantId }
    ]);
    expect(result.subtotalAmount).toBe(220);
  });

  test('adds addon prices', async () => {
    // Burger: ₹180 + Cheese ₹30 + Sauce ₹10 = ₹220 × 1
    const result = await svc.validateAndCalculate(restaurantId, tableId, qrToken, [
      { menu_item_id: burgerId, quantity: 1, addon_ids: [cheeseId, sauceId] }
    ]);
    expect(result.subtotalAmount).toBe(220);
  });

  test('multiplies correctly for quantity > 1 with addons', async () => {
    // (₹180 + ₹30) × 3 = ₹630
    const result = await svc.validateAndCalculate(restaurantId, tableId, qrToken, [
      { menu_item_id: burgerId, quantity: 3, addon_ids: [cheeseId] }
    ]);
    expect(result.subtotalAmount).toBe(630);
  });

  test('NEVER uses client-supplied price', async () => {
    // Even if client sends a cart item with custom price field, server ignores it
    const result = await svc.validateAndCalculate(restaurantId, tableId, qrToken, [
      { menu_item_id: burgerId, quantity: 1, price: 1 } as any // Injected field
    ]);
    // Must use DB price, not client price
    expect(result.validatedItems[0].unitPrice).toBe(180); // From DB
  });

  test('rejects unavailable items', async () => {
    await markItemUnavailable(burgerId, restaurantId);
    await expect(
      svc.validateAndCalculate(restaurantId, tableId, qrToken, [
        { menu_item_id: burgerId, quantity: 1 }
      ])
    ).rejects.toThrow(expect.objectContaining({ code: 'ITEM_UNAVAILABLE' }));
  });

  test('calculates GST when enabled', async () => {
    await enableGst(restaurantId, 5); // 5% GST
    const result = await svc.validateAndCalculate(restaurantId, tableId, qrToken, [
      { menu_item_id: burgerId, quantity: 1 } // ₹180
    ]);
    expect(result.taxAmount).toBe(9);    // 5% of 180
    expect(result.totalAmount).toBe(189);
  });
});
```

### 4.2 Tenant Isolation Tests

```typescript
describe('Tenant Isolation', () => {
  let restaurantA: Restaurant, restaurantB: Restaurant;
  let staffA: AuthTokens, staffB: AuthTokens;

  beforeAll(async () => {
    restaurantA = await createTestRestaurant('Restaurant A');
    restaurantB = await createTestRestaurant('Restaurant B');
    staffA = await loginAsOwner(restaurantA.id);
    staffB = await loginAsOwner(restaurantB.id);
  });

  test('Staff A cannot read Restaurant B menu items', async () => {
    const itemB = await createMenuItem(restaurantB.id, 'Biryani', 250);
    const response = await request(app)
      .get(`/api/v1/restaurants/me/menu/items/${itemB.id}`)
      .set('Authorization', `Bearer ${staffA.accessToken}`);
    expect(response.status).toBe(404);
  });

  test('Staff A cannot update Restaurant B menu item', async () => {
    const itemB = await createMenuItem(restaurantB.id, 'Biryani', 250);
    const response = await request(app)
      .patch(`/api/v1/restaurants/me/menu/items/${itemB.id}`)
      .set('Authorization', `Bearer ${staffA.accessToken}`)
      .send({ base_price: 1 });
    expect(response.status).toBeOneOf([403, 404]);
    // Verify price unchanged
    const item = await getMenuItemById(restaurantB.id, itemB.id);
    expect(item.base_price).toBe(250);
  });

  test('Staff A cannot see Restaurant B orders', async () => {
    const orderB = await createTestOrder(restaurantB.id);
    const response = await request(app)
      .get(`/api/v1/restaurants/me/orders/${orderB.id}`)
      .set('Authorization', `Bearer ${staffA.accessToken}`);
    expect(response.status).toBe(404);
  });

  test('Staff A cannot update Restaurant B order status', async () => {
    const orderB = await createTestOrder(restaurantB.id);
    const response = await request(app)
      .patch(`/api/v1/restaurants/me/orders/${orderB.id}/status`)
      .set('Authorization', `Bearer ${staffA.accessToken}`)
      .send({ status: 'ACCEPTED' });
    expect(response.status).toBeOneOf([403, 404]);
    const order = await getOrder(restaurantB.id, orderB.id);
    expect(order.status).toBe('NEW'); // Unchanged
  });

  test('Customer loyalty at Restaurant A not accessible via Restaurant B context', async () => {
    const customer = await createCustomer(restaurantA.id, '+919876543210');
    await awardLoyaltyPoints(restaurantA.id, customer.id, 100);

    const response = await request(app)
      .get(`/api/v1/restaurants/me/loyalty/accounts/${customer.id}`)
      .set('Authorization', `Bearer ${staffB.accessToken}`);
    expect(response.status).toBe(404);
  });

  test('Coupon from Restaurant A cannot be used at Restaurant B', async () => {
    const coupon = await createCoupon(restaurantA.id, 'RESTADEAL');

    // Attempt to apply Restaurant A's coupon to a Restaurant B order
    const response = await request(app)
      .post(`/api/v1/public/restaurants/${restaurantB.id}/orders`)
      .send({ ...validOrderPayload, coupon_code: 'RESTADEAL' });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('COUPON_INVALID');
  });

  test('Menu cache does not leak across restaurants', async () => {
    // Load Restaurant A menu (populates cache)
    await request(app).get(`/api/v1/public/restaurants/${restaurantA.id}/menu`);

    // Load Restaurant B menu — should not return Restaurant A data
    const response = await request(app).get(`/api/v1/public/restaurants/${restaurantB.id}/menu`);
    const menuItems = response.body.data.categories.flatMap(c => c.items);
    const itemIds = menuItems.map(i => i.id);

    // None of Restaurant A's items should be in Restaurant B's menu
    const restaurantAItemIds = await getMenuItemIds(restaurantA.id);
    expect(itemIds.some(id => restaurantAItemIds.includes(id))).toBe(false);
  });
});
```

### 4.3 Payment Tests

```typescript
describe('Payment Verification', () => {
  test('rejects invalid Razorpay signature', async () => {
    const order = await createTestOrder(restaurantId);
    const response = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: order.id,
        razorpayPaymentId: 'pay_fake',
        razorpayOrderId: 'order_fake',
        razorpaySignature: 'invalid_signature',
      });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('PAYMENT_VERIFICATION_FAILED');
    // Payment status must still be PENDING
    const payment = await getPayment(order.id);
    expect(payment.status).toBe('PENDING');
  });

  test('rejects payment with mismatched amount', async () => {
    // Razorpay captured ₹100 but order total is ₹330
    // ... (mock Razorpay API to return different amount)
    // Expect payment rejection and alert
  });

  test('verifies valid signature and marks payment SUCCESS', async () => {
    // Create valid HMAC signature
    const razorpayOrderId = 'order_test_001';
    const razorpayPaymentId = 'pay_test_001';
    const signature = crypto
      .createHmac('sha256', testKeySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const response = await request(app)
      .post('/api/v1/payments/verify')
      .send({ orderId, razorpayPaymentId, razorpayOrderId, razorpaySignature: signature });
    expect(response.status).toBe(200);
    const payment = await getPayment(orderId);
    expect(payment.status).toBe('SUCCESS');
  });

  test('webhook is idempotent', async () => {
    // Send same webhook event twice
    await sendWebhook(paymentCapturedEvent);
    await sendWebhook(paymentCapturedEvent); // Duplicate
    // Payment should be SUCCESS, not double-counted
    const payment = await getPayment(orderId);
    expect(payment.status).toBe('SUCCESS');
    // No error thrown
  });
});
```

### 4.4 Order State Machine Tests

```typescript
describe('Order State Machine', () => {
  test.each([
    ['NEW', 'ACCEPTED', true],
    ['NEW', 'REJECTED', true],
    ['NEW', 'PREPARING', false],       // Skip ACCEPTED
    ['ACCEPTED', 'PREPARING', true],
    ['ACCEPTED', 'SERVED', false],     // Skip PREPARING and READY
    ['PREPARING', 'READY', true],
    ['READY', 'SERVED', true],
    ['SERVED', 'ACCEPTED', false],     // Terminal state
    ['CANCELLED', 'NEW', false],       // Terminal state
  ])('transition %s → %s is %s', async (from, to, shouldSucceed) => {
    const order = await createOrderInState(restaurantId, from);
    const response = await updateOrderStatus(restaurantId, order.id, to, staffToken);
    if (shouldSucceed) {
      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe(to);
    } else {
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('INVALID_ORDER_STATUS_TRANSITION');
    }
  });
});
```

### 4.5 Order Idempotency Tests

```typescript
describe('Order Idempotency', () => {
  test('duplicate order with same idempotency key returns same order', async () => {
    const idempotencyKey = uuid();
    const resp1 = await placeOrder({ ...orderPayload, idempotency_key: idempotencyKey });
    const resp2 = await placeOrder({ ...orderPayload, idempotency_key: idempotencyKey });

    expect(resp1.status).toBe(201);
    expect(resp2.status).toBe(200); // Or 201 — same response
    expect(resp1.body.data.orderId).toBe(resp2.body.data.orderId); // Same order
    // Exactly one order created
    const orders = await getOrdersByIdempotencyKey(idempotencyKey);
    expect(orders.length).toBe(1);
  });
});
```

### 4.6 Coupon Validation Tests

```typescript
describe('CouponValidation', () => {
  test('rejects expired coupon', async () => {
    const offer = await createOffer({ end_at: '2020-01-01' });
    const coupon = await createCoupon(restaurantId, offer.id, 'EXPIRED10');
    const result = await offerSvc.validateCoupon(restaurantId, 'EXPIRED10', 300);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('COUPON_EXPIRED');
  });

  test('enforces per-customer usage limit', async () => {
    const offer = await createOffer({ per_customer_limit: 1 });
    const coupon = await createCoupon(restaurantId, offer.id, 'ONCE');
    // First use
    await placeOrderWithCoupon(restaurantId, customerId, 'ONCE');
    // Second use
    const result = await offerSvc.validateCoupon(restaurantId, 'ONCE', 300, customerId);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('COUPON_NOT_ELIGIBLE');
  });

  test('calculates percentage discount with cap', async () => {
    const offer = await createOffer({
      type: 'percentage',
      value: 20,
      max_discount_amount: 50,
    });
    // 20% of ₹400 = ₹80, but cap is ₹50
    const discount = offerSvc.calculateDiscount(offer, 400);
    expect(discount).toBe(50);
  });
});
```

### 4.7 QR Token Tests

```typescript
describe('QR Token Validation', () => {
  test('returns restaurant and table for valid token', async () => {
    const { token } = await createTableWithQR(restaurantId);
    const response = await request(app).get(`/api/v1/public/qr/${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data.restaurant.id).toBe(restaurantId);
  });

  test('returns 404 for unknown token', async () => {
    const response = await request(app).get('/api/v1/public/qr/unknown-token');
    expect(response.status).toBe(404);
  });

  test('returns 410 for revoked token', async () => {
    const { token } = await createTableWithQR(restaurantId);
    await revokeQR(token);
    const response = await request(app).get(`/api/v1/public/qr/${token}`);
    expect(response.status).toBe(410);
    expect(response.body.error.code).toBe('QR_REVOKED');
  });

  test('old QR token invalid after regeneration', async () => {
    const { tableId, token: oldToken } = await createTableWithQR(restaurantId);
    await request(app)
      .post(`/api/v1/restaurants/me/tables/${tableId}/regenerate-qr`)
      .set('Authorization', `Bearer ${ownerToken}`);

    const response = await request(app).get(`/api/v1/public/qr/${oldToken}`);
    expect(response.status).toBeOneOf([404, 410]);
  });
});
```

### 4.8 Loyalty Tests

```typescript
describe('Loyalty System', () => {
  test('awards correct points based on config', async () => {
    // Config: 1 point per ₹10
    await createLoyaltyConfig(restaurantId, { earn_amount_divisor: 10, earn_points_per_amount: 1 });
    const order = await createPaidOrder(restaurantId, customerId, 178);
    // floor(178 / 10) = 17 points
    const account = await getLoyaltyAccount(restaurantId, customerId);
    expect(account.points_balance).toBe(17);
  });

  test('loyalty transaction is recorded in ledger', async () => {
    const order = await createPaidOrder(restaurantId, customerId, 100);
    const transactions = await getLoyaltyTransactions(restaurantId, customerId);
    expect(transactions).toContainEqual(expect.objectContaining({
      type: 'EARN',
      points: 10,
      order_id: order.id,
    }));
  });

  test('prevents redeeming more points than balance', async () => {
    await setLoyaltyBalance(restaurantId, customerId, 200);
    const response = await placeOrderWithLoyaltyRedemption(restaurantId, customerId, 500);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('INSUFFICIENT_LOYALTY_POINTS');
  });

  test('loyalty points at Restaurant A not usable at Restaurant B', async () => {
    await setLoyaltyBalance(restaurantA.id, customerId, 1000);
    // Attempt to redeem at Restaurant B
    const response = await placeOrderWithLoyaltyRedemption(restaurantB.id, customerId, 1000);
    // Either 422 (no account) or 422 (insufficient points at B)
    expect(response.status).toBe(422);
  });
});
```

---

## 5. Testing Structure

### Unit Tests

Pure function tests without database or network:
- `order-validation.service.spec.ts` — price calculation logic
- `offer-validation.service.spec.ts` — discount calculation
- `upsell-engine.service.spec.ts` — rule evaluation
- `loyalty.service.spec.ts` — points calculation
- `order-state-machine.spec.ts` — transition validation
- `razorpay.adapter.spec.ts` — signature verification

### Integration Tests

Tests that require a real database (Testcontainers):
- `orders.integration.spec.ts` — full order creation flow
- `payments.integration.spec.ts` — payment flow including idempotency
- `tenant-isolation.integration.spec.ts` — cross-tenant access attempts
- `loyalty.integration.spec.ts` — earn/redeem with DB
- `coupons.integration.spec.ts` — usage limits with concurrent requests

### E2E Tests (API)

Full HTTP request/response tests:
- `customer-ordering.e2e.spec.ts` — QR scan → menu → order → pay
- `restaurant-management.e2e.spec.ts` — menu, tables, orders management
- `auth.e2e.spec.ts` — login, refresh, logout, password reset

### Playwright E2E

Browser-level tests:
- `customer-ordering.spec.ts` — mobile customer ordering flow
- `restaurant-dashboard.spec.ts` — staff accepting orders
- `admin-onboarding.spec.ts` — restaurant onboarding flow

---

## 6. CI Test Pipeline

```yaml
# .github/workflows/test.yml
test:
  steps:
    - Lint (ESLint + TypeScript check)
    - Unit tests (no DB required, fast)
    - Integration tests (Testcontainers DB)
    - E2E API tests
    - Coverage report (must be ≥ 80% for critical modules)
```

Coverage thresholds:
```
apps/api/src/modules/orders/order-validation.service.ts: 100%
apps/api/src/modules/offers/offer-validation.service.ts: 100%
apps/api/src/modules/loyalty/loyalty.service.ts: 100%
apps/api/src/modules/payments/: 90%
Overall: 75%
```
