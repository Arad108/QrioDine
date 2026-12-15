# Build from the repository root: docker build -f apps/api/Dockerfile -t qriodine-api .
FROM node:24-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install --global pnpm@10.33.0

WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api ./apps/api
RUN pnpm install --frozen-lockfile --filter @qriodine/api \
  && pnpm --filter @qriodine/api exec prisma generate \
  && pnpm --filter @qriodine/api build

WORKDIR /repo/apps/api
ENV NODE_ENV=production PORT=3103
EXPOSE 3103
USER node
# Migrations first. Prisma takes a lock, so several instances may start together.
# FIRST_ADMIN_EMAIL is for hosts without a terminal: it makes the first admin and writes a
# new password to the log at each start, until an admin has signed in.
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && { [ -z \"$FIRST_ADMIN_EMAIL\" ] || node --import tsx prisma/create-admin.ts \"$FIRST_ADMIN_EMAIL\" --until-used || true; } && exec node dist/main.js"]
