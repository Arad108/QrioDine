# DineLy — Low Level Design (LLD)

> **Document type:** Module design, service interfaces, and implementation patterns
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. NestJS Application Structure

```
apps/api/src/
├── app.module.ts                    # Root module — imports all domain modules
├── main.ts                          # Bootstrap: Fastify/Express, global pipes, CORS, Helmet
├── config/
│   ├── app.config.ts                # App-level config (port, env)
│   ├── database.config.ts           # Prisma connection
│   ├── redis.config.ts              # Redis connection
│   ├── jwt.config.ts                # JWT secrets, expiry
│   ├── storage.config.ts            # R2/S3 credentials
│   ├── razorpay.config.ts           # Razorpay keys
│   └── email.config.ts              # Resend/SES config
├── database/
│   ├── prisma.service.ts            # PrismaClient singleton
│   └── base.repository.ts           # Tenant-scoped base repository
├── common/
│   ├── decorators/
│   │   ├── current-user.decorator.ts
│   │   ├── current-tenant.decorator.ts
│   │   └── roles.decorator.ts
│   ├── filters/
│   │   ├── global-exception.filter.ts
│   │   └── prisma-exception.filter.ts
│   ├── guards/
│   │   ├── jwt-auth.guard.ts
│   │   ├── roles.guard.ts
│   │   └── tenant.guard.ts
│   ├── interceptors/
│   │   ├── transform.interceptor.ts   # Wrap responses in { data, meta }
│   │   └── audit.interceptor.ts       # Auto-log mutations
│   ├── middleware/
│   │   └── request-logger.middleware.ts
│   ├── pipes/
│   │   └── validation.pipe.ts         # class-validator global pipe
│   └── utils/
│       ├── pagination.util.ts
│       ├── hash.util.ts               # bcrypt, SHA-256 helpers
│       ├── token.util.ts              # JWT sign/verify
│       └── slug.util.ts
└── modules/
    ├── auth/
    ├── users/
    ├── restaurants/
    ├── tables/
    ├── qr-codes/
    ├── menu/
    ├── orders/
    ├── payments/
    ├── customers/
    ├── loyalty/
    ├── offers/
    ├── upsell/
    ├── analytics/
    ├── subscriptions/
    ├── access-keys/
    ├── notifications/
    ├── feedback/
    ├── audit/
    └── admin/
```

---

## 2. Common Patterns

### 2.1 Standard Response Envelope

All API responses are wrapped:

```typescript
// Success
{
  "success": true,
  "data": { ... },
  "meta": {          // Optional — pagination, counts
    "total": 150,
    "page": 1,
    "limit": 20
  }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [
      { "field": "email", "message": "Must be a valid email" }
    ]
  }
}
```

### 2.2 Pagination DTO

```typescript
export class PaginationDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
```

### 2.3 Base Repository

```typescript
// apps/api/src/database/base.repository.ts
export abstract class BaseRepository {
  constructor(protected readonly prisma: PrismaService) {}

  protected buildTenantWhere<T extends object>(
    restaurantId: string,
    additionalWhere?: T
  ): T & { restaurant_id: string } {
    return { ...additionalWhere, restaurant_id: restaurantId } as T & { restaurant_id: string };
  }
}
```

### 2.4 Audit Service Interface

```typescript
interface AuditEntry {
  restaurantId?: string;
  userId?: string;
  action: string;                  // e.g., 'menu_item.price_updated'
  entityType?: string;
  entityId?: string;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

interface IAuditService {
  log(entry: AuditEntry): Promise<void>;
}
```

---

## 3. Module Designs

### 3.1 Auth Module

**Location:** `modules/auth/`

**Files:**
```
auth.module.ts
auth.controller.ts     # POST login, refresh, logout, forgot-password, reset-password
auth.service.ts        # Business logic
auth.dto.ts            # LoginDto, RefreshDto, ForgotPasswordDto, ResetPasswordDto
strategies/
  jwt.strategy.ts      # Passport JWT strategy
  local.strategy.ts    # Passport local strategy (email/password)
```

**AuthService interface:**
```typescript
interface IAuthService {
  login(email: string, password: string): Promise<{ accessToken: string; user: UserDto }>;
  refresh(refreshToken: string): Promise<{ accessToken: string }>;
  logout(userId: string, refreshToken: string): Promise<void>;
  forgotPassword(email: string): Promise<void>;
  resetPassword(token: string, newPassword: string): Promise<void>;
  validateUser(email: string, password: string): Promise<User | null>;
}
```

---

### 3.2 Restaurants Module

**Location:** `modules/restaurants/`

**Files:**
```
restaurants.module.ts
restaurants.controller.ts     # PATCH /me, GET /me, GET /me/settings, PATCH /me/settings
restaurants.service.ts
restaurant-settings.service.ts
restaurants.repository.ts
restaurant-settings.repository.ts
dto/
  update-restaurant.dto.ts
  update-settings.dto.ts
  restaurant.dto.ts
```

**RestaurantsService interface:**
```typescript
interface IRestaurantsService {
  findById(restaurantId: string): Promise<Restaurant>;
  update(restaurantId: string, dto: UpdateRestaurantDto): Promise<Restaurant>;
  getSettings(restaurantId: string): Promise<RestaurantSettings>;
  updateSettings(restaurantId: string, dto: UpdateSettingsDto): Promise<RestaurantSettings>;
  getEffectiveFeatures(restaurantId: string): Promise<PlanFeatures>;
  getDashboardSummary(restaurantId: string): Promise<DashboardSummary>;
}
```

---

### 3.3 Menu Module

**Location:** `modules/menu/`

**Sub-modules:**
```
menu/
├── menu.module.ts
├── categories/
│   ├── categories.controller.ts
│   ├── categories.service.ts
│   ├── categories.repository.ts
│   └── dto/
├── items/
│   ├── items.controller.ts
│   ├── items.service.ts
│   ├── items.repository.ts
│   └── dto/
├── variants/
│   ├── variants.controller.ts
│   ├── variants.service.ts
│   ├── variants.repository.ts
│   └── dto/
└── public/
    ├── public-menu.controller.ts   # Unauthenticated customer-facing
    └── public-menu.service.ts
```

**MenuItemsService interface:**
```typescript
interface IMenuItemsService {
  findAll(restaurantId: string, filters?: MenuItemFilters): Promise<MenuItem[]>;
  findById(restaurantId: string, id: string): Promise<MenuItem>;
  create(restaurantId: string, dto: CreateMenuItemDto): Promise<MenuItem>;
  update(restaurantId: string, id: string, dto: UpdateMenuItemDto): Promise<MenuItem>;
  delete(restaurantId: string, id: string): Promise<void>;
  toggleAvailability(restaurantId: string, id: string, isAvailable: boolean): Promise<MenuItem>;
  getFullMenu(restaurantId: string): Promise<FullMenuDto>;  // Categories + items + variants + addons
}
```

**Critical:** `getFullMenu()` checks cache first. On cache miss, builds the full menu tree and caches it.

---

### 3.4 Orders Module

**Location:** `modules/orders/`

```
orders/
├── orders.module.ts
├── orders.controller.ts         # Restaurant-side: list, detail, status update
├── orders.service.ts
├── orders.repository.ts
├── order-validation.service.ts  # Server-side cart validation and price calculation
├── order-number.service.ts      # Generates ORD-YYYYMMDD-NNNN
├── order-state-machine.ts       # Valid transitions
├── order-sse.service.ts         # SSE event publishing
├── public/
│   ├── public-orders.controller.ts  # Customer-facing: create order, status check
│   └── public-orders.service.ts
└── dto/
    ├── create-order.dto.ts
    ├── update-order-status.dto.ts
    ├── order.dto.ts
    └── cart-item.dto.ts
```

**OrderValidationService interface:**
```typescript
interface IOrderValidationService {
  validateAndCalculate(
    restaurantId: string,
    tableId: string,
    qrCodeToken: string,
    items: CartItemDto[],
    couponCode?: string,
    loyaltyPointsToRedeem?: number
  ): Promise<OrderCalculationResult>;
}

interface OrderCalculationResult {
  validatedItems: ValidatedOrderItem[];
  subtotalAmount: number;
  discountAmount: number;
  couponDiscountAmount: number;
  loyaltyRedemptionAmount: number;
  taxAmount: number;
  totalAmount: number;
  appliedCoupon?: Coupon;
  loyaltyPointsEarned: number;
  errors: ValidationError[];
}
```

**OrderStateMachine:**
```typescript
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['NEW', 'CANCELLED'],
  NEW: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],        // Terminal
  CANCELLED: [],     // Terminal
  REJECTED: [],      // Terminal
};

function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
```

---

### 3.5 Payments Module

**Location:** `modules/payments/`

```
payments/
├── payments.module.ts
├── payments.controller.ts         # create-order, verify, webhook
├── payments.service.ts
├── payments.repository.ts
├── adapters/
│   ├── payment-adapter.interface.ts
│   └── razorpay.adapter.ts
└── dto/
    ├── create-payment-order.dto.ts
    ├── verify-payment.dto.ts
    └── payment.dto.ts
```

**IPaymentAdapter:**
```typescript
interface IPaymentAdapter {
  createOrder(params: {
    amount: number;  // In paise (smallest currency unit)
    currency: string;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<{ id: string; amount: number; currency: string }>;

  verifySignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
    keySecret: string;
  }): boolean;

  parseWebhookEvent(payload: Buffer, signature: string, webhookSecret: string): WebhookEvent;

  initiateRefund(params: {
    paymentId: string;
    amount?: number;
    notes?: Record<string, string>;
  }): Promise<RefundResult>;
}
```

---

### 3.6 Loyalty Module

**Location:** `modules/loyalty/`

```
loyalty/
├── loyalty.module.ts
├── loyalty-config.controller.ts   # CRUD for loyalty config
├── rewards.controller.ts          # CRUD for rewards
├── loyalty-accounts.controller.ts # View customer accounts
├── loyalty.service.ts             # Core earn/redeem logic
├── loyalty-config.repository.ts
├── loyalty-accounts.repository.ts
├── loyalty-transactions.repository.ts
└── dto/
```

**LoyaltyService interface:**
```typescript
interface ILoyaltyService {
  getConfig(restaurantId: string): Promise<LoyaltyConfig | null>;
  updateConfig(restaurantId: string, dto: UpdateLoyaltyConfigDto): Promise<LoyaltyConfig>;
  getOrCreateAccount(restaurantId: string, customerId: string): Promise<LoyaltyAccount>;
  calculatePointsToEarn(restaurantId: string, orderTotal: number): Promise<number>;
  awardPoints(restaurantId: string, orderId: string, customerId: string, points: number): Promise<LoyaltyTransaction>;
  validateRedemption(restaurantId: string, customerId: string, pointsToRedeem: number): Promise<RedemptionValidation>;
  redeemPoints(restaurantId: string, orderId: string, customerId: string, points: number): Promise<LoyaltyTransaction>;
  getBalance(restaurantId: string, customerId: string): Promise<number>;
  getTransactionHistory(restaurantId: string, customerId: string, pagination: PaginationDto): Promise<LoyaltyTransaction[]>;
}
```

---

### 3.7 Offers Module

**Location:** `modules/offers/`

```
offers/
├── offers.module.ts
├── offers.controller.ts           # CRUD for offers
├── coupons.controller.ts          # CRUD for coupons
├── offers.service.ts
├── offer-validation.service.ts    # Validate and calculate discounts
├── offers.repository.ts
├── coupons.repository.ts
├── offer-usages.repository.ts
└── dto/
```

**OfferValidationService interface:**
```typescript
interface IOfferValidationService {
  validateCoupon(
    restaurantId: string,
    couponCode: string,
    cartTotal: number,
    customerId?: string,
    items?: CartItemDto[]
  ): Promise<OfferValidationResult>;

  validateAutoOffers(
    restaurantId: string,
    cartTotal: number,
    customerId?: string,
    items?: CartItemDto[]
  ): Promise<OfferValidationResult[]>;

  calculateDiscount(
    offer: Offer,
    cartTotal: number,
    items?: CartItemDto[]
  ): number;
}
```

---

### 3.8 Upsell Module

**Location:** `modules/upsell/`

```
upsell/
├── upsell.module.ts
├── upsell-rules.controller.ts     # CRUD for rules
├── upsell.service.ts
├── upsell-engine.service.ts       # Rule evaluation
├── upsell-rules.repository.ts
└── dto/
```

**UpsellEngineService interface:**
```typescript
interface IUpsellEngineService {
  evaluate(
    restaurantId: string,
    cartItems: CartItemDto[],
    cartTotal: number
  ): Promise<UpsellRecommendation[]>;
}

interface UpsellRecommendation {
  ruleId: string;
  message: string;
  recommendedItem?: MenuItem;
  recommendedCategory?: MenuCategory;
  discountType: 'none' | 'flat' | 'percentage';
  discountValue: number;
  priority: number;
}
```

---

### 3.9 Subscriptions Module

**Location:** `modules/subscriptions/`

```
subscriptions/
├── subscriptions.module.ts
├── subscriptions.controller.ts    # GET current subscription, view plan
├── subscriptions.service.ts
├── subscription-enforcement.service.ts  # Feature gate checks
├── subscriptions.repository.ts
└── dto/
```

**SubscriptionEnforcementService:**
```typescript
interface ISubscriptionEnforcementService {
  getFeatures(restaurantId: string): Promise<PlanFeatures>;
  isFeatureEnabled(restaurantId: string, feature: PlanFeature): Promise<boolean>;
  checkResourceLimit(restaurantId: string, resource: 'tables' | 'staff' | 'menu_items'): Promise<ResourceLimitCheck>;
  getSubscriptionStatus(restaurantId: string): Promise<SubscriptionStatus>;
}

interface PlanFeatures {
  loyaltyEnabled: boolean;
  upsellEnabled: boolean;
  couponsEnabled: boolean;
  onlinePaymentEnabled: boolean;
  maxTables: number;
  maxStaff: number;
  maxMenuItems: number;
  analyticsLevel: 'basic' | 'advanced';
}
```

---

### 3.10 Admin Module

**Location:** `modules/admin/`

```
admin/
├── admin.module.ts
├── admin-restaurants.controller.ts
├── admin-subscriptions.controller.ts
├── admin-plans.controller.ts
├── admin-access-keys.controller.ts
├── admin-analytics.controller.ts
├── admin-audit.controller.ts
├── admin.service.ts
└── dto/
```

All admin routes are decorated with `@Roles(Role.SUPER_ADMIN)` and `@UseGuards(JwtAuthGuard, RolesGuard)`.

---

### 3.11 Notifications Module

**Location:** `modules/notifications/`

```
notifications/
├── notifications.module.ts
├── notifications.service.ts
├── email-templates/
│   ├── welcome.template.ts
│   ├── trial-expiry.template.ts
│   ├── new-order.template.ts
│   └── password-reset.template.ts
├── adapters/
│   ├── email-adapter.interface.ts
│   └── resend.adapter.ts
└── jobs/
    └── notification.processor.ts    # BullMQ job handler
```

---

## 4. DTOs and Validation

All DTOs use `class-validator` + `class-transformer` decorators. The global `ValidationPipe` with `whitelist: true, forbidNonWhitelisted: true` ensures only declared properties are accepted.

### Example: Create Menu Item DTO

```typescript
export class CreateMenuItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  base_price: number;

  @IsOptional()
  @IsUrl()
  image_url?: string;

  @IsEnum(DietaryType)
  dietary_type: DietaryType;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dietary_tags?: string[];

  @IsBoolean()
  is_available: boolean;

  @IsBoolean()
  is_featured: boolean;

  @IsUUID()
  category_id: string;

  // restaurant_id is NEVER accepted from the client — comes from JWT
}
```

### Example: Create Order DTO

```typescript
export class CreateOrderDto {
  @IsUUID()
  table_id: string;            // Validated against restaurant's tables

  @IsString()
  @IsNotEmpty()
  qr_token: string;            // The QR token from the URL

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  @ArrayMinSize(1)
  items: CartItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  special_instructions?: string;

  @IsOptional()
  @IsString()
  coupon_code?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  loyalty_points_to_redeem?: number;

  @IsOptional()
  @IsString()
  customer_phone?: string;     // For loyalty account creation

  @IsUUID()
  idempotency_key: string;     // Client-generated UUID

  // NEVER accept: restaurant_id, price, discount, tax, total
}

export class CartItemDto {
  @IsUUID()
  menu_item_id: string;

  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;

  @IsOptional()
  @IsUUID()
  variant_id?: string;

  @IsOptional()
  @IsArray()
  @IsUUID({ each: true })
  addon_ids?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(250)
  special_instructions?: string;
}
```

---

## 5. Error Handling

### 5.1 Error Codes

```typescript
export enum ErrorCode {
  // Validation
  VALIDATION_ERROR = 'VALIDATION_ERROR',

  // Auth
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  TOKEN_INVALID = 'TOKEN_INVALID',
  ACCOUNT_INACTIVE = 'ACCOUNT_INACTIVE',

  // Authorization
  FORBIDDEN = 'FORBIDDEN',
  TENANT_MISMATCH = 'TENANT_MISMATCH',
  FEATURE_NOT_AVAILABLE = 'FEATURE_NOT_AVAILABLE',
  PLAN_LIMIT_REACHED = 'PLAN_LIMIT_REACHED',
  SUBSCRIPTION_EXPIRED = 'SUBSCRIPTION_EXPIRED',

  // Not Found
  NOT_FOUND = 'NOT_FOUND',
  QR_INVALID = 'QR_INVALID',
  QR_REVOKED = 'QR_REVOKED',
  TABLE_INACTIVE = 'TABLE_INACTIVE',
  RESTAURANT_INACTIVE = 'RESTAURANT_INACTIVE',

  // Business Logic
  ITEM_UNAVAILABLE = 'ITEM_UNAVAILABLE',
  COUPON_INVALID = 'COUPON_INVALID',
  COUPON_EXPIRED = 'COUPON_EXPIRED',
  COUPON_USAGE_LIMIT_REACHED = 'COUPON_USAGE_LIMIT_REACHED',
  COUPON_NOT_ELIGIBLE = 'COUPON_NOT_ELIGIBLE',
  INSUFFICIENT_LOYALTY_POINTS = 'INSUFFICIENT_LOYALTY_POINTS',
  ORDER_DUPLICATE = 'ORDER_DUPLICATE',
  INVALID_ORDER_STATUS_TRANSITION = 'INVALID_ORDER_STATUS_TRANSITION',
  ORDER_ALREADY_PAID = 'ORDER_ALREADY_PAID',

  // Payments
  PAYMENT_VERIFICATION_FAILED = 'PAYMENT_VERIFICATION_FAILED',
  PAYMENT_AMOUNT_MISMATCH = 'PAYMENT_AMOUNT_MISMATCH',

  // Conflicts
  DUPLICATE_ENTRY = 'DUPLICATE_ENTRY',

  // Server
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
}
```

### 5.2 GlobalExceptionFilter

All unhandled exceptions pass through a global NestJS exception filter that:
1. Logs the error with Pino (structured JSON)
2. Reports unexpected errors to Sentry
3. Returns a standardised error response envelope
4. Never exposes internal stack traces in production

---

## 6. Events (Internal)

Domain events are published within the NestJS event bus for loose coupling between modules:

```typescript
// events/order.events.ts
export class OrderCreatedEvent {
  constructor(
    public readonly restaurantId: string,
    public readonly orderId: string,
    public readonly customerId: string | null,
    public readonly orderTotal: number,
    public readonly loyaltyPointsToAward: number
  ) {}
}

export class OrderStatusChangedEvent {
  constructor(
    public readonly restaurantId: string,
    public readonly orderId: string,
    public readonly previousStatus: OrderStatus,
    public readonly newStatus: OrderStatus
  ) {}
}

export class PaymentSucceededEvent {
  constructor(
    public readonly restaurantId: string,
    public readonly orderId: string,
    public readonly paymentId: string
  ) {}
}
```

**Event subscribers:**
- `OrderCreatedEvent` → `LoyaltyModule` (award points), `NotificationsModule` (send email/push)
- `OrderStatusChangedEvent` → `OrderSseService` (push to restaurant dashboard), `NotificationsModule`
- `PaymentSucceededEvent` → `OrdersModule` (confirm order), `LoyaltyModule` (award points)

---

## 7. Shared Packages

### packages/types

```typescript
// Shared enums and types used across frontend and backend
export enum OrderStatus {
  PENDING = 'PENDING',
  NEW = 'NEW',
  ACCEPTED = 'ACCEPTED',
  PREPARING = 'PREPARING',
  READY = 'READY',
  SERVED = 'SERVED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum PaymentStatus { ... }
export enum UserRole { ... }
export enum DietaryType { ... }
export enum SubscriptionStatus { ... }
```

### packages/validators

Shared Zod schemas (usable on both frontend forms and backend validation):

```typescript
export const createMenuItemSchema = z.object({
  name: z.string().min(1).max(255),
  base_price: z.number().min(0).multipleOf(0.01),
  // ...
});
```

### packages/ui

Shared Radix UI + Tailwind components used across all three Next.js apps.
