# Restaurant management: what is built

State of December 2026. The older design documents (API, DATABASE, ORDER-SYSTEM, PAYMENTS, LOYALTY, TASKS and others) describe the full plan. Where they differ from this page, this page and the code are right.

## The four apps

| App | Who uses it | What it does |
|---|---|---|
| `apps/customer` (3100) | Guests, by scanning a table | Opening, menu, choices and extras, offer codes, ordering, order progress, online payment, rating |
| `apps/restaurant` (3101) | Owner and staff | Live orders, taking orders at the table, kitchen, history, tables and QR printing, menu and photos, offers, guests and points, reports, feedback, staff, settings |
| `apps/admin` (3102) | You, the platform | Restaurants, owners, plans, subscriptions, access keys, activity |
| `apps/api` (3103) | The other three | All rules and data |

Screens shared by the two dashboards (sign-in, forms, tables, dialogs) are in `packages/ui/portal`, imported as `@qriodine/ui/portal`.

## Who may do what

| | Staff | Owner | Platform admin |
|---|---|---|---|
| See and move orders, take payment, use a guest's reward | ✓ | ✓ | ✓ |
| Take an order for a table | ✓ | ✓ | ✓ |
| Mark a dish sold out, see tables and QR codes | ✓ | ✓ | ✓ |
| Reject a new order | ✓ | ✓ | ✓ |
| Cancel an accepted order, refund | | ✓ | ✓ |
| Change menu, tables, offers, rewards, staff, settings; see reports | | ✓ | ✓ |
| Create restaurants, plans and access keys; suspend | | | ✓ |

The API enforces this: `RestaurantAccess()` allows staff, `OwnerAccess()` makes a whole controller owner-only, `OwnerOnly()` a single route. The restaurant always comes from the signed-in account, never from the request. A platform admin names one with the `x-restaurant-id` header, and each such access is logged. One sign-in belongs to one restaurant.

## Orders

`NEW → ACCEPTED → PREPARING → READY → SERVED`, or `REJECTED` / `CANCELLED` with a reason the guest sees.

- Staff can order for a guest who cannot or does not want to scan: **Take order** in the dashboard. It uses the same menu, prices and offers, goes straight to the kitchen as `ACCEPTED`, and shows who took it. It works for tables without a QR code and when guest ordering is off, and never insists on a phone number. Guests and staff both go through `OrderPlacementService`.
- The browser sends dishes, choices and quantities, never prices. `PricingService` works out every amount from the database.
- The guest sends the total they agreed to. If it has changed, the order is refused and they see the new total first.
- Each order carries a key made by the phone. If the connection drops, sending it again returns the first order instead of making a second one.
- Names and prices are copied into the order, so later menu changes do not alter old bills.
- Order numbers (`ORD-20261215-0001`) start again each day in each restaurant, in its own time zone.
- The dashboard gets new orders through a live stream (`orders/stream`) and also reloads every 30 seconds in case the connection drops. Guests' phones ask every 8 seconds.

## Money

- Every order starts as "pay at the restaurant". Staff record cash, UPI or card.
- Online payment appears to guests once an owner saves their own Razorpay keys and the plan allows it. Money goes straight to the restaurant. The secret is stored encrypted with `ENCRYPTION_KEY`.
- An order counts as paid only after the API has asked Razorpay itself. There is no webhook: the API asks when the guest finishes, and staff can press "Check online payment".
- Plans are paid outside the system. After payment, make an access key in the admin panel and the owner enters it in Settings. Nothing is switched off automatically when a trial or paid period ends; the overview lists them and you decide. Suspended, expired and cancelled restaurants cannot serve guests.

## Offers and points

- One offer per order. A typed code wins; otherwise the best automatic offer applies.
- Guests earn points on paid orders when they leave a phone number. Phone numbers are not verified, so only staff can spend points, from the order screen.

## Photos

Photos are stored in PostgreSQL (`media_assets`) and served at `/api/v1/public/media/:id`, so a new server needs no storage account. [ADR-006](adr/ADR-006-storage.md) planned object storage; switching means changing `MediaService` only. Photos from the very first local import are still files in `apps/customer/public/media`; importing again moves them to the database.

## Endpoints

All under `/api/v1`. Replies are `{ success, data }` or `{ success, error: { code, message, details } }`.

| Area | Routes |
|---|---|
| Guest | `public/qr/:token`, `…/menu`, `…/quote`, `…/orders`; `public/orders/:id`, `…/feedback`, `…/pay`, `…/pay/check`; `public/media/:id` |
| Sign-in | `auth/login`, `refresh`, `logout`, `me`, `forgot-password`, `reset-password`, `change-password` |
| Restaurant | `restaurants/me`, then `settings`, `tables` (with `tables/:id/quote` and `tables/:id/orders` for staff), `menu`, `media`, `orders`, `feedback`, `offers`, `loyalty`, `customers`, `reports`, `staff`, `subscription` |
| Platform | `admin/overview`, `restaurants`, `plans`, `access-keys`, `activity` |

Each module's `*.controller.ts` and `*.dto.ts` are the exact reference.

## Not built

- Suggestions such as "add a drink?" (the `upsell_rules` table exists, unused).
- One sign-in for several restaurants or branches.
- Charging restaurants for plans automatically.
- Text messages, and checking guests' phone numbers.
