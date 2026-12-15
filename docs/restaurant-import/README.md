# Restaurant import

Put a real restaurant's data in `first-restaurant/`, check it, then import it.

1. Copy `templates/restaurant.json` and **one** of `templates/menu.csv` or `templates/menu.json` into `first-restaurant/`.
2. Fill them in. Put dish photos in `first-restaurant/images/`.
3. Check (changes nothing): `pnpm --filter @qriodine/api import:restaurant -- ../../docs/restaurant-import/first-restaurant`
4. Import: the same command with `--apply`.

Both commands write `first-restaurant/import-report.json`. If there is any error, nothing is imported. Importing again updates prices and details, hides dishes you removed, and keeps printed QR codes working. Photos are stored in the database. To import into the live database, see [DEPLOYMENT.md](../DEPLOYMENT.md#moving-an-imported-restaurant).

## restaurant.json

| Field | Required | Notes |
|---|---|---|
| `name` | yes | Shown to guests |
| `slug` | yes | Lowercase with hyphens, e.g. `my-restaurant`. Do not change it later |
| `tables` | yes | Table names, e.g. `["Table 1"]`. Each gets its own QR |
| `address`, `city`, `phone`, `description` | no | |
| `branch` | no | Reported, not stored: the database has no branches yet |

## Menu columns (the JSON form is a list of objects with the same keys)

| Field | Required | Notes |
|---|---|---|
| `category`, `name` | yes | The pair must be unique |
| `price_inr` | yes | `120` or `120.50`, no ₹ sign or commas |
| `available` | yes | `yes` or `no` |
| `source_ref` | yes | Where the dish and price came from, e.g. `printed menu Dec 2026, p.2` |
| `category_order` | no | Display order; otherwise the order in the file |
| `description` | no | |
| `dietary_type` | no | `veg`, `non_veg`, `vegan`, `egg`. Leave empty if unknown; never guess |
| `image_file` | no | File name inside `images/` |
| `featured_weight` | no | 0 to 100, default 1. Higher appears more often in the QR animation, 0 never |
| `allergens` | no | Reported, not stored yet |

## Photos

- JPG, PNG or WebP, under 5 MB, ideally square and at least 1000 × 1000.
- Use only photos the restaurant owns or has permission to use.
- One dish, centred, fully in frame, on a plain dark background. A cut-out PNG/WebP with transparency gives the best animation.
