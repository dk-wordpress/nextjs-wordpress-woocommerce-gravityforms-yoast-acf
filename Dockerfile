# syntax=docker/dockerfile:1.10
#
# Образ фронта: Next.js в режиме standalone (только server.js + нужные node_modules, ~200 МБ).
# Frontend image: Next.js in standalone mode (only server.js + required node_modules, ~200 MB).
#
# Сборка (секреты НЕ попадают в слои образа — монтируются только на время `npm run build`):
# Build (secrets do NOT end up in image layers — they are mounted only during `npm run build`):
#   docker build --secret id=env,src=.env.local -t headless-front .
# Запуск:
# Run:
#   docker run -p 3000:3000 --env-file .env.local headless-front
# Или проще — docker compose up --build (см. docker-compose.yml).
# Or simpler — docker compose up --build (see docker-compose.yml).
#
# Почему секреты нужны при сборке: next build пререндерит страницы и ходит за ними в WordPress
# (WP_URL + Application Password). Аналог в WP — прогрев кэша при деплое.
# Why secrets are needed at build time: next build prerenders pages and fetches them from WordPress
# (WP_URL + Application Password). WP equivalent: warming the cache on deploy.
#
# Multi-stage: три стадии (deps → builder → runner); в финальный образ попадает только runner,
# без исходников, devDependencies и кэша npm.
# Multi-stage: three stages (deps → builder → runner); only runner ends up in the final image,
# without sources, devDependencies or the npm cache.

ARG NODE_VERSION=22-alpine

# ── 1. Зависимости / Dependencies ────────────────────────────
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# .npmrc: include=dev — devDependencies (Tailwind, TypeScript) нужны для сборки.
# .npmrc: include=dev — devDependencies (Tailwind, TypeScript) are needed for the build.
RUN npm ci --no-audit --no-fund

# ── 2. Сборка / Build ────────────────────────────────────────
FROM node:${NODE_VERSION} AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone
# .env.local смонтирован как .env.production.local только на время этой команды.
# .env.local is mounted as .env.production.local only for the duration of this command.
RUN --mount=type=secret,id=env,target=/app/.env.production.local,required=true \
    npm run build

# ── 3. Запуск / Run ──────────────────────────────────────────
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Не root: процесс Next не должен иметь права на весь контейнер.
# Not root: the Next process shouldn't have rights to the whole container.
RUN addgroup -S nodejs -g 1001 && adduser -S nextjs -u 1001 -G nodejs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

# Кэш 'use cache' и ISR лежит в .next/cache — смонтируйте volume, чтобы он переживал рестарт.
# The 'use cache' and ISR cache lives in .next/cache — mount a volume so it survives restarts.
VOLUME ["/app/.next/cache"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1

CMD ["node", "server.js"]
