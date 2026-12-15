# QrioDine

Multi-tenant SaaS restaurant ordering platform — **Digital Dining Solutions**.

## Documentation

- Brand guide: [`docs/BRAND_GUIDE.md`](docs/BRAND_GUIDE.md)
- Product scope: [`docs/product/PRODUCT-SCOPE.md`](docs/product/PRODUCT-SCOPE.md)
- Engineering blueprint: [`docs/product/MASTER-PLAN.md`](docs/product/MASTER-PLAN.md)
- **What is built, and who can do what: [`docs/MANAGEMENT.md`](docs/MANAGEMENT.md)**
- Putting it on the internet: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
- QR experience: [`docs/QR-EXPERIENCE.md`](docs/QR-EXPERIENCE.md)
- Importing a restaurant: [`docs/restaurant-import/README.md`](docs/restaurant-import/README.md)

## Prerequisites

- Node.js >= 20
- pnpm >= 9

## Setup

```bash
pnpm install
```

## Development Ports (QrioDine / DineLy stack)

| Service | Port |
|---------|------|
| Customer app | 3100 |
| Restaurant app | 3101 |
| Admin app | 3102 |
| API | 3103 |
| **Website** | **3104** |
| PostgreSQL | 5433 |
| Redis | 6380 |

**Do not use** default PostgreSQL 5432 or Redis 6379 (Profytron).

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm build` | Build all apps (Turborepo) |
| `pnpm dev` | Start all apps in dev mode |
| `pnpm lint` | Lint all apps |
| `pnpm typecheck` | Type-check all apps |
| `pnpm test` | Run tests across workspace |

Website only:

```bash
pnpm --filter @qriodine/website dev    # http://localhost:3104
```

Customer app (needs the API and database running, in this order):

```bash
cd apps/api
node scripts/start-dinely-postgres.mjs   # database, port 5433; keep it open
pnpm build && node dist/main.js          # API, port 3103; second terminal
pnpm --filter @qriodine/customer dev     # http://localhost:3100; third terminal
```

With the development seed loaded, open `/q/seed-qr-spice-garden-table-1`.

The two dashboards need the same database and API. In development their sign-in forms are filled in already:

```bash
pnpm --filter @qriodine/restaurant dev   # http://localhost:3101
pnpm --filter @qriodine/admin dev        # http://localhost:3102
```

## Safety

- Never kill-all node/postgres/redis processes
- Never modify Profytron or unrelated applications
