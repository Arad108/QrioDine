# DineLy — Product Scope

> **Document type:** Product understanding and scope boundaries
> **Status:** Approved
> **Last updated:** 2026-08-26

---

## 1. What DineLy Is

DineLy is a **multi-tenant SaaS restaurant ordering and operations platform**. It provides restaurants with a digital layer that turns every table into a digital ordering point via QR codes, while also giving restaurant owners and staff the tools to manage their menus, operations, customers, and growth.

DineLy is **not** merely a QR menu generator. It is an end-to-end restaurant technology product covering:
- Customer ordering experience (QR → menu → cart → order → payment → loyalty)
- Restaurant operations (order management, menu management, availability control)
- Business growth tools (upselling, offers, coupons, loyalty, analytics)
- SaaS platform management (subscriptions, trials, onboarding)

---

## 2. Problem Being Solved

| Problem | DineLy Solution |
|---|---|
| Waiters spend significant time taking orders | QR ordering reduces routine order-taking load |
| Menu updates require reprinting physical menus | Digital menus update instantly |
| Customers order unavailable items | Live availability management prevents this |
| Restaurants struggle to increase order value | Rule-based upselling configurations |
| Difficult to build repeat customer relationships | Loyalty points and rewards |
| No visibility into ordering patterns | Restaurant analytics |
| Manual menu communication errors | Digital, customizable menu |

---

## 3. Who Uses DineLy

### Primary Users

| User | Role | Primary Goals |
|---|---|---|
| Restaurant Owner/Admin | Sets up and manages everything | Increase revenue, reduce operational friction, understand customer data |
| Restaurant Staff | Manages daily operations | See and process live orders, toggle item availability |
| Customer (Diner) | Orders food at a restaurant table | Browse menu, customise food, order easily, pay, earn rewards |
| DineLy Super Admin | Manages the SaaS platform | Onboard restaurants, manage subscriptions, monitor platform health |

### Secondary Users (Future)

- Kitchen staff (order ticket display)
- Branch managers (multi-branch visibility)
- Delivery riders (if delivery is added)

---

## 4. Three Application Surfaces

### 4.1 Customer App (`apps/customer`)

**Entry point:** QR code scan at the restaurant table
**Access:** No app download required — mobile web PWA
**Key screens:**
- Menu browse (categories, items with images, dietary tags)
- Item detail (variants, add-ons, customisation instructions)
- Upsell recommendations
- Cart review
- Checkout (coupon, loyalty redemption)
- Payment (Razorpay checkout or pay-at-restaurant)
- Order tracking (status polling)
- Order confirmed / success screen
- Loyalty balance display
- Feedback submission

**Design principle:** Mobile-first, fast, low-friction, restaurant-branded

### 4.2 Restaurant Dashboard (`apps/restaurant`)

**Entry point:** Browser login
**Key screens:**
- Live order board (SSE-powered, real-time updates)
- Order detail view (items, customisations, table, instructions)
- Menu management (categories, items, variants, add-ons, images)
- Availability toggles (instant on/off per item)
- Table management (create, edit, QR generation, download)
- Offers and coupons management
- Upsell rules management
- Loyalty configuration and customer accounts
- Restaurant settings and payment configuration
- Staff management
- Analytics dashboard (today's sales, top items, revenue over time)
- Feedback review

### 4.3 DineLy Admin (`apps/admin`)

**Entry point:** Separate admin portal (admin.dinely.com)
**Key screens:**
- Platform overview (active restaurants, MRR, trials)
- Restaurant management (create, edit, view usage)
- Subscription management (change plan, extend trial, suspend)
- Access key generation and management
- Subscription plan management (create plans, adjust pricing)
- Platform analytics
- Audit log viewer

---

## 5. Core Business Model

| Model | Description |
|---|---|
| Monthly SaaS subscription | Per-restaurant monthly fee (configurable — not hard-coded) |
| One-time setup fee | Optional onboarding fee (configurable) |
| Free trial | Configurable trial period (default 30 days) |
| No per-order commission | DineLy does not take a cut of restaurant revenue |

**Initial pricing concept (not hard-coded):**
- ~₹999/month standard plan
- ~₹1,999 one-time setup (waivable for pilot restaurants)

---

## 6. MVP Scope — Must Have

### Customer Experience
- [x] QR code scan → restaurant and table identification
- [x] Digital menu with categories, items, images, dietary tags
- [x] Live item availability (available / unavailable)
- [x] Item variants (size, portion)
- [x] Item add-ons (paid extras)
- [x] Custom item instructions
- [x] Rule-based upsell recommendations
- [x] Cart with quantity, subtotal, discounts
- [x] Coupon/offer application at checkout
- [x] Loyalty points display and redemption
- [x] Order placement with server-side price validation
- [x] Online payment (Razorpay) and pay-at-restaurant
- [x] Order status tracking
- [x] Post-order feedback (rating + comment)

### Restaurant Operations
- [x] Live order board with SSE real-time updates
- [x] Order status management (Accept → Prepare → Ready → Serve)
- [x] Menu category CRUD
- [x] Menu item CRUD with images
- [x] Variant and add-on management
- [x] Instant availability toggle
- [x] Table management (create, edit, deactivate)
- [x] QR code generation, download, and regeneration
- [x] Offer and coupon creation and management
- [x] Loyalty programme configuration
- [x] Upsell rules configuration
- [x] Staff account management
- [x] Restaurant settings and branding
- [x] Payment configuration (Razorpay setup)
- [x] Analytics dashboard (daily sales, orders, top items)
- [x] Customer feedback view

### Platform (DineLy Admin)
- [x] Restaurant onboarding and creation
- [x] Subscription plan management
- [x] Trial management and access key generation
- [x] Subscription status management
- [x] Platform analytics (MRR, active restaurants, trial counts)
- [x] Audit log viewer

### Infrastructure
- [x] Multi-tenant data isolation
- [x] JWT authentication + refresh tokens
- [x] RBAC (SUPER_ADMIN, RESTAURANT_OWNER, RESTAURANT_STAFF)
- [x] Tenant-scoped API
- [x] Historical price snapshots on orders
- [x] Idempotent order creation
- [x] Server-side price/discount calculation

---

## 7. Post-MVP Scope — Deferred

### AI Features (deferred until proven ROI)
- [ ] LLM-powered customer chatbot
- [ ] AI-generated menu descriptions
- [ ] AI-generated upsell recommendations (ML model)
- [ ] Predictive demand forecasting
- [ ] AI inventory management
- [ ] AI voice ordering

### Product Features
- [ ] Multi-branch restaurant support
- [ ] Delivery ordering (take-out/delivery)
- [ ] Table reservation system
- [ ] Kitchen display system (KDS)
- [ ] Advanced inventory management (item quantity tracking)
- [ ] WhatsApp/SMS notifications (customer order updates)
- [ ] Push notifications (mobile PWA)
- [ ] Advanced analytics (OLAP, custom reports)
- [ ] Customer-facing mobile app (iOS/Android)
- [ ] DineLy Universal Loyalty Programme (cross-restaurant)
- [ ] Multi-currency support
- [ ] GST invoice generation and accounting integration
- [ ] Waiter call button
- [ ] Customer order history across restaurants (platform identity)
- [ ] Gift cards
- [ ] Referral programme

### Platform Features
- [ ] DineLy marketplace / restaurant discovery
- [ ] Automated billing via Razorpay Subscriptions
- [ ] Advanced subscription analytics and churn prediction
- [ ] Bulk restaurant onboarding API
- [ ] White-label options

---

## 8. MVP Completion Criteria

The MVP is complete when a restaurant can:
1. Be onboarded via the DineLy admin panel
2. Configure their menu, tables, and payment settings
3. Have customers scan QR codes and place orders
4. Receive live order notifications on the dashboard
5. Accept, prepare, and serve orders
6. Have customers pay online or at the restaurant
7. Run a loyalty programme and at least one offer/coupon
8. View basic analytics (today's sales, top items)
9. Have the system correctly maintain historical order data
10. Have complete tenant isolation verified by tests

---

## 9. Requirement Traceability Matrix

| Requirement (product-context.md §) | Design document | Module | DB entity | API endpoint | Test |
|---|---|---|---|---|---|
| §1 QR ordering | HLD §3, QR flow | `qr-codes` module | `qr_codes`, `tables` | GET /public/qr/:token | QR token tests |
| §7 Digital menu | HLD §11, MENU | `menu` module | `menu_items`, `menu_categories` | GET /public/menu | Menu tests |
| §11 Variants/addons | DATABASE §14-17, LLD | `menu` module | `variants`, `addons` | Menu item CRUD | Price calculation tests |
| §12 Live availability | DATABASE §13, ORDER-SYSTEM | `menu` module | `menu_items.is_available` | PATCH availability | Availability enforcement tests |
| §14 Rule-based upselling | RULE-ENGINE §2 | `upsell` module | `upsell_rules` | POST upsell/evaluate | Upsell engine tests |
| §15 Order management | ORDER-SYSTEM | `orders` module | `orders`, `order_items` | Orders CRUD, status | State machine tests |
| §16 Table management | DATABASE §10-11 | `tables` module | `tables`, `qr_codes` | Tables CRUD | Table + QR tests |
| §17 QR system | HLD §7, DATABASE §11 | `qr-codes` module | `qr_codes` | QR generate/revoke | QR validation tests |
| §19 Offers/coupons | RULE-ENGINE §3-4 | `offers` module | `offers`, `coupons` | Offers/coupons CRUD | Coupon validation tests |
| §20 Loyalty | LOYALTY | `loyalty` module | `loyalty_accounts`, `loyalty_transactions` | Loyalty CRUD | Loyalty earn/redeem tests |
| §23 Payments | PAYMENTS | `payments` module | `payments` | Payment verify, webhook | Payment verification tests |
| §27 Trial management | DATABASE §8-9 | `subscriptions` module | `subscriptions`, `access_keys` | Admin subscription | Subscription enforcement tests |
| §28 Subscription plans | DATABASE §7 | `subscriptions` module | `subscription_plans` | Admin plans CRUD | Feature gate tests |
| §30 User roles | AUTH | `auth`, `users` modules | `users`, `restaurant_staff` | Auth endpoints | Permission matrix tests |
| §31 Security | SECURITY | All modules | `audit_logs` | All endpoints | Tenant isolation tests |
| §33 Analytics | LLD §3.10 | `analytics` module | Queries on `orders`, `payments` | Analytics endpoints | Analytics tests |
| §5 Multi-tenancy | MULTI-TENANCY | TenantGuard, BaseRepo | All tenant tables | All endpoints | Tenant isolation tests |
