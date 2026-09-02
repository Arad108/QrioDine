# DineLy — Product Context

> **Purpose:** This document is the product-level source of truth for DineLy before engineering architecture and implementation.
>
> **Scope:** Product vision, business model, users, workflows, functional requirements, MVP boundaries, and future direction.
>
> **Important:** This document describes what DineLy should do. It does not prescribe the final technical implementation. Engineering decisions belong in the `docs/` architecture documents.

---

## 1. Product Overview

DineLy is a restaurant technology/software platform that provides restaurants with a digital layer for table ordering and restaurant operations.

DineLy is **not simply a QR-code generator or digital menu**.

The core product provides:

- Table-based QR ordering
- Digital restaurant menus
- Live item availability
- Food customization
- Item-level instructions
- Cart and ordering
- Restaurant-side order management
- Table management
- Menu and price management
- Combos and add-ons
- Rule-based upselling
- Promotions and coupons
- Loyalty points
- Rewards
- Customer order history
- Customer feedback
- Restaurant analytics
- Restaurant/customer management

The QR code is the entry point into the system.

The long-term goal is to operate DineLy as a SaaS platform that restaurants subscribe to monthly.

---

## 2. Product Vision

Turn every restaurant table into a simple digital ordering point.

A customer scans a QR code, explores the restaurant's menu, customizes food, places an order, can earn rewards, and can receive useful restaurant-configured recommendations.

Restaurants manage:

- Menus
- Tables
- QR codes
- Availability
- Orders
- Offers
- Loyalty
- Customers
- Analytics
- Restaurant settings

The product should help restaurants:

- Reduce routine order-taking workload
- Make menu changes instantly
- Reduce problems caused by unavailable items
- Improve ordering and customization
- Increase average order value
- Build repeat-customer relationships
- Understand ordering data

---

## 3. Business Model

DineLy is intended to operate as a multi-tenant SaaS platform.

Initial pricing concept:

- Approximately ₹999/month per restaurant as the standard subscription
- Approximately ₹1,999 one-time setup/onboarding fee
- Initial/pilot restaurants may receive setup fee waiver
- A 30-day free trial may be provided
- No per-order commission is planned initially

These prices are **not final** and must not be hard-coded.

Pricing and plan configuration should be manageable by DineLy administrators.

---

# 4. Product Surfaces

DineLy has three major application surfaces.

## 4.1 Customer / Consumer Side

The customer interface is normally entered by scanning a table QR code.

The customer should not need to download a mobile application.

The experience should be:

- Mobile-first
- Responsive
- Fast
- Low-friction
- Restaurant-branded

The QR scan identifies the restaurant and table context.

---

## 4.2 Restaurant / Client Side

Every restaurant receives its own secure dashboard.

Restaurant users can manage restaurant-specific:

- Menu
- Categories
- Items
- Modifiers
- Add-ons
- Variants
- Tables
- QR codes
- Orders
- Availability
- Offers
- Coupons
- Loyalty
- Customers
- Feedback
- Analytics
- Restaurant settings
- Staff/accounts

A restaurant must only be able to access its own tenant data.

---

## 4.3 DineLy Admin Side

DineLy has an internal administration system separate from restaurant dashboards.

DineLy administrators can manage the overall platform, including:

- Restaurants
- Restaurant accounts
- Trials
- Subscriptions
- Plans
- Payments
- Setup/onboarding
- Usage
- QR systems
- Support
- System settings
- Audit logs

DineLy admins have platform-wide visibility and control according to their permissions.

---

# 5. Multi-Tenant SaaS Model

Each restaurant is a separate tenant.

The architecture must support many restaurants from the same platform.

Adding restaurant #2, #10, #100, or #1,000 should not require creating a separate application manually.

Every restaurant-owned entity must belong to the correct restaurant/tenant.

Examples include:

- Users/restaurant memberships
- Tables
- QR codes
- Menu categories
- Menu items
- Modifiers
- Add-ons
- Orders
- Order items
- Customers/restaurant relationships
- Coupons
- Offers
- Loyalty accounts
- Rewards
- Feedback
- Analytics
- Restaurant settings

Restaurant A must never be able to access Restaurant B's:

- Orders
- Customers
- Menu
- Tables
- Loyalty
- Analytics
- Offers
- Settings

Tenant isolation must be enforced on the backend, not merely by hiding information in the frontend.

---

# 6. Customer Ordering Flow

Expected customer flow:

1. Customer scans the table QR.
2. DineLy identifies the restaurant and table.
3. Restaurant-branded digital menu opens.
4. Customer browses categories.
5. Customer sees available/unavailable items.
6. Customer opens a food item.
7. Customer sees item details.
8. Customer selects variants/modifiers/add-ons where available.
9. Customer enters item-specific instructions if needed.
10. Rule-based upsell recommendations may appear.
11. Customer reviews the cart.
12. Customer submits the order.
13. Restaurant receives the live order.
14. Restaurant processes the order.
15. Customer can see order status where supported.
16. Customer pays online or through the restaurant's configured payment workflow.
17. Customer can earn loyalty points if enabled.
18. Customer can provide feedback after the order.

---

# 7. Digital Restaurant Menu

Each restaurant has its own digital menu.

Restaurant administrators can configure:

- Categories
- Items
- Item descriptions
- Item images
- Prices
- Variants
- Add-ons
- Dietary tags
- Availability
- Special items
- Featured items
- Today's specials

The menu is dynamic.

If a restaurant changes a price, customers should see the new price without requiring a new QR code.

If a dish becomes unavailable, restaurant staff can disable it and customers should immediately stop being able to order it.

---

# 8. Menu Categories

Restaurants can:

- Create categories
- Rename categories
- Delete/deactivate categories
- Reorder categories

Examples may include:

- Starters
- Main Course
- Pizza
- Burgers
- Desserts
- Beverages

The final category structure should remain restaurant-configurable.

---

# 9. Menu Items

Restaurants can:

- Create items
- Edit items
- Delete/deactivate items
- Change prices
- Upload/change images
- Change descriptions
- Mark vegetarian/non-vegetarian
- Add dietary tags
- Add modifiers
- Add add-ons
- Mark available/unavailable
- Mark featured
- Mark as today's special

---

# 10. Item Customization

Restaurants can define customization options.

Examples:

- Less spicy
- No onions
- No garlic
- Extra cheese
- Less sugar
- Sauce on the side
- Extra toppings
- Different portion size

Customers can also enter item-specific custom instructions.

Examples:

- "Less spicy"
- "No onions"
- "Extra cheese"
- "Sauce on the side"
- "Do not add coriander"

Instructions must appear with the relevant item in the restaurant order-management interface.

---

# 11. Variants and Add-ons

Restaurants can define variants.

Examples:

- Small
- Medium
- Large
- Half
- Full

Restaurants can define paid add-ons.

Examples:

- Extra cheese +₹30
- Extra sauce +₹10
- Add drink +₹50
- Add fries +₹60

The final customer price must correctly reflect:

- Base item
- Variant price difference
- Add-ons
- Quantity
- Applicable discounts

---

# 12. Live Availability

Restaurant staff need a simple availability control.

Example:

- Paneer Butter Masala — AVAILABLE
- Chicken Biryani — UNAVAILABLE

When an item becomes unavailable:

- Customers should no longer be able to order it.
- The item may disappear or be shown as unavailable.
- Existing orders should not be incorrectly modified.

Availability must be enforced by the backend.

Frontend hiding alone is not sufficient.

---

# 13. Cart

The customer cart should contain:

- Restaurant
- Table context
- Items
- Quantity
- Item customization
- Item notes
- Variants
- Add-ons
- Subtotal
- Discounts
- Final amount

Customers should be able to modify the cart before placing the order.

The final order must remain associated with the correct restaurant and table.

---

# 14. Rule-Based Upselling

The MVP should use predictable, restaurant-configured rules instead of expensive AI/LLM functionality.

Examples:

### Burger

Customer adds Burger.

Show:

"Add Fries +₹60"

### Pizza

Customer adds Pizza.

Show:

"Add 2 Drinks +₹80"

### Coffee

Customer adds Coffee.

Show:

"Add Brownie +₹50"

### Basket Growth

If cart reaches ₹450:

"Spend ₹50 more and get a free drink."

Restaurants should be able to create and configure rules.

Rules may contain:

- Trigger item
- Condition
- Recommended item
- Recommendation text
- Additional price
- Optional discount
- Priority
- Activation/deactivation
- Time/expiry conditions where appropriate

The MVP goal is to increase average order value without requiring LLM calls.

---

# 15. Order Management

Restaurant staff receive live orders.

Core order lifecycle:

NEW
→ ACCEPTED
→ PREPARING
→ READY
→ SERVED

Potential additional states:

- CANCELLED
- REJECTED

The restaurant order interface should show:

- Order ID
- Table number
- Time
- Items
- Quantities
- Variants
- Add-ons
- Customer instructions
- Order total
- Payment status
- Current order status

Kitchen staff need to see relevant food instructions.

---

# 16. Table Management

Restaurant administrators can:

- Create tables
- Rename tables
- Delete/deactivate tables
- Assign table numbers/names
- Generate unique QR codes
- Regenerate QR codes
- Download/print QR codes
- View table order history

Each QR must identify the correct restaurant and table.

A QR for Table 4 must never accidentally open Table 5.

---

# 17. QR System

QR codes are the entry point to the customer ordering experience.

The QR should not simply depend on an insecure hard-coded table number.

The system should generate a restaurant/table-specific identifier and validate the context.

The backend should validate:

- Restaurant exists
- Table exists
- Table is active
- QR is valid
- QR belongs to the correct restaurant

The system should support:

- QR generation
- QR replacement
- QR regeneration
- QR deactivation/revocation where required

---

# 18. Restaurant Dashboard

The restaurant dashboard should provide useful operational information.

Core areas include:

- Today's sales
- Today's order count
- Live orders
- Orders preparing
- Orders ready
- Orders served
- Top-selling items
- Average order value
- Available/unavailable items
- Offer performance
- Loyalty activity
- Customer feedback

Analytics should remain useful and simple for the MVP.

---

# 19. Offers and Coupons

Restaurants can create:

- First-order discounts
- Repeat-customer offers
- Happy-hour offers
- Seasonal offers
- Selected-item discounts
- Coupon codes
- Percentage discounts
- Flat discounts

Offer configuration may include:

- Start date
- End date
- Minimum order value
- Maximum discount
- Applicable items
- Applicable categories
- Usage limits
- Customer eligibility
- Active/inactive state

Discount calculations must be validated securely on the backend.

---

# 20. Loyalty

Customers who create accounts can participate in restaurant-specific loyalty programs.

Restaurants can configure:

- Points earned per order
- Points earned per amount spent
- Reward thresholds
- Rewards

Examples:

500 points
→ ₹50 off

or:

5 orders
→ Free drink

The loyalty system maintains:

- Points balance
- Points history
- Earn transactions
- Redeem transactions
- Reward history

Loyalty is restaurant-specific.

Points earned at Restaurant A must not automatically become points at Restaurant B unless a future global loyalty system explicitly supports it.

---

# 21. Customer Accounts

Customers should be able to order as guests where possible.

Account creation should be optional where it does not conflict with required functionality.

An account can provide:

- Order history
- Loyalty points
- Rewards
- Saved information
- Feedback history
- Repeat ordering

Do not unnecessarily force account creation.

The QR ordering flow should remain frictionless.

---

# 22. Customer Feedback

After an order is completed, customers can provide:

- Star rating
- Optional written feedback

Restaurant dashboard can show:

- Rating
- Comment
- Order reference
- Date/time
- Relevant restaurant information

The purpose is to help restaurants identify recurring problems.

---

# 23. Payments

The architecture must support:

- Online payment
- Pay-at-restaurant
- Cash
- Counter payment

Payment integration should be modular.

The system should not be architecturally dependent on one payment provider.

Payment status must remain separate from order status.

Possible payment states include:

- PENDING
- SUCCESS
- FAILED
- REFUNDED
- NOT_REQUIRED
- PAY_AT_RESTAURANT

Frontend payment success must not be treated as authoritative.

Payment verification must happen server-side.

---

# 24. DineLy Admin

DineLy administrators manage the overall SaaS platform.

Admin sections include:

- Overview
- Restaurants
- Restaurant accounts
- Trials
- Subscriptions
- Plans
- Payments
- Setup/onboarding
- Usage
- QR systems
- Support
- System settings
- Audit logs

---

# 25. Restaurant Creation

DineLy administrators should be able to create a restaurant.

Information may include:

- Restaurant name
- Owner name
- Phone
- Email
- Address
- City
- Restaurant logo
- GST/business information where applicable
- Number of tables
- Subscription plan
- Trial duration
- Account status

After creation, appropriate credentials/access information should be generated.

---

# 26. Access Keys and Trial System

DineLy should support an access-key/trial mechanism.

Example:

Restaurant:
Trupti Restaurant

Access key:
DNL-TRIAL-8X72K

Start:
26 August 2026

Expiry:
25 September 2026

Status:
ACTIVE

The exact authentication and activation mechanism must be securely designed.

A simple frontend access key must not be treated as sufficient security.

The backend should validate:

- Key exists
- Key is active
- Key belongs to the intended restaurant
- Key has not expired
- Key has not been revoked
- Key has usage limitations if configured

---

# 27. Trial Management

DineLy admins should be able to:

- Create trial
- Set trial duration
- Extend trial
- End trial
- Pause trial if required
- Revoke access
- Convert trial to paid subscription
- View trial usage
- View trial start/end dates

Possible state transitions include:

TRIAL
→ ACTIVE SUBSCRIPTION

TRIAL
→ EXPIRED

ACTIVE
→ PAST_DUE

ACTIVE
→ CANCELLED

The exact state model should be finalized during architecture design.

---

# 28. Subscription Management

The SaaS platform should support subscription plans.

Initial example:

DineLy Standard
₹999/month

However, this is configurable and must not be hard-coded.

Plans may contain:

- Plan name
- Monthly price
- Annual price if later supported
- Trial duration
- Maximum tables
- Maximum staff accounts
- Features
- Loyalty enabled/disabled
- Analytics level
- Upselling enabled/disabled
- Number of branches if applicable

---

# 29. Subscription Status

Possible statuses:

- TRIAL
- ACTIVE
- PAST_DUE
- EXPIRED
- CANCELLED
- SUSPENDED

Access should be determined according to subscription/trial status.

If a trial expires without an active paid subscription:

- Restaurant dashboard may become restricted.
- Customer ordering behavior should follow a defined business rule.
- DineLy admin should have visibility.
- Restaurant should receive a clear renewal/activation message.

Restaurant data should not be randomly deleted when a subscription expires.

Data retention must be defined separately.

---

# 30. User Roles

Minimum roles:

## DineLy SUPER ADMIN

Can manage the overall platform.

## RESTAURANT OWNER / ADMIN

Can manage their restaurant.

## RESTAURANT STAFF

Can perform operational tasks such as:

- View orders
- Update order status
- View relevant menu information

Future roles may include:

- Kitchen
- Waiter
- Manager
- Branch Manager

Permissions should be configurable.

---

# 31. Security Requirements

Security is a core requirement.

The system must implement appropriate controls for:

- Secure authentication
- Password hashing
- Session/token management
- Role-based authorization
- Tenant-level authorization
- Input validation
- Backend price calculation
- Backend discount validation
- Backend availability validation
- Secure QR validation
- Rate limiting where appropriate
- Audit logs
- Secure environment variables
- Secret protection

Never trust client-provided values such as:

- Price
- Discount
- Restaurant ID
- Table ID
- User role
- Subscription status

No passwords may be stored in plaintext.

No secret API keys should be exposed in frontend code.

---

# 32. Data Model Candidates

The following entities are relevant to the product and should be evaluated during engineering design:

- Users
- Restaurants
- Restaurant users/memberships
- Subscription plans
- Subscriptions
- Trials
- Access keys
- Tables
- QR codes
- Menu categories
- Menu items
- Menu item variants
- Menu add-ons
- Modifier groups
- Orders
- Order items
- Order item add-ons
- Order item modifiers
- Payments
- Coupons
- Offers
- Upsell rules
- Customers
- Customer-restaurant relationships
- Loyalty accounts
- Loyalty transactions
- Rewards
- Feedback
- Audit logs

This is a candidate list, not a mandate to create every table exactly as named.

Engineering should normalize and refine the model.

---

# 33. Analytics

Initial restaurant analytics should include:

- Total sales
- Number of orders
- Average order value
- Best-selling items
- Orders by time
- Orders by table
- QR orders
- Offer usage
- Loyalty activity
- Feedback ratings

DineLy admin analytics may include:

- Number of restaurants
- Active restaurants
- Trial restaurants
- Expired trials
- Paid subscriptions
- Monthly recurring revenue
- Churn
- Restaurant usage
- Orders processed across the platform

Do not build advanced predictive analytics for the MVP.

---

# 34. Notifications

The system should be designed so notifications can eventually support:

- New order notification
- Order status notification
- Trial expiry reminder
- Subscription expiry reminder
- Payment failure
- Restaurant onboarding notification

Potential channels:

- In-app
- Email
- SMS
- WhatsApp
- Push notifications

Do not implement every channel in the MVP unless required.

---

# 35. Business Rules and Automation

The MVP should favor deterministic restaurant-configured rules.

Core automation concepts include:

## Combo Engine

If customer adds a burger, show the restaurant-defined Burger Meal combo.

## Add-on Rules

If customer orders pizza, show predefined drinks or sides.

## Availability Rules

If an item is unavailable, prevent ordering.

## Modifier Rules

Show only customizations configured for the menu item.

## Promotion Rules

Apply configured coupons, happy-hour offers, or selected-item discounts.

## Loyalty Rules

Award points automatically according to configured purchase rules.

## Time-Based Menu

Show breakfast, lunch, dinner, or daily specials based on configured timings.

## Stock-Linked Menu

When a manually controlled item becomes unavailable, customer ordering is blocked.

---

# 36. Customer Experience Principles

The customer experience should be:

- Fast
- Mobile-first
- Simple
- Restaurant-branded
- No app download
- Low-friction
- Clear about availability
- Clear about pricing
- Easy to customize
- Easy to review before ordering

The customer should not have to understand DineLy's internal architecture.

---

# 37. Restaurant Operations Principles

The restaurant experience should prioritize:

- Reliability
- Fast order visibility
- Simple order-state management
- Easy menu changes
- Immediate availability controls
- Clear kitchen instructions
- Simple table management
- Useful operational analytics

Avoid unnecessary dashboard complexity.

---

# 38. MVP Boundary

## Build Now

The current MVP direction includes:

- QR ordering
- Digital menu
- Live availability
- Custom instructions
- Variants/modifiers
- Add-ons
- Cart
- Ordering
- Restaurant order management
- Table management
- QR management
- Payments/payment workflow
- Order tracking/status
- Feedback
- Loyalty
- Coupons/offers
- Rule-based upselling
- Restaurant analytics
- DineLy admin
- Restaurant onboarding
- Trials/access keys
- Subscription foundations
- Tenant isolation
- Role-based access

## Defer Until Proven ROI

Do not make the following required for the MVP:

- LLM-powered customer chatbot
- AI-generated menu descriptions
- AI-generated recommendations
- Predictive demand forecasting
- AI inventory forecasting
- Complex customer personalization
- AI voice ordering

The product should prove value before introducing expensive AI infrastructure.

---

# 39. Product Positioning

DineLy should not be positioned as:

"Just a QR menu."

The product is a digital ordering and restaurant management layer connecting the customer's table experience with restaurant operations.

The QR code is simply the entry point.

DineLy's value is:

- Reduce routine order-taking workload
- Make menu changes instantly
- Reduce unavailable-item problems
- Improve ordering and customization
- Increase average order value through configured upselling
- Build repeat-customer relationships through loyalty
- Give restaurants useful ordering data

---

# 40. Product Principles

The MVP should be:

- Fast
- Reliable
- Simple
- Cheap to operate
- Easy to maintain
- Mobile-friendly
- Secure
- Scalable enough for early SaaS growth

Avoid unnecessary infrastructure.

Prefer deterministic business logic over AI when deterministic logic is sufficient.

Prefer simple, maintainable architecture over premature enterprise complexity.

The target principle is:

**Simple now, extensible later.**

---

# 41. Important Product Constraints

The engineering team must preserve these constraints:

1. DineLy is multi-tenant.
2. Tenant isolation must be enforced server-side.
3. Customer ordering should remain low-friction.
4. Restaurant data must remain isolated.
5. Pricing must remain configurable.
6. Payment status and order status are separate concepts.
7. Backend validation is authoritative.
8. Availability must be enforced server-side.
9. Historical orders must remain meaningful even after menu changes.
10. Loyalty must be restaurant-specific.
11. Rule-based automation is preferred for MVP upselling.
12. AI is intentionally deferred until there is measurable ROI.
13. Subscription expiry must not randomly delete restaurant data.
14. DineLy admin and restaurant administration are separate security boundaries.
15. The architecture should support future growth without unnecessary microservice complexity.

---

# 42. Engineering Handoff

This document should be used as the product-level input for the next engineering-planning stage.

The next stage should produce:

- Product scope
- Architecture
- HLD
- LLD
- Database design
- API design
- Authentication design
- Authorization design
- Multi-tenancy design
- Security design
- Payment design
- Order-system design
- Loyalty design
- Rule-engine design
- Testing strategy
- Deployment strategy
- Development phases
- Implementation tasks
- Task dependencies
- Architecture Decision Records
- Requirement traceability

The engineering-planning stage must not silently change product requirements.

Any ambiguity, conflict, or technical constraint should be documented explicitly as an assumption or architecture decision.
