# Opening animation: motion and visual specification

Design intent for the three-act opening. The build and integration details are in [qrio-animation-workstream-handoff.md](qrio-animation-workstream-handoff.md).

## 1. References, frame by frame

**Brand storyboard** (page 1 of the workstream PDF)

The storyboard draws an older mark: a lone Q with a fork-like symbol. On 14 December 2026 the owner confirmed that the official logo is the interlocking Q and D with the QR code. The staging below is kept; the logo in it is the official one.

| Frame | What it shows | What we take from it |
|---|---|---|
| 1 | A tiny teal leaf over still, dark water with one set of ripples | Near-silence. One object, one ripple, nothing else moving |
| 2 | Tomato, onion, capsicum, paneer, mushroom and coriander thrown outward; large blurred pieces at the edges | Depth comes from a few very near pieces. Lots of empty navy remains |
| 3 | The same pieces caught in a spiral around the leaf, with thin sauce streaks | The centre stays readable; pieces follow arcs, not straight lines |
| 4 | A teal ring drawn by a ribbon of sauce and orbiting food | The sauce motivates the ring: the sweep *is* the Q being drawn |
| 5 | Food packed on the ring, the inner symbol lit in the middle (for us, the QR code) | The one held "food Q" image, brief and deliberate |
| 6 | Solid teal emblem, teal crumbs flying off | Food has become brand colour. The emblem is large and alone |
| 7, 8 | Emblem shrinks into the full logo; then the tagline | The official stacked logo, at rest |
| 9 | Logo crumbles from right to left into teal blocks rushing the camera | The hand-over into the food act, using the same particles |

**QR-to-food storyboard**: matte cubes in two tones, a swirling middle act with a few large near cubes, a monochrome block dish, colour spreading through the blocks, then the photograph, then the dish sitting at the top of the menu. Act 2 keeps all of this except the QR opening, which the logo crumble replaces.

**Restaurant collage**: a reference for what a menu row must carry (photo, veg mark, name, price, description, ADD). Not a data source.

## 2. What was wrong with V1

Kept: the single GPU draw call, silhouette extraction, seeded randomness, block-to-photo reveal, slow-photo waiting, context-loss handling.

Changed:

1. It opens on a static QR the guest has just scanned. There is no brand moment.
2. All cubes run on one clock at one rate, and one quintic ease moves them in and out. Nothing accelerates, stops or reverses, which is why it feels flat.
3. The room is brown and the menu is navy, so the last second is a visible colour change.
4. The menu arrives as three blocks that each fade up 14 px. Only the dish is connected to what came before.

## 3. Palette

Everything comes from `docs/BRAND_GUIDE.md`.

| Use | Colour |
|---|---|
| Room | Hero Dark: `#030B10`, `#081620`, `#0D2533` |
| Resolved logo, and the cubes that build it | The logo file's own blue-to-teal and mint gradients |
| Spark, ripple, controls | `#00C2B8`, `#49E0D2` |
| Cubes before colour | slate navy and cool ivory |
| Food | Natural colours, warm key light; sauce is a deep brown-red, not orange |
| Gold | Cube edge light and featured price only |

No bloom pass. Light comes from shading, so there are no halos to control.

## 4. The logo

Source of truth: `docs/assets/qriodine-logo.png`, confirmed by the owner.

- That file is only 315 x 291 pixels, too small for a phone screen, so it was redrawn as vectors: `apps/customer/scripts/opening-logo.svg`. The mark, the lettering and the tagline were each fitted over the file. A test compares the two.
- The logo tells the product's story as it forms: food becomes the **Q**, a **QR code** springs up inside it, the **finger** slides in to tap it, and the **D** unrolls.
- **At rest** it is flat, unrotated and in its original proportions and colours.

## 5. Timeline

| Time (s) | Beat | Motion idea |
|---|---|---|
| 0.00 | Spark | Elastic pop, then stillness |
| 0.22 | Ripple | Rings spread and fade |
| 0.40 | Scatter | Instant launch, heavy drag: most of the distance is covered in 0.15 s |
| 0.74 | Hang | Near-freeze, drifting slightly backwards: the breath before the spin |
| 0.84 | Vortex | Spin ramps up hard, inner pieces faster; sauce draws the circle; sugar scatters |
| 1.34 | Gather | Everything snaps to the ring together, overshoots, bumps its neighbours |
| 1.52 | Freeze | The food ring holds; the QR code springs up inside it |
| 1.60 | Dissolve | Food erodes to teal; cubes are pulled magnetically into the Q; the finger slides in |
| 1.86 | Lockup | The Q springs to its place; the D unrolls; wordmark, then tagline |
| 2.15 | Hold | Complete stillness |
| 2.50 | Break | Small compression, then it crumbles right to left; a few cubes rush the viewer |
| 2.75 | Veil | Screen darkens except a dish-shaped window |
| to 4.00 | Choreography | One of six families, each with its own rhythm |
| 4.00 | Form | Brake, then convergence into a monochrome dish with overshoot |
| 4.55 | Colour | Colour spreads from the centre |
| 4.85 | Refine | Blocks become the photograph |
| 4.95 | Name | Restaurant name |
| 5.45 | Menu | Menu is usable from here; its entrance settles in under a second |

## 6. Speed variation

Two separate tools:

**Rhythm curves.** Each motion reads a *phase*, not the time. A curve maps time to phase, so one definition gives bursts, brakes, freezes and reversals without touching the path.

| Family | Rhythm |
|---|---|
| Vortex | Wind up, brake, unwind slightly backwards, whip round |
| Wave | Two surges with a lull between |
| Burst | Explode, freeze in mid-air, implode |
| Orbit | Rings accelerate one after another, then lock together |
| Magnetic | Pull, release, pull, release, snap |
| Fold | Fold, hold, fold, hold |

**Different behaviour per group.** Vegetables follow curved paths and tumble; sauce moves fastest and stretches along its path; sugar scatters and jitters; teal cubes are pulled along accelerating paths and arrive together; dust only drifts.

## 7. Menu

The dish and the restaurant name are the same objects before and after the cut. The dish eases back, then travels on a curve into the hero. The name moves to the header. Category chips follow from the left, then the dishes on the first screen, each in the order photo, text, price and ADD. Dishes below the fold do not animate. Scrolling and tapping work throughout.

## 8. Always true

- Skip works from the first frame.
- With reduced motion, no WebGL or a graphics failure, the guest goes to the menu.
- The same seed replays the same run.
- Every moment is a pure function of time, so any frame can be reproduced.
