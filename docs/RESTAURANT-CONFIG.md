# DineLy — Restaurant Configuration Model

> **Document type:** Configuration architecture
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. The Configuration Problem

DineLy serves many independent restaurants on a shared platform. Each restaurant has completely different:
- Menu items, prices, and availability
- Table layouts and QR codes
- Loyalty earning rules
- Discount and coupon structures
- Payment methods
- Opening hours preferences
- Branding and theme
- Feature availability (based on subscription plan)

**Nothing about a restaurant's configuration can be hard-coded in source code.** All restaurant-specific values come from the database or configuration layer.

---

## 2. Configuration Hierarchy

```
Level 1: DineLy Platform Defaults
  ↓ (inherited/overridden by)
Level 2: Subscription Plan Features
  ↓ (inherited/overridden by)
Level 3: Restaurant Configuration
  ↓ (applied per request for)
Level 4: Restaurant Operational Data
```

### Level 1: DineLy Platform Defaults

These are system-wide values that apply unless overridden. They exist in application configuration (environment variables or a platform config table) — not hard-coded in business logic.

Examples:
- Default trial duration (30 days)
- Default points expiry (365 days)
- Default order preparation time (20 minutes)
- Default currency (INR)
- Minimum password length (8)
- Maximum image size (5 MB)

**Who configures:** Only DineLy engineering/deployment

### Level 2: Subscription Plan Features

These control what features a restaurant can use, based on their paid plan. Stored in `subscription_plans` table.

Examples:
- `loyalty_enabled`: whether the restaurant can configure and use loyalty
- `upselling_enabled`: whether upsell rules are available
- `coupons_enabled`: whether coupon/offer tools are available
- `online_payment_enabled`: whether Razorpay integration is available
- `max_tables`: maximum number of tables
- `max_staff_accounts`: maximum staff accounts
- `analytics_level`: basic or advanced analytics
- `max_menu_items`: maximum menu items allowed

**Who configures:** SUPER_ADMIN via admin dashboard (stored in `subscription_plans` table — never in code)

### Level 3: Restaurant Configuration

Restaurant-specific settings that override or specialise the plan-level defaults. Stored in `restaurant_settings` table.

Examples:
- `allow_guest_ordering`: whether customers can order without providing a phone number
- `auto_accept_orders`: whether orders are auto-accepted
- `gst_enabled` + GST percentages
- `payment_methods`: which payment methods are available at this restaurant (must be a subset of plan allowances)
- Razorpay credentials (per restaurant)
- Branding: `primary_color`, `secondary_color`, `banner_url`
- `notification_email`: where new order alerts are sent
- `show_unavailable_items`: whether unavailable items appear with a label or are hidden

**Who configures:** RESTAURANT_OWNER via restaurant dashboard

**Constraint:** A restaurant cannot enable a feature that their plan disallows. For example, if `subscription_plans.online_payment_enabled = false`, the restaurant cannot set `payment_methods` to include `razorpay`.

### Level 4: Restaurant Operational Data

The actual business data of the restaurant. Completely restaurant-specific. Never shared across tenants.

Examples:
- Menu categories, items, prices, images
- Tables and QR codes
- Orders and order history
- Customers and loyalty accounts
- Loyalty configuration (`loyalty_configs` — earn rate, min order amount)
- Offers, coupons, and upsell rules
- Staff accounts and permissions
- Feedback

**Who configures:** RESTAURANT_OWNER manages configuration data; RESTAURANT_STAFF manages operational data (availability, order status)

---

## 3. Restaurant Configuration Model (12-Point Specification)

### 3.1 What Is Global

Global to DineLy (not restaurant-specific):
- Platform-level defaults (env vars + platform config)
- Subscription plan definitions and pricing
- DineLy admin user accounts
- Platform audit logs
- System-level email templates

### 3.2 What Belongs to a Subscription Plan

Stored in `subscription_plans`:
- Monthly price
- Feature flags: `loyalty_enabled`, `upselling_enabled`, `coupons_enabled`, `online_payment_enabled`
- Resource limits: `max_tables`, `max_staff_accounts`, `max_menu_items`
- Analytics tier: `analytics_level`

A restaurant's effective feature set = their plan's features. The restaurant owner cannot exceed plan limits.

### 3.3 What Belongs to a Restaurant

`restaurants` table:
- Name, slug, logo, branding, address, contact
- GST number, timezone, currency

`restaurant_settings` table:
- Ordering behaviour (guest ordering, auto-accept, prep time)
- Payment methods available (within plan)
- Payment gateway credentials
- Tax configuration
- Branding customisation
- Notification preferences
- Customer display preferences

`loyalty_configs` table:
- Is loyalty enabled at this restaurant
- Earn rate (points per rupee)
- Minimum order amount to earn
- Points expiry period

### 3.4 What Belongs to Restaurant Menu/Business Data

This is the core operational data — completely independent per restaurant:
- Menu categories (names, order, descriptions, images)
- Menu items (names, descriptions, prices, images, dietary info, availability)
- Variants and add-ons (names, prices, options)
- Tables (names, capacity, sort order)
- QR codes (per table)
- Offers and coupons (rules, validity, amounts)
- Upsell rules (triggers, recommendations, messages)
- Rewards (points required, reward type, value)
- Staff accounts

### 3.5 What Is Inherited

A new restaurant starts with:
- Subscription plan feature set (inherited from their plan)
- Platform default settings (prep time, currency, points expiry, etc.)

These are applied as initial values in `restaurant_settings` and `loyalty_configs` when the restaurant is created. The restaurant can then customise within allowed bounds.

### 3.6 What Can Be Overridden

Restaurant owners can override:
- Any value in `restaurant_settings` (within plan feature constraints)
- `loyalty_configs` values (earn rate, min order, expiry)
- All menu data
- All table/QR configuration
- All offer/coupon/upsell rules

Restaurant owners **cannot** override:
- Plan feature flags (they cannot enable loyalty if their plan has `loyalty_enabled = false`)
- Platform-level defaults like minimum password length
- Other restaurants' data

### 3.7 What Is Historical/Snapshotted

The following values are snapshotted at transaction time and NEVER retroactively changed:

| Value | Snapshot location | Why |
|---|---|---|
| Menu item price | `order_items.unit_price_snapshot` | Price changes must not alter historical orders |
| Variant price delta | `order_items.variant_price_snapshot` | Same reason |
| Add-on prices | `order_items.addon_total_snapshot` | Same reason |
| Item name | `order_items.item_name` | Item may be renamed |
| Variant name | `order_item_variants.variant_name` | Variant may be renamed |
| Add-on name | `order_item_addons.addon_name` | Add-on may be renamed |
| Coupon discount | `orders.coupon_discount_amount` + `offer_usages.discount_amount` | Offer may be changed after use |
| Coupon code | `orders.coupon_code` | Snapshot of code at order time |
| Tax amount | `orders.tax_amount` | Tax rate may change |
| Loyalty points earned | `orders.loyalty_points_earned` | Earn rate may change |
| Loyalty balance after transaction | `loyalty_transactions.balance_after` | Running balance snapshot |
| Payment amount | `payments.amount` | Always final amount at payment time |

**Rule:** If a value affects money or is needed to reconstruct a historical transaction, it must be snapshotted.

### 3.8 How Configuration Is Loaded

**Per-request configuration loading:**

1. JWT decoded → `restaurantId` extracted
2. Feature check: `SubscriptionService.getFeatures(restaurantId)` — returns plan features
   - Check Redis cache: `plan:{restaurantId}` → if HIT return cached
   - If MISS: query `subscriptions JOIN subscription_plans WHERE restaurant_id=...`
   - Cache result for 15 minutes
3. Restaurant settings: `RestaurantSettingsService.getSettings(restaurantId)`
   - Check Redis cache: `config:{restaurantId}` → if HIT return cached
   - If MISS: query `restaurant_settings WHERE restaurant_id=...`
   - Cache result for 10 minutes
4. If feature is disabled by plan, return 403 "Feature not available on your plan"
5. If settings override a feature, apply the override

**Menu loading (customer-facing):**
1. QR token validated → `restaurantId` extracted
2. Check `menu:{restaurantId}` in Redis (TTL 5 min)
3. If MISS: query full menu from DB with categories, items, variants, addons
4. Apply restaurant branding from `config:{restaurantId}` to response
5. Return menu to customer

### 3.9 How Configuration Is Cached

| Configuration | Cache key | TTL | Invalidated when |
|---|---|---|---|
| Full menu | `menu:{restaurantId}` | 5 min | Any menu change |
| Restaurant config | `config:{restaurantId}` | 10 min | Settings updated |
| Plan features | `plan:{restaurantId}` | 15 min | Subscription changes |
| Public restaurant info | `public:{restaurantId}` | 10 min | Profile updated |
| Upsell rules | `upsell:{restaurantId}` | 10 min | Rules changed |
| Active offers | `offers:{restaurantId}` | 5 min | Offers changed |

### 3.10 How Configuration Changes Propagate to Customers

When a restaurant changes configuration:

| Change | Effect on customers | Propagation time |
|---|---|---|
| Menu item price updated | Next page load sees new price; cached menus expire within 5 min | < 5 min (or immediate on cache invalidation) |
| Item marked unavailable | Item shows as unavailable on next menu load; ordering blocked server-side immediately | Immediate (cache invalidated on write) |
| Loyalty earn rate changed | Future orders use new rate; past orders unaffected | Immediate (old rate only in snapshots) |
| Offer activated | New customers can use it; validated server-side | Immediate |
| Coupon deactivated | Next use attempt rejected server-side | Immediate |
| Restaurant settings changed | Next order request uses new settings | < 10 min (cache expiry) or immediate |

**Critical:** Availability changes are invalidated immediately on write. A restaurant marking a dish "unavailable" takes effect for the next order attempt — not after a 5-minute cache window.

```typescript
// When availability is toggled:
await this.menuItemRepository.update(id, { is_available: false }, restaurantId);
await this.cacheService.del(`menu:${restaurantId}`);  // Immediate invalidation
// Future orders cannot order this item because server validates availability at order time
```

### 3.11 How Tenant Isolation Is Enforced

See [MULTI-TENANCY.md](MULTI-TENANCY.md) for the complete isolation design.

Summary:
- Every tenant-owned entity has `restaurant_id NOT NULL` in the database
- `BaseRepository` automatically scopes all queries with `restaurant_id`
- `TenantGuard` validates that the authenticated user belongs to the accessed restaurant
- Cache keys are always prefixed with `restaurant_id`
- SSE streams are per-restaurant
- Background jobs always carry `restaurant_id` in their payload
- SUPER_ADMIN access is explicit, scoped, and audit-logged

### 3.12 How Configuration Changes Are Audited

Every mutation to restaurant configuration is written to `audit_logs`:

```typescript
await this.auditService.log({
  restaurantId: tenantId,
  userId: actingUser.id,
  action: 'menu_item.price_updated',
  entityType: 'menu_item',
  entityId: menuItemId,
  oldValue: { base_price: 180 },
  newValue: { base_price: 220 },
  ipAddress: request.ip,
  userAgent: request.headers['user-agent'],
});
```

Audited events include (at minimum):
- Menu item created / updated / deleted
- Price changes (explicitly highlighted in audit record)
- Availability changes
- Offer/coupon created / activated / deactivated
- Loyalty config changes
- Payment settings changes
- Staff account created / deactivated / permissions changed
- Table / QR created / regenerated / deactivated
- Subscription status changes
- SUPER_ADMIN access to any restaurant resource

---

## 4. Onboarding a New Restaurant

Adding a new restaurant to DineLy requires ZERO source code changes. The entire process is:

1. **DineLy admin creates restaurant** via admin dashboard:
   - `POST /api/v1/admin/restaurants` with name, owner email, phone, city, plan
   - System creates: `restaurants` record, `restaurant_settings` (with defaults), `subscriptions` (TRIAL status), `loyalty_configs` (with plan defaults), one `users` record (RESTAURANT_OWNER)

2. **System generates access key:**
   - `POST /api/v1/admin/access-keys` for the restaurant
   - System generates `DNL-TRIAL-{random}`, stores hash in `access_keys`

3. **Welcome email sent to restaurant owner** with:
   - Dashboard login credentials
   - Access key for reference
   - Trial start date and expiry

4. **Restaurant owner logs in and configures:**
   - Restaurant profile (name, logo, branding)
   - Menu categories and items
   - Tables
   - QR codes generated automatically
   - Payment settings (if online payment on plan)
   - Loyalty configuration (if enabled on plan)
   - Offers and upsell rules (optional)

5. **Restaurant is live.** Customers scan QR codes and see the restaurant's menu.

No engineering intervention is required for steps 1–5.

---

## 5. Feature Gate Implementation

When a restaurant attempts to use a plan-gated feature:

```typescript
@Post('loyalty/config')
async updateLoyaltyConfig(
  @CurrentTenant() restaurantId: string,
  @Body() dto: UpdateLoyaltyConfigDto
) {
  // Feature gate check
  const features = await this.subscriptionService.getFeatures(restaurantId);
  if (!features.loyaltyEnabled) {
    throw new ForbiddenException(
      'Loyalty is not available on your current plan. Please upgrade to enable this feature.'
    );
  }
  return this.loyaltyService.updateConfig(restaurantId, dto);
}
```

The `getFeatures()` method reads from cache first (TTL 15 min) then DB. Feature checks are lightweight and do not significantly impact response times.

---

## 6. Configuration Anti-Patterns

The following patterns are explicitly prohibited:

### Hard-coded restaurant values
```typescript
// WRONG
const BURGER_PRICE = 180; // Restaurant A specific

// CORRECT
const item = await this.menuService.getItem(restaurantId, itemId);
const price = item.base_price; // From database
```

### Assuming all restaurants have the same settings
```typescript
// WRONG
if (isLoyaltyEnabled) { ... } // Global flag — which restaurant?

// CORRECT
const features = await this.subscriptionService.getFeatures(restaurantId);
if (features.loyaltyEnabled) { ... }
```

### Trusting client-supplied restaurant context
```typescript
// WRONG
const restaurantId = body.restaurantId; // Attacker can supply any value

// CORRECT
const restaurantId = user.restaurantId; // From verified JWT
```

### Caching without tenant scoping
```typescript
// WRONG
await redis.set('menu', JSON.stringify(menu)); // Shared across ALL restaurants!

// CORRECT
await redis.set(`menu:${restaurantId}`, JSON.stringify(menu));
```
