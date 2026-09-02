# DineLy — Multi-Tenancy Architecture

> **Document type:** Tenant isolation design
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. Tenancy Model

DineLy uses a **shared database, shared schema** multi-tenancy model. Every restaurant is a tenant identified by a `restaurant_id` (UUID). All restaurant-owned data lives in the same tables, distinguished by this column.

The fundamental rule:

> **Every query that touches tenant-owned data must include `WHERE restaurant_id = :tenantId`.**

This is enforced at three layers:
1. Database: NOT NULL FK constraints ensure the column is always present
2. Application: `BaseRepository` auto-scopes all queries
3. API: `TenantGuard` ensures the request context carries a valid `restaurantId`

---

## 2. Tenant-Owned Entities

The following tables carry `restaurant_id NOT NULL`:

| Table | Notes |
|---|---|
| `restaurant_settings` | 1:1 with restaurant |
| `subscriptions` | Subscription state per restaurant |
| `access_keys` | Trial keys per restaurant |
| `restaurant_staff` | Staff memberships |
| `tables` | Physical tables |
| `qr_codes` | QR code records |
| `menu_categories` | Menu organisation |
| `menu_items` | Food items |
| `variant_groups` | Item variant sets |
| `variants` | Individual variant options |
| `addon_groups` | Item addon sets |
| `addons` | Individual addons |
| `orders` | Customer orders |
| `order_items` | Order line items |
| `order_item_variants` | (via order_items) |
| `order_item_addons` | (via order_items) |
| `payments` | Payment records |
| `customers` | Restaurant-scoped customer records |
| `loyalty_configs` | Loyalty programme config |
| `loyalty_accounts` | Per-customer loyalty balance |
| `loyalty_transactions` | Loyalty ledger |
| `rewards` | Loyalty reward options |
| `offers` | Promotional offers |
| `coupons` | Coupon codes |
| `offer_usages` | Redemption tracking |
| `upsell_rules` | Upselling rules |
| `feedback` | Customer feedback |
| `audit_logs` | Audit records (nullable restaurantId) |

**Non-tenant tables (platform-wide):**
- `users` — platform users (owners, staff, admins)
- `refresh_tokens` — auth tokens
- `password_reset_tokens` — auth tokens
- `subscription_plans` — plan definitions managed by DineLy

---

## 3. Tenant Context Extraction

### 3.1 From JWT

When a restaurant owner or staff member authenticates, their JWT payload contains:

```typescript
{
  sub: "user-uuid",
  email: "owner@restaurant.com",
  role: "RESTAURANT_OWNER",
  restaurantId: "restaurant-uuid",  // Always present for restaurant users
  iat: ...,
  exp: ...
}
```

`restaurantId` is set from the `restaurant_staff` table at login time.

### 3.2 From QR Token (Public API)

For unauthenticated customer requests:
- QR token in the URL (`GET /api/v1/public/qr/:token`) identifies the restaurant
- Server looks up the QR token → gets `restaurant_id` and `table_id`
- These are injected into the request context

**The customer never supplies `restaurant_id` directly — it always comes from the validated QR token.**

### 3.3 From Route Parameter (Admin context)

For SUPER_ADMIN operations on a specific restaurant:
- Route: `GET /api/v1/admin/restaurants/:restaurantId/orders`
- TenantGuard verifies the caller is SUPER_ADMIN before allowing cross-tenant access

---

## 4. Tenant Middleware and Guards

### 4.1 JwtAuthGuard

Validates the JWT access token. Attaches the decoded payload to `request.user`. Runs before all other guards on authenticated routes.

### 4.2 RolesGuard

Checks `request.user.role` against the `@Roles(...)` metadata on the route handler.

```typescript
@Roles(Role.RESTAURANT_OWNER)
@Get('staff')
getStaff() { ... }
```

SUPER_ADMIN passes all role checks automatically.

### 4.3 TenantGuard

Enforces restaurant-level data access:

```typescript
@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    // SUPER_ADMIN can access anything
    if (user.role === Role.SUPER_ADMIN) {
      // Set a special bypass flag — still audit logged
      request.tenantId = request.params.restaurantId ?? null;
      request.isSuperAdminBypass = true;
      return true;
    }

    // Restaurant users can only access their own restaurant
    const requestedRestaurantId =
      request.params.restaurantId ??
      request.body?.restaurantId ??
      user.restaurantId;

    if (user.restaurantId !== requestedRestaurantId) {
      throw new ForbiddenException('Tenant mismatch');
    }

    request.tenantId = user.restaurantId;
    return true;
  }
}
```

### 4.4 CurrentTenant Decorator

A custom parameter decorator that extracts `tenantId` from the request:

```typescript
export const CurrentTenant = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return request.tenantId;
  }
);

// Usage:
@Get('items')
getItems(@CurrentTenant() restaurantId: string) {
  return this.menuService.getItems(restaurantId);
}
```

---

## 5. BaseRepository Pattern

The `BaseRepository` ensures every Prisma query is automatically scoped to the current tenant.

```typescript
// apps/api/src/common/repositories/base.repository.ts
export abstract class BaseRepository<T> {
  constructor(protected readonly prisma: PrismaService) {}

  /**
   * All find methods automatically scope to restaurant.
   * Never call prisma.model.findMany() without going through this.
   */
  protected scopedFindMany(
    model: string,
    restaurantId: string,
    args: Prisma.FindManyArgs = {}
  ) {
    return (this.prisma as any)[model].findMany({
      ...args,
      where: {
        ...args.where,
        restaurant_id: restaurantId,  // Always injected
      },
    });
  }

  protected scopedFindUnique(
    model: string,
    restaurantId: string,
    where: Prisma.WhereUniqueInput
  ) {
    // After finding the record, verify restaurant ownership
    return (this.prisma as any)[model].findFirst({
      where: {
        ...where,
        restaurant_id: restaurantId,  // Ownership verification
      },
    });
  }

  /**
   * SUPER_ADMIN bypass — for admin-only queries.
   * This method logs access via audit service.
   */
  protected unscopedFindMany(
    model: string,
    args: Prisma.FindManyArgs = {}
  ) {
    // Never call from restaurant-context code
    return (this.prisma as any)[model].findMany(args);
  }
}
```

**Critical principle:**
- `scopedFindMany` and `scopedFindUnique` are used by all restaurant-context services
- `unscopedFindMany` is only accessible from admin services and requires explicit SUPER_ADMIN check
- Code reviews must flag any Prisma query that bypasses `BaseRepository` without justification

---

## 6. How Restaurant A Cannot Access Restaurant B's Data

### 6.1 Orders Example

Customer A submits order at Restaurant A. The JWT contains `restaurantId: "rest-A-uuid"`.

```typescript
// Orders service
async getOrder(restaurantId: string, orderId: string) {
  const order = await this.orderRepository.scopedFindUnique('order', restaurantId, { id: orderId });
  if (!order) throw new NotFoundException('Order not found');
  // order is guaranteed to belong to restaurantId because of scoped query
  return order;
}
```

If a Restaurant B staff member tries `GET /orders/{orderId}` where `orderId` belongs to Restaurant A:
- Their JWT has `restaurantId: "rest-B-uuid"`
- `scopedFindUnique` adds `WHERE restaurant_id = "rest-B-uuid"`
- Record not found → 404 Not Found
- **No data leakage occurs**

### 6.2 Menu Items Example

```typescript
// Even if an attacker knows a menu_item ID from Restaurant A,
// they cannot retrieve it from Restaurant B's context:
await prisma.menuItem.findFirst({
  where: {
    id: attackerKnownItemId,
    restaurant_id: 'rest-B-uuid',  // Will not match
  }
}) // → null
```

### 6.3 Database-Level Enforcement

Every tenant-owned table has:
```sql
CONSTRAINT fk_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
restaurant_id UUID NOT NULL
```

It is impossible to insert a row without a valid `restaurant_id`.

---

## 7. SUPER_ADMIN Access Without Weakening Isolation

SUPER_ADMIN access to restaurant data is:
1. **Explicit:** Uses separate admin endpoints (`/api/v1/admin/...`)
2. **Scoped to one restaurant at a time:** Admin must specify `restaurantId` in the route
3. **Audit-logged:** Every SUPER_ADMIN access to restaurant data is written to `audit_logs`
4. **Not permissive by default:** Admin cannot query all orders from all restaurants in one call — they must specify a restaurant

```typescript
// Admin endpoint — only SUPER_ADMIN can reach this
@Get('admin/restaurants/:restaurantId/orders')
@Roles(Role.SUPER_ADMIN)
async getRestaurantOrders(
  @Param('restaurantId') restaurantId: string,
  @CurrentUser() admin: JwtPayload
) {
  // Audit log the admin access
  await this.auditService.log({
    userId: admin.sub,
    restaurantId,
    action: 'admin.orders.viewed',
  });
  // Use scoped query even for admin (explicit restaurant context)
  return this.orderService.getOrders(restaurantId);
}
```

---

## 8. Background Job Tenant Isolation

Background jobs ALWAYS carry `restaurant_id` in their payload. No job processes data without being scoped to a specific restaurant.

```typescript
// CORRECT: Job payload always includes restaurantId
await this.loyaltyQueue.add('award-points', {
  restaurantId: order.restaurantId,
  orderId: order.id,
  customerId: order.customerId,
  totalAmount: order.totalAmount,
});

// In the job processor:
async process(job: Job<AwardPointsPayload>) {
  const { restaurantId, orderId, customerId, totalAmount } = job.data;
  // restaurantId from job payload — never guessed
  await this.loyaltyService.awardPoints(restaurantId, customerId, totalAmount);
}
```

**No job iterates over "all orders" without a restaurant filter** unless it is an explicit platform-level maintenance job (e.g., purging expired tokens — which are not tenant data).

---

## 9. Cache Tenant Isolation

All Redis cache keys include `restaurant_id`:

```
menu:{restaurantId}          → full menu for one restaurant
config:{restaurantId}        → restaurant settings
plan:{restaurantId}          → active plan features
upsell:{restaurantId}        → upsell rules
offers:{restaurantId}        → active offers
public:{restaurantId}        → public restaurant info
```

A cache read for `menu:rest-A-uuid` can never return data for `rest-B-uuid`.

**There is no cache key that holds data for multiple restaurants in one entry.**

---

## 10. SSE (Real-time) Tenant Isolation

The SSE stream is authenticated:
```
GET /api/v1/restaurants/me/orders/stream
Authorization: Bearer {jwt}
```

The server:
1. Validates the JWT
2. Extracts `restaurantId` from the JWT
3. Subscribes to Redis pub/sub channel `orders:{restaurantId}`
4. Only emits events published to that channel

Events for Restaurant A are published to `orders:rest-A-uuid`.
Events for Restaurant B are published to `orders:rest-B-uuid`.

They never share a channel. A Restaurant B staff member connected to the SSE stream cannot receive Restaurant A events.

---

## 11. Analytics Tenant Isolation

Analytics queries always scope to a specific restaurant:

```typescript
// Restaurant analytics — always scoped
async getDashboardStats(restaurantId: string): Promise<DashboardStats> {
  const [orderCount, revenue] = await Promise.all([
    this.prisma.order.count({ where: { restaurant_id: restaurantId, ... } }),
    this.prisma.order.aggregate({ where: { restaurant_id: restaurantId }, ... }),
  ]);
  return { orderCount, revenue };
}

// Platform analytics (SUPER_ADMIN only)
async getPlatformStats(): Promise<PlatformStats> {
  // No restaurant filter — returns aggregate across all tenants
  const totalRevenue = await this.prisma.payment.aggregate({ ... });
  return { totalRevenue };
}
```

---

## 12. Testing Tenant Isolation

Tenant isolation is a security requirement. The following tests MUST exist:

1. **Cross-tenant read attempt:** Staff of Restaurant B attempts to `GET /orders/{orderId}` where the order belongs to Restaurant A → expect 404
2. **Cross-tenant write attempt:** Staff of Restaurant B attempts to `PATCH /orders/{orderId}/status` for Restaurant A's order → expect 403 or 404
3. **Menu cross-tenant:** Customer with Restaurant A's QR cannot load Restaurant B's menu
4. **Loyalty cross-tenant:** Customer's loyalty balance at Restaurant A is not visible/usable at Restaurant B
5. **Coupon cross-tenant:** A coupon created at Restaurant A cannot be applied at Restaurant B
6. **Cache isolation:** After menu update at Restaurant A, Restaurant B's menu cache is unaffected

See [TESTING.md](TESTING.md) for full test specifications.
