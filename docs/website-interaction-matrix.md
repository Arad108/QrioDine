# QrioDine Website — Interaction Matrix

> Generated as part of build-from-zero interaction completion pass.

## Route inventory (13 public routes)

| Route | Purpose | Page-end CTA |
|-------|---------|--------------|
| `/` | Homepage / sales entry | Book a Demo |
| `/features` | Product modules | Book a Demo |
| `/solutions` | Venue types | Book a Demo |
| `/how-it-works` | End-to-end flow | Start a Pilot |
| `/pricing` | Sales-led pricing | Talk to Sales |
| `/licensing` | License/devices | Book a Demo |
| `/pilot` | Rollout journey | Contact |
| `/demo` | Demo form | Explore Features (success) |
| `/faq` | FAQ accordion | Book a Demo |
| `/about` | Company | Contact |
| `/contact` | Contact form | Book a Demo |
| `/privacy` | Legal placeholder | — |
| `/terms` | Legal placeholder | — |
| `404` | Recovery | Home, Features, Demo |

## Header navigation

| Element | Action | Destination |
|---------|--------|-------------|
| Logo | navigate | `/` |
| Features | navigate | `/features` |
| Solutions | navigate | `/solutions` |
| How It Works | navigate | `/how-it-works` |
| Pricing | navigate | `/pricing` |
| Resources → FAQ | navigate | `/faq` |
| Resources → Pilot | navigate | `/pilot` |
| Resources → Licensing | navigate | `/licensing` |
| Resources → About | navigate | `/about` |
| Resources → Contact | navigate | `/contact` |
| Restaurant Login | external | `NEXT_PUBLIC_RESTAURANT_URL` |
| Admin Login | external | `NEXT_PUBLIC_ADMIN_URL` |
| Book a Demo | navigate | `/demo` |
| Mobile menu | sheet | same links + close on navigate |

## Primary CTAs

| Label | Destination |
|-------|-------------|
| Book a Demo | `/demo` |
| See How It Works | `/how-it-works` |
| Explore Features | `/features` |
| Start a Pilot | `/pilot` |
| Talk to Sales | `/demo` |
| Contact | `/contact` |

## Forms

| Form | Route | Submit | Success | Failure |
|------|-------|--------|---------|---------|
| Demo | `/demo` | POST `/api/leads` | Confirmation + Home/Features | Error retry / not-configured |
| Contact | `/contact` | POST `/api/leads` | Confirmation + Home/Features | Error retry / not-configured |

## Interactive components

| Component | Page | Behavior |
|-----------|------|----------|
| FAQ accordion | `/faq` | Expand/collapse all items |
| How-it-works accordion | `/how-it-works` | Expand/collapse steps |
| Owner/Staff tabs | `/` | Tab content switch |
| Phone demo | `/` | QR→Menu→…→Payment simulation |
| Module cards | `/` | Link to `/features#module-id` |
| Hero 3D | `/` | WebGL torus or static fallback |

## Interaction completeness

Target: 100% working interactive elements, 0 broken, 0 unexplained.

See `docs/website-audit-report.md` for full audit results after verification.
