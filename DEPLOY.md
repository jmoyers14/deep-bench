# Deploying Deep Bench

Two Cloud Run services in project `deep-bench-517403` (`us-central1`), deployed
by `./deploy.sh` from the repo root:

- `deep-bench-api`: the Bun server (tRPC, webhook, MCP), run from TypeScript
  source. Port 8080.
- `deep-bench-web`: the Vite build served by nginx with an SPA fallback.
  Port 8080.

Images are built locally for `linux/amd64` (emulated on Apple Silicon, so
slower) and pushed to Artifact Registry repo `deep-bench`, tagged with the git
short SHA (`-dirty` if the tree has uncommitted changes) and `latest`.

## One-time setup (already done)

```sh
gcloud config configurations create deep-bench
gcloud auth login jmoyers14@gmail.com
gcloud config set account jmoyers14@gmail.com
gcloud config set project deep-bench-517403
gcloud config set run/region us-central1
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com
gcloud artifacts repositories create deep-bench \
  --repository-format docker --location us-central1
# plus roles/secretmanager.secretAccessor for the default compute service account
```

`deploy.sh` activates the `deep-bench` configuration itself and **aborts unless
the active account and project are exactly the ones above**, so it can't deploy
into another project. It does not enable APIs or create the repository; it
fails early if the repository is missing.

## Deploy

```sh
./deploy.sh
```

In order, it:

1. Activates the configuration and checks the account/project guard.
2. Checks that `CLERK_PUBLISHABLE_KEY` is set and the repository exists, and
   configures Docker auth for Artifact Registry.
3. Creates any missing Secret Manager secret from the root `.env`.
4. Builds, pushes and deploys the API with `WEB_URL` (its one CORS origin) and
   the three secrets mounted as env vars.
5. Builds the web with the API's URL and the publishable key baked in, then
   pushes and deploys it.
6. On the first deploy only, points the API's `WEB_URL` at the real web URL
   (the API starts with a placeholder because the web doesn't exist yet).
   Cloud Run URLs are stable, so later deploys pass the right origin from the
   start.

Both services are `--allow-unauthenticated`: the browser and the SMS webhook
reach the API without Google credentials. The API guards itself with Clerk
tokens and webhook signatures.

## Configuration

Everything comes from the root `.env` (a shell env var of the same name wins):

| Value                   | Where it goes                                                |
| ----------------------- | ------------------------------------------------------------ |
| `CLERK_PUBLISHABLE_KEY` | Build arg, baked into the web bundle (public by design)      |
| `CLERK_SECRET_KEY`      | Secret `clerk-secret-key`, mounted into the API              |
| `MONGODB_URI`           | Secret `mongodb-uri`, mounted into the API                   |
| `ANTHROPIC_API_KEY`     | Secret `anthropic-api-key`, mounted into the API             |
| API URL                 | Build arg `VITE_API_URL`, read from the deployed API service |
| Web URL                 | API env `WEB_URL`, read from the deployed web service        |

Secrets are created from `.env` **only when missing**. Changing `.env` later
does not update them; rotate explicitly, then redeploy:

```sh
printf '%s' 'NEW_VALUE' | gcloud secrets versions add mongodb-uri \
  --data-file=- --project deep-bench-517403
./deploy.sh
```

**Atlas network access:** Cloud Run egresses from dynamic IPs, so the Atlas
cluster must allow `0.0.0.0/0`.

**Clerk:** the publishable key decides which Clerk instance the web talks to. A
production Clerk instance only works on the domains configured for it.

## Building the images locally

```sh
docker build --platform linux/amd64 -f packages/api/Dockerfile -t deep-bench-api .
docker build --platform linux/amd64 -f packages/web/Dockerfile \
  --build-arg VITE_API_URL=http://localhost:3000 \
  --build-arg CLERK_PUBLISHABLE_KEY=pk_test_... -t deep-bench-web .
```
