# Opening animation: handoff

For the session that owns the customer app. **The feature is integrated:** `/q/<token>` plays it, through `components/GuestExperience.tsx`. V1's files are unused but still present. No backend, schema or config was changed. Design intent is in [qrio-animation-spec.md](qrio-animation-spec.md); a machine-readable summary is in [qrio-animation-integration.json](qrio-animation-integration.json).

## 1. Summary

A three-act opening that replaces V1's QR-to-dish reveal and its menu:

1. Food ingredients assemble into the QrioDine logo.
2. The logo crumbles, and the same cubes dance and form one of the restaurant's own dishes.
3. The dish and the restaurant name travel into the menu, which is usable immediately.

![Act 1, from the production build](assets/opening-act-1.jpg)

## 2. Integrate it

Steps 1 to 5 and 7 were done on 14 December 2026. Step 6 (deleting V1) and the phone test in step 8 remain.

In `apps/customer/components/GuestExperience.tsx`:

1. Keep the data loading, the error notices, `lastDish` and `selectDish`.
2. Remove the `loadDish` calls, the `Featured` asset state, the `run` and `result` state and the reduced-motion effect. The feature does all of that.
3. Store the chosen `MenuItem` (or `null`) in state, and keep it `undefined` until the menu has loaded.
4. Return this in place of `RevealStage` and `MenuView`:

```tsx
import { OpeningExperience } from '@/components/opening';

<OpeningExperience
  restaurant={data?.context.restaurant ?? null}
  tableName={data?.context.table.name ?? null}
  menu={data?.menu ?? null}
  dish={dish}                       // MenuItem | null | undefined
  seed={fixedSeed}
  family={family}
  debug={debug}
  footer="Ready to order? Please tell a member of staff."
  onFinish={(result) => { /* analytics, if wanted */ }}
/>
```

5. Render `Notice` instead when there is an error. Unmounting the opening mid-play is safe.
6. Delete what is then unused: `components/RevealStage.tsx`, `components/MenuView.tsx`, and `engine.ts`, `shaders.ts`, `timeline.ts`, `qr-layout.ts` and `quality.ts` in `lib/reveal/`, with their cases in `test/reveal.spec.ts`. **Keep** `dish.ts`, `silhouette.ts`, `families.ts` and `random.ts`, which the new feature imports. The `qrcode` package then has no user in this app.
7. Update the animation section of `docs/QR-EXPERIENCE.md`.
8. Run typecheck, lint, test and build, then scan a real table QR on a phone.

`app/preview/opening/[token]/OpeningPreview.tsx` is a complete working example of a host.

### When ordering exists

Pass `cart` to show ADD buttons and quantity steppers:

```tsx
cart={{ quantities, onChange: (item, quantity) => setQuantity(item.id, quantity) }}
```

The host owns the cart. Without `cart`, no ADD buttons appear, so guests never meet a button that does nothing. There is no basket bar or checkout here.

## 3. Interface

Exported from `@/components/opening`. Types are in `components/opening/types.ts`; they are subsets of those in `lib/api.ts`, so API objects pass in unchanged.

| Prop | Type | Notes |
|---|---|---|
| `restaurant` | `OpeningRestaurant \| null` | Required. `null` while loading; the logo plays meanwhile |
| `menu` | `OpeningMenu \| null` | Required. `null` while loading |
| `dish` | `OpeningItem \| null \| undefined` | Required. `undefined` = not decided, `null` = no suitable dish. Keep it stable once set |
| `tableName` | `string \| null` | Shown in the header |
| `cart` | `OpeningCart` | See above |
| `footer` | `ReactNode` | After the last dish |
| `seed`, `family` | `number`, `Family` | Replay a run, or force a motion family |
| `debug` | `boolean` | Exposes the engine as `window.qriodineOpening` |
| `onFinish` | `(result: OpeningResult) => void` | Called once, when the menu takes over |

One callback covers both completing and skipping; `result.outcome` says which:

| Outcome | When | What the guest sees |
|---|---|---|
| `completed` | Played through | Dish and name travel into the menu |
| `skipped` | Skip pressed, at any moment | The menu, with its entrance |
| `reduced-motion` | Device setting | The menu, with no animation at all |
| `no-dish` | `dish` is `null`, or its photo failed | The logo, then the menu |
| `unavailable` | No WebGL, graphics failure, or the photo is over 4 s late | The menu |

`OpeningStage` (acts 1 and 2) and `MenuReveal` (act 3) are also exported, for use on their own.

## 4. Sequence

All times live in `engine/timeline.ts`; the shaders read them from there. Change them only there.

| Seconds | What happens |
|---|---|
| 0.00 | A teal leaf appears; ripple at 0.22 |
| 0.40 | Ingredients burst out, then hang almost still at 0.74 |
| 0.84 | They whip into a vortex while sauce sweeps out a circle |
| 1.34 | Everything snaps to the ring; the QR code springs up inside it |
| 1.60 | Food dissolves; cubes are pulled into the Q; the finger slides in |
| 1.86 | The D unrolls; wordmark and tagline land |
| 2.15 | The finished logo holds still |
| 2.50 | It crumbles right to left; cubes rush the viewer; the screen darkens round a dish-shaped window |
| to 4.00 | One of six motion families |
| 4.00 | A monochrome dish forms; colour from 4.55; photograph from 4.85 |
| 4.95 | Restaurant name |
| 5.45 | Menu is usable; its entrance settles within about a second |

## 5. Visual and brand decisions

- **Logo.** The owner confirmed `docs/assets/qriodine-logo.png` as the official logo. It is only 315 pixels wide, so `scripts/opening-logo.svg` is a vector redraw fitted over it, lettering included. At rest it is flat, unrotated and undistorted.
- **`qriodine-wordmark.png` shows a different logo** (a lone Q with a fork-like symbol). It is not used here. The main workstream may want to retire it.
- **One room.** V1's brown background became brand navy and ends on exactly `#081620`, so the canvas disappears into the menu with no visible cut.
- **Restraint.** No bloom or glow pass. Gold appears only on cube edges, the dish name and the featured price.
- **Ingredients** are modelled in code, with no photos or licences involved.

## 6. Motion

Paths read a *phase*, not the time. A rhythm curve maps time to phase, so it can burst, brake, freeze or reverse without changing the path.

| Family | Rhythm |
|---|---|
| Vortex | Wind up, brake, unwind slightly, whip round |
| Wave | Two surges with a lull |
| Burst | Explode, freeze in mid-air, implode |
| Orbit | Rings speed up, then lock; the middle one runs the other way |
| Magnetic | Pull, release, pull, release, snap |
| Fold | A pleated sheet closes and opens, with holds |

| Group | Behaviour |
|---|---|
| Vegetables | Curved paths, tumbling; heavier ones react later; they knock each other on landing |
| Sauce | Fastest; droplets stretch along their path |
| Sugar | Flung out at once, trembles, glints |
| Logo cubes | Start at different times, accelerate, arrive together |
| Dish cubes | Staggered landing with a slight overshoot; the surface ripples as colour arrives |
| Dust | Slow drift only, at varied depth |

To add a family: add its name to `FAMILIES` in `lib/reveal/families.ts`, its rhythm to `FAMILY_RHYTHMS`, and its path to `engine/shaders/cubes.ts` in the same order.

## 7. Structure

```
OpeningExperience        decides what to show; loads the dish photo
├── OpeningStage         canvas, restaurant name, Skip
│   └── OpeningEngine    Three.js, loaded on demand
└── MenuReveal           the menu
    └── playMenuEntrance act 3 choreography
```

It uses plain Three.js, as V1 does. React Three Fiber and GSAP would add download size without simplifying a scene that is a pure function of time.

## 8. Files

All new, under `apps/customer/`. The only existing app file changed is `components/GuestExperience.tsx`.

| File | Purpose |
|---|---|
| `components/opening/index.ts`, `types.ts` | Public interface |
| `components/opening/OpeningExperience.tsx`, `OpeningStage.tsx`, `MenuReveal.tsx` | Components |
| `components/opening/menuEntrance.ts` | Act 3 timing |
| `components/opening/useDish.ts` | Photo loading, using V1's silhouette code |
| `components/opening/engine/engine.ts` | Scene, loop, hand-over, cleanup |
| `components/opening/engine/timeline.ts`, `curves.ts` | Beats, rhythms, easing |
| `components/opening/engine/ingredients.ts` | Food shapes and their paths |
| `components/opening/engine/logo.ts`, `quality.ts` | Logo layout; cube counts |
| `components/opening/engine/shaders/*.ts` | `common`, `food`, `logo`, `cubes`, `room` |
| `public/opening/logo.webp` | Logo artwork, 54 KB |
| `scripts/opening-logo.svg`, `scripts/build-opening-logo.mjs` | Its source and build |
| `app/preview/opening/[token]/` | Preview page |
| `test/opening.spec.ts` | 17 tests |

**Dependencies added or changed: none.**

## 9. Assets

- **Dish photos:** any image V1 accepts. Transparent cut-outs look best; other photos have their background removed automatically. The image host must allow cross-origin reads, because the silhouette is read from the pixels.
- **Logo:** edit `scripts/opening-logo.svg`, then run `node scripts/build-opening-logo.mjs` from `apps/customer`. If parts move, update `engine/logo.ts` too.

## 10. Performance

- The opening has about 5,600 cubes, or 3,600 on modest phones. All cubes are one draw call, moved by the GPU.
- Resolution starts at up to 2x and steps down if the typical frame is slower than 24 ms.
- Shaders are compiled and everything is drawn once, unseen, before the clock starts. The dish is prepared while the logo holds still.
- Three.js is a separate download of about 125 KB compressed, requested after the page is usable.
- After the cut, the GPU memory, WebGL context and animation loop are all released.

## 11. Test results

Run on 14 December 2026, in Edge on the development PC.

| Check | Result |
|---|---|
| Typecheck, lint | Pass |
| Unit tests | 30 pass (17 new, 13 from V1) |
| Production build | Pass, built in a copy so the live demo's `.next` was untouched |
| Full run at 390 x 844 | About 17 ms a frame |
| Same, CPU slowed 4x and 6x | About 18 ms and 20 ms a frame. Pauses only at the start and during the still logo |
| Skip, reduced motion, no WebGL, context lost, broken photo, photo 6 s late, photo never arrives | Each ends in the menu with the expected outcome |
| After finishing | 0 geometries, 0 textures, 0 programs, 0 animation frames |
| 320 x 568, 844 x 390, 1280 x 800 | Checked by eye |
| **Physical phone** | **Not done.** CPU slowing does not imitate a phone's GPU |

## 12. Known issues

1. No physical iPhone or Android test of this version yet. Timing and cube counts may need tuning afterwards.
2. The local restaurant's first section has no photos, so the first screen of cards is text only. That is the data, not the layout.
3. The stock photos in the local import need visible credits before public use. `MenuReveal` does not show credits; `footer` is a place for them.
4. V1's `MenuView` highlights the previous category after a tap. The new menu fixes this; V1 was left alone.
5. The menu's own text uses the brand guide's `#00C2B8`. The logo file's teal is slightly darker, and the website uses `#00D0D0`. Nobody has reconciled them.

## 13. Assumptions

- The table's own QR no longer opens the animation; the QR code inside the logo replaces it.
- Choosing the dish stays with the host, so weights and "not the same dish twice" keep working.
- Menus are shown in full, without search or filters, as in V1.

## 14. Run it

```bash
# from the repo root, with the API running on 3103
pnpm --filter @qriodine/customer dev
# then open http://localhost:3100/preview/opening/<table token>
```

Useful additions to the address: `?motion=fold`, `?seed=11`, `?dish=Dal%20Tadka`, `?debug=1`. With `debug=1`, `qriodineOpening.seek(1.5)` in the console freezes on a moment and `.show(1.6)` moves to another.

Do not run `dev` or `build` in `apps/customer` while a production server is serving from the same folder: both use `.next`. The preview page returns 404 in production unless `OPENING_PREVIEW=1`.

## 15. Integration checklist

- [ ] Test the preview page on an iPhone and a mid-range Android
- [x] Swap `GuestExperience` over (section 2, steps 1 to 5)
- [x] Check: unknown QR
- [ ] Check: revoked QR, no connection, restaurant with no photos
- [ ] Delete the unused V1 files
- [x] Update `docs/QR-EXPERIENCE.md`
- [x] Typecheck, lint, test, build
- [ ] Remove `app/preview/` once it is no longer useful
- [ ] Scan a real table QR
