# QrioDine

Multi-tenant SaaS restaurant ordering platform — **Digital Dining Solutions**.

## Documentation

- Brand guide: [`docs/BRAND_GUIDE.md`](docs/BRAND_GUIDE.md)
- Product scope: [`docs/product/PRODUCT-SCOPE.md`](docs/product/PRODUCT-SCOPE.md)
- Engineering blueprint: [`docs/product/MASTER-PLAN.md`](docs/product/MASTER-PLAN.md)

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

## Safety

- Never kill-all node/postgres/redis processes
- Never modify Profytron or unrelated applications
