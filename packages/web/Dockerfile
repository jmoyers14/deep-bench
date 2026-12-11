FROM oven/bun:1.3 AS builder
WORKDIR /app

# Workspace manifests first so the install layer caches across source changes.
COPY package.json bun.lock bunfig.toml tsconfig.json ./
COPY packages/api/package.json packages/api/
COPY packages/web/package.json packages/web/
RUN bun install --frozen-lockfile

# The web imports only the AppRouter *type* from the api package; vite erases it,
# but the api source is copied so the import resolves the same way it does in dev.
COPY packages/api/ packages/api/
COPY packages/web/ packages/web/

# Both values are public and baked into the bundle at build time. Vite reads
# them from the process env (vite.config.ts exposes the VITE_ and
# CLERK_PUBLISHABLE_ prefixes); the .env file is never copied into the image.
ARG VITE_API_URL
ARG CLERK_PUBLISHABLE_KEY
ENV VITE_API_URL=$VITE_API_URL
ENV CLERK_PUBLISHABLE_KEY=$CLERK_PUBLISHABLE_KEY
RUN bun run --cwd packages/web build

FROM nginx:alpine
COPY --from=builder /app/packages/web/dist /usr/share/nginx/html
COPY packages/web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
