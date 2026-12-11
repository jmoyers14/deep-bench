# Runs from TypeScript source: Bun transpiles TS itself (including the
# decorator metadata tsyringe needs), so there is no bundle step to break.
FROM oven/bun:1.3
WORKDIR /app

# Workspace manifests first so the install layer caches across source changes.
COPY package.json bun.lock bunfig.toml ./
COPY packages/api/package.json packages/api/
COPY packages/web/package.json packages/web/

# --production: devDependencies (typescript, vite, tailwind) never run here.
RUN bun install --frozen-lockfile --production

COPY tsconfig.json ./
COPY packages/api/ packages/api/

# Cloud Run injects PORT; 8080 is the default for local docker runs.
ENV PORT=8080
EXPOSE 8080
CMD ["bun", "run", "packages/api/src/index.ts"]
