# Putting QrioDine on the internet

> A test copy runs on free plans, built from the `feat/qr-experience` branch: API, database and Redis on Render; the apps on Vercel at `qriodine-menu`, `qriodine-dashboard` and `qriodine-admin` (`.vercel.app`). It is not for real guests until the paid plans are on.

## What runs where

| Part | Suggested host | Notes |
|---|---|---|
| Customer, restaurant and admin apps | Vercel, one project each | The website is already there. Root directory is `apps/<app>`; each has a `vercel.json` |
| API | Any host that runs a Dockerfile (Render, Railway, Fly) | `apps/api/Dockerfile`, built from the repository root |
| PostgreSQL 16 | The same host, Neon or Supabase | Turn on daily backups |
| Redis | The same host or Upstash | Required setting. One API instance survives without it; several need it |

Pick regions close to each other and to the restaurants (Mumbai or Singapore).

Phones only talk to the three apps. Each app passes `/api/v1` on to the API, so sign-in cookies stay on the app's own address.

## Steps

The quick way for steps 1 and 2: on Render choose **New > Blueprint** and pick this repository. [`render.yaml`](../render.yaml) makes the API, database and Redis, and generates the two secrets. It starts on the free plans: the server sleeps when quiet and the database expires after 30 days, so change the two marked plans before the first real restaurant.

1. **Database and Redis.** Create both and copy their connection addresses. If the host offers a "pooled" and a "direct" PostgreSQL address, use the direct one, because migrations need it.
2. **API.** Deploy `apps/api/Dockerfile` with the settings below. It updates the database and then starts. Health check: `/health/ready`.
3. **Apps.** Create the three Vercel projects and set their variables. They are read at build time, so deploy again after changing one. Vercel creates a project from `main`; if the code is on another branch, set it under Settings > Environments > Production and push once.
4. **First admin.** In a terminal on the API host, run the command below and save the password it shows.
   ```bash
   node --import tsx prisma/create-admin.ts you@example.com
   ```
   No terminal on your plan? Set `FIRST_ADMIN_EMAIL` on the API instead. It makes the first admin and writes a new password to the log at each start, until an admin has signed in. Use the newest one (search the log for `Password`), change it after signing in, then remove the setting.
5. **Plan.** Sign in to the admin app and add at least one plan.
6. **Restaurants.** Add one in the admin app, or import a prepared folder (below).
7. **QR codes.** In the restaurant's dashboard open Tables & QR and print them. Codes made on a developer's computer do not work: they contain `localhost`.
8. **Try it on real phones**, an iPhone and a mid-range Android, with one real order, before printing for guests.

Never run the development seed (`db:seed`) on the live database. It refuses, because its passwords are public.

### API settings

| Name | Value |
|---|---|
| `DATABASE_URL`, `REDIS_URL` | From step 1 |
| `JWT_SECRET` | 64 random hex characters |
| `ENCRYPTION_KEY` | Another 64 random hex characters (or 32 bytes as base64). Keep a copy: without it, restaurants must enter their Razorpay keys again |
| `CUSTOMER_APP_URL`, `RESTAURANT_APP_URL`, `ADMIN_APP_URL` | The public `https://` addresses. Table QR codes open the first one, so decide on the final domain before printing |
| `RESEND_API_KEY`, `EMAIL_FROM` | For password reset emails. Without them, reset passwords from the admin or staff screen |

Make a random value with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`NODE_ENV=production` and `PORT=3103` are already in the image. The API refuses to start in production with a weak secret or an address that is not `https://`.

### App settings

| App | Name | Value |
|---|---|---|
| All three | `API_URL` | Public address of the API |
| Restaurant | `NEXT_PUBLIC_CUSTOMER_APP_URL` | Address of the customer app |
| Admin | `NEXT_PUBLIC_RESTAURANT_APP_URL` | Address of the restaurant app |

## Moving an imported restaurant

Import the same folder again, this time into the live database. It brings the menu, tables and photos, and makes new QR codes. Local orders and guests are not copied. In PowerShell, from `apps/api`:

```powershell
$env:DATABASE_URL = '<live database address>'
pnpm import:restaurant ../../docs/restaurant-import/first-restaurant            # checks only
pnpm import:restaurant ../../docs/restaurant-import/first-restaurant --apply --hosted
Remove-Item Env:DATABASE_URL
```

Then add its owner in the admin app. Photos that are not the restaurant's own need a licence that allows this use, with any required credit shown.

## Checks before each release

`.github/workflows/ci.yml` builds, lints, type-checks and tests every pull request against a fresh database. Merge only when it is green.

Migrations run when the new API starts, while the old one may still be serving. So add columns first and remove old ones in a later release.

## If something goes wrong

- Apps: choose an earlier deployment in Vercel.
- API: redeploy the previous image. Migrations are not undone, which is why they must work with the previous version.
- Data: restore the host's backup. Try this once before the first restaurant goes live.

## Windows program

Once the dashboard has its public address, build the installer for it and give that file to restaurants: see [Licences and the Windows program](MANAGEMENT.md#licences-and-the-windows-program).

Before updating a server that already has restaurants, make a licence key for each one: their dashboards ask for it after the update.
