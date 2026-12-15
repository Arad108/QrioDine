# DineLy — Loyalty System Design

> This is the original plan. What was built, and where it differs, is in [MANAGEMENT.md](MANAGEMENT.md).

> **Document type:** Loyalty domain design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Design Principles

1. **Loyalty is restaurant-specific.** Points earned at Restaurant A are NOT usable at Restaurant B (and vice versa).
2. **Ledger-based design.** Points are never simply updated in-place. Every change creates a transaction entry (earn, redeem, adjust, expire). The current balance is always derivable from the ledger.
3. **Configuration is restaurant-owned.** Each restaurant configures their own earn rates, minimum order amounts, and rewards.
4. **Feature-gated.** Loyalty is only available if the restaurant's subscription plan has `loyalty_enabled = true`.
5. **Customer accounts are optional.** Guest orders cannot earn loyalty. Loyalty requires a customer phone number.

---

## 2. Data Model

```
loyalty_configs (per restaurant)
  ├── is_enabled
  ├── earn_points_per_amount
  ├── earn_amount_divisor
  ├── min_order_amount_to_earn
  └── points_expiry_days

customers (per restaurant, keyed by phone)
  └── loyalty_accounts (per customer per restaurant)
        ├── points_balance
        ├── lifetime_points_earned
        ├── lifetime_points_redeemed
        └── loyalty_transactions (append-only ledger)
              ├── type: EARN / REDEEM / ADJUST / EXPIRE
              ├── points (+ for earn, - for redeem/expire)
              └── balance_after (snapshot)

rewards (per restaurant)
  ├── points_required
  ├── reward_type: flat_discount / percentage_discount / free_item
  └── reward_value
```

---

## 3. Earn Rules

### Configuration

Each restaurant defines their earn rate in `loyalty_configs`:

```
earn_points_per_amount  = 1.0 (1 point per divisor unit)
earn_amount_divisor     = 10  (every ₹10 spent)

→ Effective rate: 1 point per ₹10 = 0.1 points per ₹1
```

### Earn Calculation

```typescript
function calculatePointsToEarn(
  orderTotal: number,
  config: LoyaltyConfig
): number {
  if (!config.is_enabled) return 0;
  if (orderTotal < config.min_order_amount_to_earn) return 0;

  // floor() — partial amounts don't earn a point
  return Math.floor(
    (orderTotal / config.earn_amount_divisor) * config.earn_points_per_amount
  );
}

// Example: Restaurant A
// earn_points_per_amount = 1, earn_amount_divisor = 10
// Order total: ₹178
// Points = floor(178 / 10 * 1) = floor(17.8) = 17 points

// Example: Restaurant B
// earn_points_per_amount = 2, earn_amount_divisor = 100
// Order total: ₹350
// Points = floor(350 / 100 * 2) = floor(7.0) = 7 points
```

### When Points Are Awarded

Points are awarded **after payment is confirmed** (not at order placement). This prevents points from being awarded for orders that are never paid.

```
Order placed → Payment SUCCESS → Award points (async job)
                           ↳ PaymentSucceededEvent published
                           ↳ LoyaltyService.awardPoints() called from job
```

Points are NOT awarded for:
- Orders where `loyalty_points_to_redeem > 0` and the full order value is covered by redemption (configurable — MVP: still awards on the net paid amount)
- Guest orders (no customer record)
- Orders below `min_order_amount_to_earn`

---

## 4. Ledger Design

Every change to a loyalty balance creates a new `loyalty_transactions` row. The balance in `loyalty_accounts.points_balance` is the running total, but the ledger is the authoritative source.

```typescript
// EARN transaction
await tx.loyaltyTransaction.create({
  data: {
    restaurant_id: restaurantId,
    loyalty_account_id: account.id,
    order_id: orderId,
    type: TransactionType.EARN,
    points: +17,          // Positive = earned
    balance_after: account.points_balance + 17,  // Snapshot of new balance
    description: `Earned on order ${orderNumber}`,
  }
});
await tx.loyaltyAccount.update({
  where: { id: account.id },
  data: {
    points_balance: { increment: 17 },
    lifetime_points_earned: { increment: 17 },
  }
});
```

```typescript
// REDEEM transaction
await tx.loyaltyTransaction.create({
  data: {
    restaurant_id: restaurantId,
    loyalty_account_id: account.id,
    order_id: orderId,
    type: TransactionType.REDEEM,
    points: -500,         // Negative = redeemed
    balance_after: account.points_balance - 500,
    description: `Redeemed 500 points for ₹50 discount on order ${orderNumber}`,
  }
});
await tx.loyaltyAccount.update({
  where: { id: account.id },
  data: {
    points_balance: { decrement: 500 },
    lifetime_points_redeemed: { increment: 500 },
  }
});
```

The `loyalty_transactions` table is append-only. No row is ever deleted or updated.

---

## 5. Redemption Flow

### At Order Checkout

```
Customer requests to redeem 500 points at Restaurant A.

1. Validate customer has a loyalty_account at Restaurant A
2. Validate points_balance >= 500
3. Validate redemption against rewards:
   - Find reward where points_required <= 500 (best match or exact)
   - Calculate redemption value:
     flat_discount: reward_value directly (e.g., ₹50)
     percentage_discount: reward_value % of order total
4. Validate min_order_amount (if configured)
5. Apply as loyalty_redemption_amount in order calculation
6. On order creation (in transaction):
   - REDEEM transaction in loyalty ledger
   - Deduct from loyalty_accounts.points_balance
   - Record in orders.loyalty_points_redeemed + orders.loyalty_redemption_amount
```

### Redemption Value Calculation

```typescript
function calculateRedemptionValue(
  pointsToRedeem: number,
  orderTotal: number,
  rewards: Reward[]
): number {
  // Find the best matching reward
  const eligibleRewards = rewards
    .filter(r => r.is_active && r.points_required <= pointsToRedeem)
    .sort((a, b) => b.points_required - a.points_required); // Highest points first

  const reward = eligibleRewards[0];
  if (!reward) return 0;

  switch (reward.reward_type) {
    case 'flat_discount':
      return reward.reward_value;          // e.g., ₹50
    case 'percentage_discount':
      return (orderTotal * reward.reward_value) / 100;  // e.g., 10% of ₹300 = ₹30
    case 'free_item':
      return 0;  // Free item handled separately — added to order
    default:
      return 0;
  }
}
```

### Concurrent Redemption Prevention

If a customer tries to redeem from two tabs simultaneously:

```typescript
// In transaction: check balance first, then deduct
await tx.$executeRaw`
  UPDATE loyalty_accounts
  SET points_balance = points_balance - ${pointsToRedeem}
  WHERE id = ${accountId}
  AND points_balance >= ${pointsToRedeem}
  AND restaurant_id = ${restaurantId}
  RETURNING id
`;
// If 0 rows updated: insufficient balance (another redemption won the race)
```

The `CHECK (points_balance >= 0)` constraint on `loyalty_accounts` also prevents negative balances at the DB level.

---

## 6. Tenant Isolation

```
Customer's loyalty at Restaurant A:
  customer record: { restaurant_id: "rest-A-uuid", phone: "+91..." }
  loyalty_account: { restaurant_id: "rest-A-uuid", ... }
  transactions: all have restaurant_id: "rest-A-uuid"

Customer's loyalty at Restaurant B:
  customer record: { restaurant_id: "rest-B-uuid", phone: "+91..." }
  loyalty_account: { restaurant_id: "rest-B-uuid", ... }
  transactions: all have restaurant_id: "rest-B-uuid"
```

**The same phone number can have separate, independent loyalty accounts at different restaurants.** This is by design. A future "DineLy Universal Loyalty" programme could link them, but that is a post-MVP concept.

**API enforcement:**
- `GET /restaurants/me/loyalty/accounts` scoped by TenantGuard to `restaurantId` from JWT
- Customer balance check always uses `(restaurant_id, customer_id)` composite

---

## 7. Points Expiry

Points expire after `loyalty_configs.points_expiry_days` (default: 365 days).

**Expiry job** runs daily:
```typescript
// Background job: expire-loyalty-points
// For each restaurant with loyalty enabled:
// Find accounts with points earned > N days ago that haven't been used
// EXPIRE transaction in ledger
// Update balance

const expiredTransactions = await this.prisma.loyaltyTransaction.findMany({
  where: {
    type: 'EARN',
    created_at: { lt: new Date(Date.now() - expiryDays * 86400000) },
    // Only expire points that haven't been consumed
  }
});
// Implementation: age-based expiry on earn transactions
```

MVP simplification: Points expire globally based on last earn date, not per-point. A customer who earns points every month effectively resets their expiry clock.

---

## 8. Rewards Configuration

Restaurants define rewards:

| Example | Points Required | Reward Type | Reward Value |
|---|---|---|---|
| ₹50 off | 500 | `flat_discount` | 50.00 |
| 10% off next order | 300 | `percentage_discount` | 10.00 |
| Free coffee | 200 | `free_item` | 0 (item_id = Coffee menu item) |

Rewards are displayed on the customer-facing loyalty panel.

---

## 9. Admin Manual Adjustment

RESTAURANT_OWNER or SUPER_ADMIN can manually adjust a customer's points:

```
POST /restaurants/me/loyalty/accounts/:customerId/adjust
{ "points": 100, "reason": "Compensation for incorrect order" }
```

Creates an `ADJUST` transaction in the ledger with `created_by = actorUserId`. Always audit-logged.

---

## 10. Abuse Prevention

| Abuse scenario | Prevention |
|---|---|
| Redeeming points on an order that never pays | Points awarded only after `PaymentSucceededEvent` |
| Redeeming more points than balance | CHECK constraint + atomic deduction in transaction |
| Earning points on a refunded order | Refund flow enqueues points reversal job with ADJUST type |
| Guest claiming loyalty by providing a fake phone | Customer account requires phone; restaurant should verify (MVP: phone is on good faith) |
| Multiple concurrent redemptions | Optimistic concurrency + DB CHECK constraint |
| Restaurant disabling loyalty mid-order | Feature check at validation time; order already in progress proceeds |
