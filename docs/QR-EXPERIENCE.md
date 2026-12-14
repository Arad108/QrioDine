# QR experience

Scan a table QR, watch it become a dish, read the menu. This covers what exists, how it fits together, the animation timings and the visual direction. Endpoint details are in [API.md](API.md) §6.16; loading a restaurant is in [restaurant-import/README.md](restaurant-import/README.md).

## What exists (December 2026)

| Area | State |
|---|---|
| Login, refresh, logout, password reset, roles, tenant isolation | Working, tested |
| Table QR codes: view, download, regenerate, revoke | Working, tested (API only, no screen yet) |
| Public QR lookup and menu | Working, tested |
| Restaurant import with checks | Working, tested |
| Customer app: animation and menu | Working in a desktop browser at phone size; not yet tested on a phone |
| Marketing website | Working |
| Admin and restaurant apps | Sign-in only, no dashboard |
| Cart, orders, kitchen, payments, loyalty, menu editing | Designed in `docs/`, not built |

## How it fits together

```
Guest phone ── /q/<token> ──► Customer app (Next.js, 3100)
                                │ forwards /api/v1/public/*
                                ▼
                              API (NestJS, 3103) ──► PostgreSQL (5433)
                                └─ rate limits: Redis (6380), or memory if Redis is down
```

- The token alone decides the restaurant. The public menu route takes a token, not a restaurant ID, so a guest cannot ask for another restaurant's menu by changing an ID.
- The database allows one active QR per table (partial unique index, migration `0002_qr_experience`).
- Tokens are 24 random bytes, stored unhashed because the owner must be able to download the same QR again. They open a public menu and nothing else.
- With several API instances, Redis is required: the in-memory limits are per process.

| Part | Where |
|---|---|
| QR rules | `apps/api/src/modules/qr-codes` |
| Public menu | `apps/api/src/modules/menu` |
| Rate limits | `apps/api/src/common/rate-limit` |
| Import | `apps/api/prisma/import.ts`, `apps/api/prisma/import/` |
| Page flow and fallbacks | `apps/customer/components/GuestExperience.tsx` |
| Dish choice | `apps/customer/lib/select-dish.ts` |
| Animation | `apps/customer/lib/reveal/` |

## Animation

The cubes are a live simulation, not a video: one Three.js draw call of roughly 5,000–9,000 cubes, moved entirely on the GPU. The cubes that make up the QR are the same ones that form the dish.

Times are in seconds and live in `lib/reveal/timeline.ts`.

| Time | What happens |
|---|---|
| 0.0 | The page's own QR, whole and scannable |
| 0.5 | It breaks into cubes |
| 0.95–1.6 | Cubes rush past the viewer; the screen darkens around a food-shaped window |
| to 3.0 | One of six movements: vortex, wave, burst, orbit, magnetic, fold |
| 3.0 | Cubes gather into a monochrome dish |
| 4.15 | The dish's real colours spread through it |
| 4.7 | Blocks resolve into the photograph |
| 4.85 | Restaurant name |
| 5.7 | Menu |

Each run picks its dish, movement, direction, speed, tilt and spread from a random seed, so the same seed always replays the same animation. Dishes with a higher `featured_weight` appear more often.

| Situation | What the guest gets |
|---|---|
| Slow photo | The movement continues for up to 4 more seconds |
| Missing or broken photo | The QrioDine mark forms instead |
| Reduced motion, no WebGL, or graphics failure | The menu |
| Skip to menu | The menu |
| Slow device | Lower resolution, adjusted while running |
| Unknown or revoked QR, closed restaurant, no connection | A plain explanation, with retry where it helps |

For development, add to the URL: `?motion=orbit`, `?seed=11`, `?debug=1`.

## Visual direction

- **Animation:** warm charcoal room, ivory and dark matte cubes, a restrained gold edge light. The food is the only strong colour.
- **Menu:** QrioDine navy, with gold for the featured price and teal for the wordmark and controls.
- **Type:** Poppins headings, Inter body.

| Colour | Value |
|---|---|
| Midnight Navy | `#081620` |
| Deep Navy | `#0D2533` |
| Teal | `#00C2B8` |
| Aqua | `#49E0D2` |
| Gold | `#D4AF37` |
| Champagne | `#E7C873` |
| White | `#F8FAFA` |

The website's stylesheet uses `#00d0d0` on black, taken from the logo. The two have not been reconciled.

## Testing on a phone

1. Set `CUSTOMER_APP_URL` for the API to an address the phone can reach: the computer's network address with port 3100, or an HTTPS address. Never `localhost`.
2. Restart the API, sign in as the restaurant owner and download the QR again. QRs downloaded earlier contain the old address.
3. Check an iPhone and a mid-range Android: the camera recognises the QR, the animation is smooth, the menu is readable.
