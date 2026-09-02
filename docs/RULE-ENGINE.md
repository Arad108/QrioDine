# DineLy — Rule Engine Design (Upsell, Offers, Coupons)

> **Document type:** Rule-based automation design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Philosophy

DineLy uses **deterministic, restaurant-configured rules** for all automated behaviour. No AI/LLM calls are made for upselling or offer evaluation. This is intentional:

- **Predictable:** Restaurant owners know exactly what will happen and when
- **Configurable:** Restaurants can create, modify, and disable rules without engineering intervention
- **Fast:** Rule evaluation is in-memory over a small set of cached rules
- **Auditable:** Every rule trigger is traceable to a specific rule definition
- **Cheap:** No external API calls, no inference costs

---

## 2. Upsell Rules Engine

### 2.1 Rule Model

Each upsell rule defines:

```typescript
interface UpsellRule {
  id: string;
  restaurantId: string;
  name: string;                     // Internal label

  // TRIGGER: what causes the rule to fire
  triggerType: TriggerType;         // item_added | category_added | cart_amount | item_count
  triggerItemId?: string;           // For item_added: which item triggers it
  triggerCategoryId?: string;       // For category_added: which category
  triggerAmount?: number;           // For cart_amount: cart reaches this amount
  triggerItemCount?: number;        // For item_count: cart has this many items

  // RECOMMENDATION: what to suggest
  recommendationType: 'item' | 'category';
  recommendedItemId?: string;
  recommendedCategoryId?: string;
  message: string;                  // Customer-visible message

  // DISCOUNT: optional discount on the recommended item
  discountType: 'none' | 'flat' | 'percentage';
  discountValue: number;

  // CONTROL
  priority: number;                 // Higher = evaluated first / shown first
  maxDisplayPerSession: number;     // Don't show the same recommendation more than N times
  isActive: boolean;
  startAt?: Date;
  endAt?: Date;
}

enum TriggerType {
  ITEM_ADDED = 'item_added',
  CATEGORY_ADDED = 'category_added',
  CART_AMOUNT = 'cart_amount',
  ITEM_COUNT = 'item_count',
}
```

### 2.2 Evaluation Algorithm

```typescript
// UpsellEngineService.evaluate()
async evaluate(
  restaurantId: string,
  cartItems: CartItemDto[],
  cartTotal: number
): Promise<UpsellRecommendation[]> {

  // 1. Load rules from cache (Redis) or DB
  const rules = await this.loadActiveRules(restaurantId);
  if (!rules.length) return [];

  const cartItemIds = cartItems.map(i => i.menu_item_id);
  const recommendations: UpsellRecommendation[] = [];

  // 2. Evaluate each rule
  for (const rule of rules) {
    const triggered = this.evaluateTrigger(rule, cartItems, cartTotal, cartItemIds);
    if (!triggered) continue;

    // 3. Avoid recommending items already in cart
    if (rule.recommendedItemId && cartItemIds.includes(rule.recommendedItemId)) continue;

    // 4. Load the recommended item/category
    const recommendation = await this.buildRecommendation(rule, restaurantId);
    if (!recommendation) continue;  // Item may be unavailable

    recommendations.push({ ...recommendation, priority: rule.priority });
  }

  // 5. Sort by priority (highest first), return top 3
  return recommendations
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3);
}

private evaluateTrigger(
  rule: UpsellRule,
  cartItems: CartItemDto[],
  cartTotal: number,
  cartItemIds: string[]
): boolean {
  switch (rule.triggerType) {
    case TriggerType.ITEM_ADDED:
      return cartItemIds.includes(rule.triggerItemId!);

    case TriggerType.CATEGORY_ADDED:
      // Would require knowing category of each cart item
      return this.cartContainsCategory(cartItems, rule.triggerCategoryId!);

    case TriggerType.CART_AMOUNT:
      return cartTotal >= rule.triggerAmount!;

    case TriggerType.ITEM_COUNT:
      const totalQty = cartItems.reduce((sum, i) => sum + i.quantity, 0);
      return totalQty >= rule.triggerItemCount!;

    default:
      return false;
  }
}
```

### 2.3 Example Rules

**Rule 1: Burger → Fries**
```json
{
  "triggerType": "item_added",
  "triggerItemId": "<burger-item-uuid>",
  "recommendationType": "item",
  "recommendedItemId": "<fries-item-uuid>",
  "message": "Add Fries for just ₹60!",
  "discountType": "none",
  "priority": 10
}
```

**Rule 2: Cart ≥ ₹450 → Spend ₹50 more for free drink**
```json
{
  "triggerType": "cart_amount",
  "triggerAmount": 450,
  "recommendationType": "item",
  "recommendedItemId": "<drink-item-uuid>",
  "message": "You're just ₹50 away from a FREE drink! Add it now.",
  "discountType": "flat",
  "discountValue": 60,
  "priority": 20
}
```

**Rule 3: Pizza → Drinks category**
```json
{
  "triggerType": "item_added",
  "triggerItemId": "<pizza-item-uuid>",
  "recommendationType": "category",
  "recommendedCategoryId": "<beverages-category-uuid>",
  "message": "Pair your pizza with a refreshing drink!",
  "discountType": "percentage",
  "discountValue": 10,
  "priority": 5
}
```

### 2.4 Evaluation Endpoint

```
POST /public/restaurants/:restaurantId/upsell/evaluate
```

Called by the customer app when the cart changes. Lightweight — rules are cached in Redis, evaluation is in-memory.

---

## 3. Offers Engine

### 3.1 Offer Types

| Type | Description | Example |
|---|---|---|
| `percentage` | Percentage off cart total or specific items | 10% off entire order |
| `flat` | Fixed amount off | ₹50 off on orders above ₹300 |
| `free_item` | A specific item is added free | Free dessert on orders above ₹500 |
| `buy_x_get_y` | Post-MVP | Buy 2 pizzas, get 1 free |

### 3.2 Offer Conditions

An offer is only applied if ALL conditions pass:

```typescript
interface OfferConditions {
  isActive: boolean;                      // Must be active
  withinDateRange: boolean;               // start_at <= now <= end_at (if set)
  withinTimeWindow: boolean;              // For happy-hour: current time in window
  onEligibleDayOfWeek: boolean;           // For weekday-specific offers
  cartMeetsMinimum: boolean;              // cart_total >= min_order_amount
  usageLimitNotReached: boolean;          // usage_count < usage_limit (if set)
  customerIsEligible: boolean;            // all | first_order | repeat
  perCustomerLimitNotReached: boolean;    // customer hasn't exceeded per_customer_limit
}
```

### 3.3 Offer Validation Logic

```typescript
async validateOffer(
  offer: Offer,
  cartTotal: number,
  customerId: string | null,
  restaurantId: string,
  now: Date = new Date()
): Promise<OfferValidationResult> {

  // 1. Active check
  if (!offer.is_active) return fail('OFFER_INACTIVE');

  // 2. Date range check
  if (offer.start_at && now < offer.start_at) return fail('OFFER_NOT_STARTED');
  if (offer.end_at && now > offer.end_at) return fail('COUPON_EXPIRED');

  // 3. Time window check (happy hour)
  if (offer.time_start && offer.time_end) {
    const restaurant = await this.restaurantService.findById(restaurantId);
    const localNow = toRestaurantLocalTime(now, restaurant.timezone);
    const currentTime = format(localNow, 'HH:mm:ss');
    if (currentTime < offer.time_start || currentTime > offer.time_end) {
      return fail('OFFER_NOT_IN_TIME_WINDOW');
    }
  }

  // 4. Day of week check
  if (offer.days_of_week?.length) {
    const dayOfWeek = getDay(now); // 0=Sun, 6=Sat
    if (!offer.days_of_week.includes(dayOfWeek)) return fail('OFFER_NOT_ON_THIS_DAY');
  }

  // 5. Minimum order amount
  if (cartTotal < offer.min_order_amount) {
    return fail('MINIMUM_ORDER_NOT_MET', { minimum: offer.min_order_amount });
  }

  // 6. Global usage limit
  if (offer.usage_limit !== null && offer.usage_count >= offer.usage_limit) {
    return fail('COUPON_USAGE_LIMIT_REACHED');
  }

  // 7. Customer eligibility
  if (offer.customer_eligibility !== 'all' && customerId) {
    const customer = await this.customerRepository.findById(restaurantId, customerId);
    if (offer.customer_eligibility === 'first_order' && customer.total_orders > 0) {
      return fail('COUPON_NOT_ELIGIBLE');
    }
    if (offer.customer_eligibility === 'repeat' && customer.total_orders < offer.min_orders_count) {
      return fail('COUPON_NOT_ELIGIBLE');
    }
  }

  // 8. Per-customer usage limit
  if (offer.per_customer_limit > 0 && customerId) {
    const usageCount = await this.offerUsageRepository.countByCustomerAndOffer(
      restaurantId, customerId, offer.id
    );
    if (usageCount >= offer.per_customer_limit) {
      return fail('COUPON_NOT_ELIGIBLE');
    }
  }

  // All checks passed — calculate discount
  const discountAmount = this.calculateDiscount(offer, cartTotal);
  return { valid: true, discountAmount, offer };
}
```

### 3.4 Discount Calculation

```typescript
calculateDiscount(offer: Offer, cartTotal: number): number {
  switch (offer.type) {
    case 'percentage': {
      const raw = (cartTotal * offer.value) / 100;
      // Apply cap if configured
      const discount = offer.max_discount_amount
        ? Math.min(raw, offer.max_discount_amount)
        : raw;
      return Math.round(discount * 100) / 100; // Round to 2 decimal places
    }
    case 'flat':
      return Math.min(offer.value, cartTotal); // Never discount more than cart total
    case 'free_item':
      return 0; // Free item is added separately, not as a discount
    default:
      return 0;
  }
}
```

---

## 4. Coupon Validation

Coupons are code-gated offers. A coupon lookup resolves to its parent offer:

```typescript
async validateCoupon(
  restaurantId: string,
  couponCode: string,
  cartTotal: number,
  customerId?: string
): Promise<CouponValidationResult> {

  // 1. Lookup coupon (case-insensitive)
  const coupon = await this.couponRepository.findByCode(restaurantId, couponCode.toUpperCase());
  if (!coupon || !coupon.is_active) return fail('COUPON_INVALID');

  // 2. Validate parent offer
  const offerResult = await this.validateOffer(coupon.offer, cartTotal, customerId, restaurantId);
  if (!offerResult.valid) return fail(offerResult.error);

  return {
    valid: true,
    coupon,
    offer: coupon.offer,
    discountAmount: offerResult.discountAmount,
  };
}
```

---

## 5. Discount Abuse Prevention

| Abuse scenario | Prevention |
|---|---|
| Using an expired coupon | `end_at` checked server-side against current time |
| Using a coupon for a different restaurant | All coupon lookups scoped with `restaurant_id` |
| Exceeding usage limit | `usage_count` checked + atomically incremented in order transaction |
| Customer using a first-order coupon on 2nd order | `customer_eligibility = first_order` + customer order count check |
| Customer using per-customer-limit coupon twice | `offer_usages` count checked per customer per offer |
| Concurrent coupon use (race condition) | `offer_usages` INSERT is part of the order transaction; `usage_count` incremented atomically |
| Tampered discount amount | Discount calculated entirely server-side; client never supplies discount amount |
| Happy hour offer outside window | Time window checked server-side using restaurant timezone |

---

## 6. Auto vs Coupon-Gated Offers

**Auto offers:** Applied automatically if the cart qualifies. No code required.
- Examples: Happy hour 10% off, first-order 15% off
- Evaluated at `POST /cart/validate` and `POST /orders`
- Multiple auto offers can stack if configured (MVP: only one auto offer applied — highest value)

**Coupon-gated offers:** Applied only when customer provides a coupon code.
- Customer enters code at checkout
- Validated as described above

**One coupon per order.** Multiple coupon codes cannot be stacked on a single order.

---

## 7. Offer Priority and Stacking

For MVP:
- If both an auto offer AND a coupon offer would apply, only the **coupon offer** is applied (customer's explicit choice)
- Multiple auto offers: the one with the highest discount value wins
- Upsell discounts are separate from order discounts — they apply to the specific recommended item

Post-MVP, a more complex stacking/priority model can be implemented when business requirements are clearer.
