# DineLy — Database Architecture

> This is the original plan. What was built, and where it differs, is in [MANAGEMENT.md](MANAGEMENT.md).

> **Document type:** Database design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Database Choice

**PostgreSQL 16.** See [ADR-002](adr/ADR-002-database.md) for full rationale.

**ORM:** Prisma 5.x — type-safe migrations, schema-as-code, excellent multi-tenant query patterns.

**Multi-tenancy model:** Shared database, shared schema. Every tenant-owned table has a `restaurant_id` column with a NOT NULL foreign key to `restaurants.id`. Application layer enforces scoping; PostgreSQL row-level security policies provide optional hardening. See [MULTI-TENANCY.md](MULTI-TENANCY.md).

---

## 2. Naming Conventions

- Tables: `snake_case` plural (e.g., `menu_items`, `order_items`)
- Primary keys: `id UUID DEFAULT gen_random_uuid()`
- Foreign keys: `{entity}_id UUID`
- Timestamps: `created_at`, `updated_at`, `deleted_at` (soft delete)
- Boolean flags: `is_{state}` (e.g., `is_active`, `is_featured`)
- Enum types: `SCREAMING_SNAKE_CASE`
- Indexes: `idx_{table}_{columns}`

---

## 3. Entity-Relationship Diagram

```
restaurants ──< restaurant_settings (1:1)
restaurants ──< subscriptions
subscriptions >── subscription_plans
restaurants ──< access_keys
restaurants ──< restaurant_staff >── users
users ──< refresh_tokens
users ──< password_reset_tokens
restaurants ──< tables ──< qr_codes
restaurants ──< menu_categories ──< menu_items
menu_items ──< variant_groups ──< variants
menu_items ──< addon_groups ──< addons
restaurants ──< orders
orders >── tables
orders >── qr_codes
orders >── customers (nullable)
orders >── coupons (nullable)
orders ──< order_items
order_items >── menu_items
order_items ──< order_item_variants >── variants
order_items ──< order_item_addons >── addons
orders ──< payments
restaurants ──< customers
customers ──< loyalty_accounts
loyalty_accounts ──< loyalty_transactions
loyalty_transactions >── orders (nullable)
restaurants ──< loyalty_configs (1:1)
restaurants ──< rewards
rewards >── menu_items (nullable, for free_item rewards)
restaurants ──< offers ──< coupons
offers ──< offer_usages
restaurants ──< upsell_rules
upsell_rules >── menu_items (trigger, nullable)
upsell_rules >── menu_categories (trigger, nullable)
upsell_rules >── menu_items (recommended, nullable)
restaurants ──< feedback
feedback >── orders
feedback >── customers (nullable)
audit_logs >── restaurants (nullable)
audit_logs >── users (nullable)
```

---

## 4. Table Specifications

### 4.1 `users`

The platform-wide user table. Contains all humans who authenticate with DineLy (SUPER_ADMIN, restaurant owners, restaurant staff). Customers are NOT users.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK, DEFAULT gen_random_uuid() | |
| `email` | VARCHAR(255) | UNIQUE, NOT NULL | Normalised to lowercase |
| `password_hash` | VARCHAR(255) | NOT NULL | bcrypt hash |
| `role` | ENUM | NOT NULL | `SUPER_ADMIN`, `RESTAURANT_OWNER`, `RESTAURANT_STAFF` |
| `first_name` | VARCHAR(100) | NULLABLE | |
| `last_name` | VARCHAR(100) | NULLABLE | |
| `phone` | VARCHAR(20) | NULLABLE | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | False = login blocked |
| `email_verified_at` | TIMESTAMPTZ | NULLABLE | |
| `last_login_at` | TIMESTAMPTZ | NULLABLE | Updated on successful login |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `deleted_at` | TIMESTAMPTZ | NULLABLE | Soft delete |

**Indexes:** `idx_users_email` (UNIQUE), `idx_users_role`, `idx_users_deleted_at`

---

### 4.2 `refresh_tokens`

Stores hashed refresh tokens for server-side revocation.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `user_id` | UUID | FK users, NOT NULL | |
| `token_hash` | VARCHAR(64) | UNIQUE, NOT NULL | SHA-256 hex of raw token |
| `expires_at` | TIMESTAMPTZ | NOT NULL | |
| `revoked_at` | TIMESTAMPTZ | NULLABLE | Set on logout/rotation |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Indexes:** `idx_refresh_tokens_user_id`, `idx_refresh_tokens_token_hash` (UNIQUE)

---

### 4.3 `password_reset_tokens`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `user_id` | UUID | FK users, NOT NULL | |
| `token_hash` | VARCHAR(64) | UNIQUE, NOT NULL | SHA-256 hex of raw token |
| `expires_at` | TIMESTAMPTZ | NOT NULL | 1 hour from creation |
| `used_at` | TIMESTAMPTZ | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.4 `restaurants`

Core tenant record.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `name` | VARCHAR(255) | NOT NULL | Display name |
| `slug` | VARCHAR(100) | UNIQUE, NOT NULL | URL-friendly identifier, auto-generated from name |
| `owner_name` | VARCHAR(255) | NULLABLE | |
| `email` | VARCHAR(255) | NULLABLE | Contact email |
| `phone` | VARCHAR(20) | NULLABLE | |
| `address` | TEXT | NULLABLE | |
| `city` | VARCHAR(100) | NULLABLE | |
| `state` | VARCHAR(100) | NULLABLE | |
| `country` | VARCHAR(100) | NOT NULL DEFAULT 'India' | |
| `pincode` | VARCHAR(10) | NULLABLE | |
| `logo_url` | TEXT | NULLABLE | R2/S3 URL |
| `description` | TEXT | NULLABLE | Shown on customer menu |
| `gst_number` | VARCHAR(20) | NULLABLE | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | False = dashboard locked, ordering may be restricted |
| `timezone` | VARCHAR(50) | NOT NULL DEFAULT 'Asia/Kolkata' | For time-based rules evaluation |
| `currency` | VARCHAR(3) | NOT NULL DEFAULT 'INR' | Reserved for future multi-currency |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `deleted_at` | TIMESTAMPTZ | NULLABLE | Soft delete — data retained |

**Indexes:** `idx_restaurants_slug` (UNIQUE), `idx_restaurants_is_active`, `idx_restaurants_deleted_at`

---

### 4.5 `restaurant_staff`

Maps users to restaurants with role and permissions.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `user_id` | UUID | FK users, NOT NULL | |
| `role` | ENUM | NOT NULL | `OWNER`, `STAFF` (mirrors user role at restaurant level) |
| `permissions` | TEXT[] | NOT NULL DEFAULT '{}' | Array of permission strings |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Constraints:** UNIQUE(`restaurant_id`, `user_id`)

**Indexes:** `idx_restaurant_staff_restaurant_id`, `idx_restaurant_staff_user_id`

---

### 4.6 `restaurant_settings`

One-to-one with restaurant. Configurable operational settings.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, UNIQUE, NOT NULL | |
| `allow_guest_ordering` | BOOLEAN | NOT NULL DEFAULT true | |
| `require_phone_for_order` | BOOLEAN | NOT NULL DEFAULT false | |
| `auto_accept_orders` | BOOLEAN | NOT NULL DEFAULT false | |
| `order_preparation_time_minutes` | INT | NOT NULL DEFAULT 20 | Shown to customer |
| `payment_methods` | TEXT[] | NOT NULL DEFAULT '{cash}' | e.g. `['cash','razorpay']` |
| `razorpay_key_id` | VARCHAR(100) | NULLABLE | |
| `razorpay_key_secret_encrypted` | TEXT | NULLABLE | AES-256 encrypted before storage |
| `gst_enabled` | BOOLEAN | NOT NULL DEFAULT false | |
| `gst_percentage` | DECIMAL(5,2) | NOT NULL DEFAULT 0 | |
| `cgst_percentage` | DECIMAL(5,2) | NOT NULL DEFAULT 0 | |
| `sgst_percentage` | DECIMAL(5,2) | NOT NULL DEFAULT 0 | |
| `primary_color` | VARCHAR(7) | NULLABLE | Hex colour for customer branding |
| `secondary_color` | VARCHAR(7) | NULLABLE | |
| `banner_url` | TEXT | NULLABLE | |
| `show_item_images` | BOOLEAN | NOT NULL DEFAULT true | |
| `show_unavailable_items` | BOOLEAN | NOT NULL DEFAULT true | Show with "unavailable" label |
| `notification_email` | VARCHAR(255) | NULLABLE | Email for new order alerts |
| `notify_new_order_email` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.7 `subscription_plans`

Platform-level plan definitions. Managed by SUPER_ADMIN only.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `name` | VARCHAR(100) | NOT NULL | e.g. "DineLy Standard" |
| `slug` | VARCHAR(50) | UNIQUE, NOT NULL | e.g. "standard" |
| `description` | TEXT | NULLABLE | |
| `monthly_price` | DECIMAL(10,2) | NOT NULL | In INR. Not hard-coded in code. |
| `annual_price` | DECIMAL(10,2) | NULLABLE | Future |
| `trial_days` | INT | NOT NULL DEFAULT 30 | |
| `max_tables` | INT | NOT NULL DEFAULT 50 | |
| `max_staff_accounts` | INT | NOT NULL DEFAULT 5 | |
| `max_menu_items` | INT | NOT NULL DEFAULT 200 | |
| `loyalty_enabled` | BOOLEAN | NOT NULL DEFAULT true | |
| `upselling_enabled` | BOOLEAN | NOT NULL DEFAULT true | |
| `coupons_enabled` | BOOLEAN | NOT NULL DEFAULT true | |
| `online_payment_enabled` | BOOLEAN | NOT NULL DEFAULT true | |
| `analytics_level` | ENUM | NOT NULL DEFAULT 'basic' | `basic`, `advanced` |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `is_public` | BOOLEAN | NOT NULL DEFAULT true | Hidden plans for negotiated deals |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.8 `subscriptions`

Restaurant subscription state.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `plan_id` | UUID | FK subscription_plans, NOT NULL | |
| `status` | ENUM | NOT NULL | `TRIAL`, `ACTIVE`, `PAST_DUE`, `EXPIRED`, `CANCELLED`, `SUSPENDED` |
| `trial_ends_at` | TIMESTAMPTZ | NULLABLE | Set when status = TRIAL |
| `current_period_start` | TIMESTAMPTZ | NULLABLE | |
| `current_period_end` | TIMESTAMPTZ | NULLABLE | |
| `cancelled_at` | TIMESTAMPTZ | NULLABLE | |
| `cancellation_reason` | TEXT | NULLABLE | |
| `gateway_subscription_id` | VARCHAR(255) | NULLABLE | External payment gateway ref |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Indexes:** `idx_subscriptions_restaurant_id`, `idx_subscriptions_status`, `idx_subscriptions_trial_ends_at`

---

### 4.9 `access_keys`

Trial/activation keys issued by DineLy admin.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `key_hash` | VARCHAR(64) | UNIQUE, NOT NULL | SHA-256 of raw key |
| `key_display` | VARCHAR(50) | NOT NULL | e.g. "DNL-TRIAL-8X72K" — display only |
| `type` | ENUM | NOT NULL | `TRIAL`, `ACTIVATION`, `DEMO` |
| `status` | ENUM | NOT NULL | `ACTIVE`, `USED`, `EXPIRED`, `REVOKED` |
| `expires_at` | TIMESTAMPTZ | NULLABLE | |
| `used_at` | TIMESTAMPTZ | NULLABLE | |
| `created_by` | UUID | FK users, NOT NULL | The SUPER_ADMIN who created it |
| `notes` | TEXT | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.10 `tables`

Physical restaurant tables.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `name` | VARCHAR(50) | NOT NULL | e.g. "Table 1", "Terrace 3" |
| `capacity` | INT | NULLABLE | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | Inactive = QR shows "table not available" |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `deleted_at` | TIMESTAMPTZ | NULLABLE | |

**Constraints:** UNIQUE(`restaurant_id`, `name`) WHERE `deleted_at` IS NULL

**Indexes:** `idx_tables_restaurant_id`, `idx_tables_is_active`

---

### 4.11 `qr_codes`

QR code records. One active QR per table at any time.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | Denormalized for faster validation |
| `table_id` | UUID | FK tables, NOT NULL | |
| `token` | VARCHAR(100) | UNIQUE, NOT NULL | 24 random bytes, base64url |
| `qr_image_url` | TEXT | NULLABLE | R2/S3 URL of rendered QR image |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | Inactive = scanning returns "QR invalid" |
| `generated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `revoked_at` | TIMESTAMPTZ | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Indexes:** `idx_qr_codes_token` (UNIQUE), `idx_qr_codes_table_id`, `idx_qr_codes_restaurant_id`, plus a partial unique index allowing one active QR per table

---

### 4.12 `menu_categories`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `name` | VARCHAR(100) | NOT NULL | e.g. "Starters", "Main Course" |
| `description` | TEXT | NULLABLE | |
| `image_url` | TEXT | NULLABLE | |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `deleted_at` | TIMESTAMPTZ | NULLABLE | |

**Constraints:** UNIQUE(`restaurant_id`, `name`) WHERE `deleted_at` IS NULL

---

### 4.13 `menu_items`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `category_id` | UUID | FK menu_categories, NOT NULL | |
| `name` | VARCHAR(255) | NOT NULL | |
| `description` | TEXT | NULLABLE | |
| `base_price` | DECIMAL(10,2) | NOT NULL CHECK (>= 0) | Current selling price |
| `image_url` | TEXT | NULLABLE | |
| `dietary_type` | ENUM | NULLABLE | `veg`, `non_veg`, `vegan`, `egg`; null = not stated by the restaurant |
| `featured_weight` | INT | NOT NULL DEFAULT 1 CHECK (0–100) | How often the dish appears in the QR animation; 0 = never |
| `dietary_tags` | TEXT[] | NOT NULL DEFAULT '{}' | e.g. `['gluten_free', 'spicy']` |
| `is_available` | BOOLEAN | NOT NULL DEFAULT true | Can be toggled by staff instantly |
| `is_featured` | BOOLEAN | NOT NULL DEFAULT false | |
| `is_special` | BOOLEAN | NOT NULL DEFAULT false | Today's special |
| `preparation_time_minutes` | INT | NULLABLE | |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | Soft-deleted equivalent for admin |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `deleted_at` | TIMESTAMPTZ | NULLABLE | |

**Indexes:** `idx_menu_items_restaurant_id`, `idx_menu_items_category_id`, `idx_menu_items_is_available`, `idx_menu_items_is_featured`

---

### 4.14 `variant_groups`

Groups of variants for a menu item (e.g., "Size" for a pizza).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | Denormalized for tenant scoping |
| `item_id` | UUID | FK menu_items, NOT NULL | |
| `name` | VARCHAR(100) | NOT NULL | e.g. "Size", "Portion" |
| `is_required` | BOOLEAN | NOT NULL DEFAULT false | Customer must choose if true |
| `min_select` | INT | NOT NULL DEFAULT 1 | |
| `max_select` | INT | NOT NULL DEFAULT 1 | |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.15 `variants`

Individual variant options within a group.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `group_id` | UUID | FK variant_groups, NOT NULL | |
| `name` | VARCHAR(100) | NOT NULL | e.g. "Small", "Large" |
| `price_delta` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | +/- adjustment on base price |
| `is_default` | BOOLEAN | NOT NULL DEFAULT false | Pre-selected option |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.16 `addon_groups`

Groups of add-ons for a menu item (e.g., "Extras" for a burger).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `item_id` | UUID | FK menu_items, NOT NULL | |
| `name` | VARCHAR(100) | NOT NULL | e.g. "Add-ons", "Toppings" |
| `is_required` | BOOLEAN | NOT NULL DEFAULT false | |
| `min_select` | INT | NOT NULL DEFAULT 0 | |
| `max_select` | INT | NOT NULL DEFAULT 10 | |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.17 `addons`

Individual add-on options.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `group_id` | UUID | FK addon_groups, NOT NULL | |
| `name` | VARCHAR(100) | NOT NULL | e.g. "Extra Cheese" |
| `price` | DECIMAL(10,2) | NOT NULL DEFAULT 0 CHECK (>= 0) | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `sort_order` | INT | NOT NULL DEFAULT 0 | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.18 `orders`

Core transactional entity. All financial fields are immutable snapshots after creation.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `table_id` | UUID | FK tables, NOT NULL | |
| `qr_code_id` | UUID | FK qr_codes, NOT NULL | The specific QR used |
| `customer_id` | UUID | FK customers, NULLABLE | Null for guest orders |
| `order_number` | VARCHAR(20) | UNIQUE, NOT NULL | e.g. "ORD-20260826-0042" |
| `status` | ENUM | NOT NULL DEFAULT 'NEW' | See order state machine |
| `subtotal_amount` | DECIMAL(10,2) | NOT NULL | Sum of line totals before discounts |
| `discount_amount` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | From offers (non-coupon) |
| `coupon_discount_amount` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | From coupon redemption |
| `loyalty_redemption_amount` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | Value of redeemed loyalty points |
| `tax_amount` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | GST/tax if enabled |
| `total_amount` | DECIMAL(10,2) | NOT NULL | Final payable amount |
| `coupon_id` | UUID | FK coupons, NULLABLE | Snapshot reference |
| `coupon_code` | VARCHAR(50) | NULLABLE | Snapshot of code used |
| `loyalty_points_earned` | INT | NOT NULL DEFAULT 0 | Points awarded on this order |
| `loyalty_points_redeemed` | INT | NOT NULL DEFAULT 0 | Points consumed |
| `special_instructions` | TEXT | NULLABLE | Order-level note |
| `cancelled_reason` | TEXT | NULLABLE | |
| `rejected_reason` | TEXT | NULLABLE | |
| `accepted_at` | TIMESTAMPTZ | NULLABLE | |
| `prepared_at` | TIMESTAMPTZ | NULLABLE | |
| `ready_at` | TIMESTAMPTZ | NULLABLE | |
| `served_at` | TIMESTAMPTZ | NULLABLE | |
| `cancelled_at` | TIMESTAMPTZ | NULLABLE | |
| `idempotency_key` | VARCHAR(100) | UNIQUE, NOT NULL | Client-generated UUID |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Indexes:** `idx_orders_restaurant_id`, `idx_orders_status`, `idx_orders_table_id`, `idx_orders_created_at`, `idx_orders_idempotency_key` (UNIQUE), `idx_orders_customer_id`

---

### 4.19 `order_items`

Line items within an order. All pricing fields are immutable snapshots.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | Denormalized |
| `order_id` | UUID | FK orders, NOT NULL | |
| `menu_item_id` | UUID | FK menu_items, NULLABLE | Nullable — item may be deleted later |
| `item_name` | VARCHAR(255) | NOT NULL | **Snapshot** of name at order time |
| `unit_price_snapshot` | DECIMAL(10,2) | NOT NULL | **Snapshot** of base_price at order time |
| `variant_price_snapshot` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | Sum of variant price_deltas |
| `addon_total_snapshot` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | Sum of addon prices |
| `quantity` | INT | NOT NULL CHECK (> 0) | |
| `line_total` | DECIMAL(10,2) | NOT NULL | (unit_price + variant + addon) × quantity |
| `special_instructions` | TEXT | NULLABLE | Per-item note |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.20 `order_item_variants`

Variant selections for an order item (snapshot).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `order_item_id` | UUID | FK order_items, NOT NULL | |
| `variant_id` | UUID | FK variants, NULLABLE | Nullable — variant may be deleted |
| `variant_name` | VARCHAR(100) | NOT NULL | **Snapshot** |
| `price_delta_snapshot` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | **Snapshot** |

---

### 4.21 `order_item_addons`

Add-on selections for an order item (snapshot).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `order_item_id` | UUID | FK order_items, NOT NULL | |
| `addon_id` | UUID | FK addons, NULLABLE | Nullable — addon may be deleted |
| `addon_name` | VARCHAR(100) | NOT NULL | **Snapshot** |
| `price_snapshot` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | **Snapshot** |
| `quantity` | INT | NOT NULL DEFAULT 1 | |

---

### 4.22 `payments`

Payment records. One primary payment per order; may have refund records.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `order_id` | UUID | FK orders, NOT NULL | |
| `status` | ENUM | NOT NULL | `PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`, `NOT_REQUIRED`, `PAY_AT_RESTAURANT` |
| `method` | ENUM | NOT NULL | `razorpay`, `cash`, `counter`, `upi` |
| `amount` | DECIMAL(10,2) | NOT NULL | Must match order.total_amount |
| `currency` | VARCHAR(3) | NOT NULL DEFAULT 'INR' | |
| `gateway_order_id` | VARCHAR(255) | NULLABLE | Razorpay order ID |
| `gateway_payment_id` | VARCHAR(255) | NULLABLE | Razorpay payment ID |
| `gateway_signature` | VARCHAR(500) | NULLABLE | For verification audit |
| `gateway_response` | JSONB | NULLABLE | Full gateway response stored for reconciliation |
| `refund_id` | VARCHAR(255) | NULLABLE | |
| `refunded_at` | TIMESTAMPTZ | NULLABLE | |
| `refund_amount` | DECIMAL(10,2) | NULLABLE | |
| `idempotency_key` | VARCHAR(100) | UNIQUE, NOT NULL | |
| `failure_reason` | TEXT | NULLABLE | |
| `paid_at` | TIMESTAMPTZ | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Indexes:** `idx_payments_order_id`, `idx_payments_restaurant_id`, `idx_payments_gateway_payment_id`, `idx_payments_status`

---

### 4.23 `customers`

Restaurant-scoped customer records. Not platform users.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | Customer is scoped to one restaurant |
| `phone` | VARCHAR(20) | NOT NULL | Primary identifier |
| `name` | VARCHAR(255) | NULLABLE | |
| `email` | VARCHAR(255) | NULLABLE | |
| `first_order_at` | TIMESTAMPTZ | NULLABLE | |
| `last_order_at` | TIMESTAMPTZ | NULLABLE | |
| `total_orders` | INT | NOT NULL DEFAULT 0 | Denormalized counter |
| `total_spent` | DECIMAL(12,2) | NOT NULL DEFAULT 0 | Denormalized total |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Constraints:** UNIQUE(`restaurant_id`, `phone`)

**Indexes:** `idx_customers_restaurant_id`, `idx_customers_phone`

---

### 4.24 `loyalty_configs`

One-to-one with restaurant. Loyalty programme configuration.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, UNIQUE, NOT NULL | |
| `is_enabled` | BOOLEAN | NOT NULL DEFAULT true | Gated by subscription plan |
| `earn_points_per_amount` | DECIMAL(10,4) | NOT NULL DEFAULT 1 | Points per ₹1 spent (e.g., 0.1 = 1 point per ₹10) |
| `earn_amount_divisor` | DECIMAL(10,2) | NOT NULL DEFAULT 10 | Divide order amount by this to get points |
| `min_order_amount_to_earn` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | |
| `points_expiry_days` | INT | NOT NULL DEFAULT 365 | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.25 `loyalty_accounts`

Per-customer, per-restaurant loyalty balance.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `customer_id` | UUID | FK customers, NOT NULL | |
| `points_balance` | INT | NOT NULL DEFAULT 0 CHECK (>= 0) | Current redeemable balance |
| `lifetime_points_earned` | INT | NOT NULL DEFAULT 0 | |
| `lifetime_points_redeemed` | INT | NOT NULL DEFAULT 0 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Constraints:** UNIQUE(`restaurant_id`, `customer_id`)

---

### 4.26 `loyalty_transactions`

Append-only ledger. Never updated after creation.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `loyalty_account_id` | UUID | FK loyalty_accounts, NOT NULL | |
| `order_id` | UUID | FK orders, NULLABLE | |
| `type` | ENUM | NOT NULL | `EARN`, `REDEEM`, `ADJUST`, `EXPIRE` |
| `points` | INT | NOT NULL | Positive = earn, negative = redeem/expire |
| `balance_after` | INT | NOT NULL | Snapshot of balance after this transaction |
| `description` | TEXT | NULLABLE | |
| `created_by` | UUID | FK users, NULLABLE | For ADJUST type (admin action) |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | Immutable after insert |

**Indexes:** `idx_loyalty_transactions_account_id`, `idx_loyalty_transactions_order_id`, `idx_loyalty_transactions_restaurant_id`

---

### 4.27 `rewards`

Redemption options for loyalty points.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `name` | VARCHAR(255) | NOT NULL | e.g. "₹50 Off" |
| `description` | TEXT | NULLABLE | |
| `points_required` | INT | NOT NULL CHECK (> 0) | |
| `reward_type` | ENUM | NOT NULL | `flat_discount`, `percentage_discount`, `free_item` |
| `reward_value` | DECIMAL(10,2) | NOT NULL | Amount / percentage / 0 if free_item |
| `free_item_id` | UUID | FK menu_items, NULLABLE | For free_item type |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.28 `offers`

Promotional discount rules.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `name` | VARCHAR(255) | NOT NULL | Internal name |
| `description` | TEXT | NULLABLE | Customer-visible description |
| `type` | ENUM | NOT NULL | `percentage`, `flat`, `free_item`, `buy_x_get_y` |
| `value` | DECIMAL(10,2) | NOT NULL | Percentage (0-100) or flat amount |
| `min_order_amount` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | |
| `max_discount_amount` | DECIMAL(10,2) | NULLABLE | Cap for percentage offers |
| `applicable_to` | ENUM | NOT NULL DEFAULT 'all' | `all`, `category`, `item` |
| `category_ids` | UUID[] | NULLABLE | For category-specific offers |
| `item_ids` | UUID[] | NULLABLE | For item-specific offers |
| `customer_eligibility` | ENUM | NOT NULL DEFAULT 'all' | `all`, `first_order`, `repeat` |
| `min_orders_count` | INT | NOT NULL DEFAULT 0 | For `repeat` eligibility |
| `start_at` | TIMESTAMPTZ | NULLABLE | |
| `end_at` | TIMESTAMPTZ | NULLABLE | |
| `days_of_week` | INT[] | NULLABLE | 0=Sun…6=Sat for happy hour |
| `time_start` | TIME | NULLABLE | Happy hour start |
| `time_end` | TIME | NULLABLE | Happy hour end |
| `usage_limit` | INT | NULLABLE | NULL = unlimited |
| `usage_count` | INT | NOT NULL DEFAULT 0 | Incremented atomically on use |
| `per_customer_limit` | INT | NOT NULL DEFAULT 1 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `deleted_at` | TIMESTAMPTZ | NULLABLE | |

---

### 4.29 `coupons`

Coupon codes that gate an offer.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `offer_id` | UUID | FK offers, NOT NULL | |
| `code` | VARCHAR(50) | NOT NULL | Case-insensitive on lookup |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Constraints:** UNIQUE(`restaurant_id`, `code`)

---

### 4.30 `offer_usages`

Tracks which customer used which offer on which order (for usage limits + abuse prevention).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `offer_id` | UUID | FK offers, NOT NULL | |
| `coupon_id` | UUID | FK coupons, NULLABLE | |
| `order_id` | UUID | FK orders, NOT NULL | |
| `customer_id` | UUID | FK customers, NULLABLE | Null for guest orders |
| `discount_amount` | DECIMAL(10,2) | NOT NULL | Actual discount applied |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Constraints:** UNIQUE(`offer_id`, `order_id`) — one offer per order

---

### 4.31 `upsell_rules`

Restaurant-configured upsell recommendations.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `name` | VARCHAR(255) | NOT NULL | Internal label |
| `trigger_type` | ENUM | NOT NULL | `item_added`, `category_added`, `cart_amount`, `item_count` |
| `trigger_item_id` | UUID | FK menu_items, NULLABLE | For `item_added` |
| `trigger_category_id` | UUID | FK menu_categories, NULLABLE | For `category_added` |
| `trigger_amount` | DECIMAL(10,2) | NULLABLE | For `cart_amount` |
| `trigger_item_count` | INT | NULLABLE | For `item_count` |
| `recommendation_type` | ENUM | NOT NULL | `item`, `category` |
| `recommended_item_id` | UUID | FK menu_items, NULLABLE | |
| `recommended_category_id` | UUID | FK menu_categories, NULLABLE | |
| `message` | TEXT | NOT NULL | Customer-visible message |
| `discount_type` | ENUM | NOT NULL DEFAULT 'none' | `none`, `flat`, `percentage` |
| `discount_value` | DECIMAL(10,2) | NOT NULL DEFAULT 0 | |
| `priority` | INT | NOT NULL DEFAULT 0 | Higher = shown first |
| `max_display_per_session` | INT | NOT NULL DEFAULT 1 | |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | |
| `start_at` | TIMESTAMPTZ | NULLABLE | |
| `end_at` | TIMESTAMPTZ | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

---

### 4.32 `feedback`

Post-order customer ratings.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NOT NULL | |
| `order_id` | UUID | FK orders, NOT NULL | |
| `customer_id` | UUID | FK customers, NULLABLE | |
| `rating` | SMALLINT | NOT NULL CHECK (BETWEEN 1 AND 5) | |
| `comment` | TEXT | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Constraints:** UNIQUE(`order_id`) — one feedback per order

---

### 4.33 `audit_logs`

Immutable platform-wide audit trail.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `restaurant_id` | UUID | FK restaurants, NULLABLE | Null for platform-level actions |
| `user_id` | UUID | FK users, NULLABLE | Null for system actions |
| `action` | VARCHAR(100) | NOT NULL | e.g. "order.status_changed", "menu_item.price_updated" |
| `entity_type` | VARCHAR(100) | NULLABLE | e.g. "order", "menu_item" |
| `entity_id` | UUID | NULLABLE | |
| `old_value` | JSONB | NULLABLE | Before state |
| `new_value` | JSONB | NULLABLE | After state |
| `ip_address` | INET | NULLABLE | |
| `user_agent` | TEXT | NULLABLE | |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

**Indexes:** `idx_audit_logs_restaurant_id`, `idx_audit_logs_user_id`, `idx_audit_logs_action`, `idx_audit_logs_entity_type_id`, `idx_audit_logs_created_at`

**Note:** Audit log rows are never updated or deleted. Retention: 2 years minimum.

---

## 5. Indexing Strategy

### Critical Indexes (High Query Frequency)

```sql
-- Tenant scoping (on every query)
CREATE INDEX idx_menu_items_restaurant_id ON menu_items(restaurant_id);
CREATE INDEX idx_orders_restaurant_id ON orders(restaurant_id);
CREATE INDEX idx_customers_restaurant_id ON customers(restaurant_id);

-- Order filtering (restaurant dashboard)
CREATE INDEX idx_orders_status_restaurant ON orders(restaurant_id, status);
CREATE INDEX idx_orders_created_at_restaurant ON orders(restaurant_id, created_at DESC);

-- QR validation (high frequency)
CREATE UNIQUE INDEX idx_qr_codes_token ON qr_codes(token);
CREATE INDEX idx_qr_codes_is_active ON qr_codes(token, is_active) WHERE is_active = true;

-- Menu loading (customer-facing, cached but DB fallback)
CREATE INDEX idx_menu_items_category_available ON menu_items(category_id, is_available, sort_order);

-- Loyalty ledger
CREATE INDEX idx_loyalty_transactions_account ON loyalty_transactions(loyalty_account_id, created_at DESC);

-- Offer usage limits
CREATE INDEX idx_offer_usages_offer_customer ON offer_usages(offer_id, customer_id);
```

---

## 6. Transaction Boundaries

The following operations must execute in a single database transaction:

| Operation | Tables involved |
|---|---|
| Order creation | `orders`, `order_items`, `order_item_variants`, `order_item_addons`, `payments` |
| Loyalty points earning (post-order) | `loyalty_accounts` (balance update), `loyalty_transactions` (insert) |
| Loyalty points redemption | `loyalty_accounts` (balance deduct), `loyalty_transactions` (insert), `orders` (redemption amount) |
| Coupon redemption | `offer_usages` (insert), `offers` (usage_count increment) |
| QR regeneration | `qr_codes` (revoke old), `qr_codes` (insert new) |
| Payment verification | `payments` (status update), `orders` (if needed) |

---

## 7. Soft Delete Strategy

Tables with `deleted_at`:
- `users` (staff/owners — retain for audit; cannot log in)
- `restaurants` (data retained on plan expiry; not randomly deleted)
- `tables` (order history must remain valid)
- `menu_categories` (order history must remain valid)
- `menu_items` (order history must remain valid; order_items store snapshots)
- `offers` (offer_usages history must remain valid)

**Soft delete policy:**
- Records with `deleted_at IS NOT NULL` are excluded from all application queries
- Foreign key references from historical records (e.g., `order_items.menu_item_id`) remain valid for audit/snapshot purposes
- Soft-deleted items appear in analytics if they have historical orders

---

## 8. Migration Strategy

- All migrations managed via Prisma Migrate
- Migration files are committed to version control
- Never hand-edit migration SQL without Prisma awareness
- Production migrations run via CI/CD pipeline (not ad-hoc manual commands)
- Every migration must be tested on a staging database before production
- Backward-compatible migrations preferred (additive changes before subtractive)
- Rollback strategy: maintain rollback SQL script alongside each migration

---

## 9. Data Retention Policy

| Data type | Retention |
|---|---|
| Orders and payments | Indefinite (financial records) |
| Audit logs | Minimum 2 years |
| Loyalty transactions | Indefinite (financial-like ledger) |
| Soft-deleted restaurants | Retained for 1 year after deletion, then archived |
| Expired/revoked access keys | Retained for 1 year |
| Expired refresh/reset tokens | Purged after 30 days (background job) |

---

## 10. Seed Data

On initial platform setup, seed:

1. One `SUPER_ADMIN` user (via environment variables — not hard-coded)
2. Default `subscription_plans` (at least one Standard plan — prices from environment/config, not source code)
3. Default `restaurant_settings` template

For development/testing, seed:
- 2–3 test restaurants with menus, tables, and test orders
- Test loyalty configs
- Test offers and upsell rules
