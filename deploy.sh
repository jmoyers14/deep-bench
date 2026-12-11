#!/bin/bash
set -euo pipefail

# Deploys Deep Bench to Cloud Run: deep-bench-api (Bun) and deep-bench-web
# (nginx). Modeled on Landscape's deploy.sh. See DEPLOY.md.

# ── Target ───────────────────────────────────────────────────────────────────
# These pin the deploy to the personal account and project, so it can never hit
# a work project.
CONFIG="deep-bench"          # gcloud configuration holding the personal account
PROJECT="deep-bench-517403"  # GCP project ID
ACCOUNT="jmoyers14@gmail.com"
REGION="us-central1"

REPO="deep-bench"            # Artifact Registry repository (created outside this script)
REGISTRY="$REGION-docker.pkg.dev/$PROJECT/$REPO"
API_SERVICE="deep-bench-api"
WEB_SERVICE="deep-bench-web"

# Secret Manager secret names, keyed by the env var the API reads.
CLERK_SECRET_NAME="clerk-secret-key"
MONGO_SECRET_NAME="mongodb-uri"
ANTHROPIC_SECRET_NAME="anthropic-api-key"

ENV_FILE=".env"

cd "$(dirname "$0")"

# ── Safety guard ─────────────────────────────────────────────────────────────
# Activate the configuration and refuse to go on unless the active account and
# project match exactly.
echo "Activating gcloud configuration: $CONFIG"
gcloud config configurations activate "$CONFIG" >/dev/null

ACTIVE_ACCOUNT=$(gcloud config get-value account 2>/dev/null)
ACTIVE_PROJECT=$(gcloud config get-value project 2>/dev/null)
if [ "$ACTIVE_ACCOUNT" != "$ACCOUNT" ] || [ "$ACTIVE_PROJECT" != "$PROJECT" ]; then
  echo "ERROR: Active account/project does not match the deploy target." >&2
  echo "  expected: $ACCOUNT / $PROJECT" >&2
  echo "  active:   $ACTIVE_ACCOUNT / $ACTIVE_PROJECT" >&2
  echo "Run the one-time setup in DEPLOY.md, then retry." >&2
  exit 1
fi
echo "Deploying as $ACTIVE_ACCOUNT to $ACTIVE_PROJECT ($REGION)"

# ── Helpers ──────────────────────────────────────────────────────────────────
# A value from the shell environment, else from the root .env (the same source
# local dev reads). Empty if neither has it.
env_value() {
  local name="$1"
  if [ -n "${!name:-}" ]; then
    printf '%s' "${!name}"
    return
  fi
  grep -E "^$name=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2- || true
}

service_url() {
  gcloud run services describe "$1" \
    --project "$PROJECT" --region "$REGION" --format "value(status.url)" 2>/dev/null || true
}

# Creates the secret from .env on first run only. Later runs leave the stored
# value alone; rotate with `gcloud secrets versions add` (DEPLOY.md). The
# runtime service account's accessor role was granted at project level during
# setup, so no per-secret binding is needed here.
ensure_secret() {
  local secret_name="$1" env_var="$2"
  if gcloud secrets describe "$secret_name" --project "$PROJECT" >/dev/null 2>&1; then
    return
  fi
  local value
  value=$(env_value "$env_var")
  if [ -z "$value" ]; then
    echo "ERROR: secret '$secret_name' missing and $env_var not in env or $ENV_FILE." >&2
    exit 1
  fi
  echo "Creating Secret Manager secret: $secret_name"
  printf '%s' "$value" | gcloud secrets create "$secret_name" \
    --project "$PROJECT" --replication-policy automatic --data-file=- >/dev/null
}

# ── Preflight (before the slow builds) ───────────────────────────────────────
# The publishable key is public by design: it is baked into the web bundle.
CLERK_PUBLISHABLE_KEY_VALUE=$(env_value CLERK_PUBLISHABLE_KEY)
if [ -z "$CLERK_PUBLISHABLE_KEY_VALUE" ]; then
  echo "ERROR: CLERK_PUBLISHABLE_KEY not set (env or $ENV_FILE)." >&2
  exit 1
fi

if ! gcloud artifacts repositories describe "$REPO" \
    --project "$PROJECT" --location "$REGION" >/dev/null 2>&1; then
  echo "ERROR: Artifact Registry repository '$REPO' not found in $REGION." >&2
  exit 1
fi
gcloud auth configure-docker "$REGION-docker.pkg.dev" --quiet >/dev/null

# Tag images by commit as well as :latest, so a Cloud Run revision traces back
# to the commit it was built from.
GIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
if ! git diff --quiet 2>/dev/null || ! git diff --cached --quiet 2>/dev/null; then
  GIT_SHA="$GIT_SHA-dirty"
fi
API_IMAGE="$REGISTRY/api:$GIT_SHA"
WEB_IMAGE="$REGISTRY/web:$GIT_SHA"
echo "Building commit $GIT_SHA"

ensure_secret "$CLERK_SECRET_NAME" CLERK_SECRET_KEY
ensure_secret "$MONGO_SECRET_NAME" MONGODB_URI
ensure_secret "$ANTHROPIC_SECRET_NAME" ANTHROPIC_API_KEY
API_SECRETS="CLERK_SECRET_KEY=$CLERK_SECRET_NAME:latest"
API_SECRETS="$API_SECRETS,MONGODB_URI=$MONGO_SECRET_NAME:latest"
API_SECRETS="$API_SECRETS,ANTHROPIC_API_KEY=$ANTHROPIC_SECRET_NAME:latest"

# ── API ──────────────────────────────────────────────────────────────────────
# The API allows one CORS origin (WEB_URL). A Cloud Run URL is stable across
# deploys, so reuse the web's URL if it exists; only the first deploy starts
# with a placeholder, corrected once the web service exists.
EXISTING_WEB_URL=$(service_url "$WEB_SERVICE")
API_WEB_URL="${EXISTING_WEB_URL:-https://placeholder.example.com}"
echo "API will allow web origin: $API_WEB_URL"

echo "Building API image..."
docker build --platform linux/amd64 \
  -t "$API_IMAGE" -t "$REGISTRY/api:latest" \
  -f packages/api/Dockerfile .

echo "Pushing API image..."
docker push "$API_IMAGE"
docker push "$REGISTRY/api:latest"

# --allow-unauthenticated: the browser and the SMS webhook call it without
# Google credentials; Clerk tokens and webhook signatures guard it in-app.
echo "Deploying API to Cloud Run..."
gcloud run deploy "$API_SERVICE" \
  --image "$API_IMAGE" \
  --project "$PROJECT" \
  --region "$REGION" \
  --allow-unauthenticated \
  --set-env-vars WEB_URL="$API_WEB_URL" \
  --set-secrets "$API_SECRETS"

API_URL=$(service_url "$API_SERVICE")
echo "API deployed at: $API_URL"

# ── Web ──────────────────────────────────────────────────────────────────────
echo "Building web image (VITE_API_URL=$API_URL)..."
docker build --platform linux/amd64 \
  --build-arg VITE_API_URL="$API_URL" \
  --build-arg CLERK_PUBLISHABLE_KEY="$CLERK_PUBLISHABLE_KEY_VALUE" \
  -t "$WEB_IMAGE" -t "$REGISTRY/web:latest" \
  -f packages/web/Dockerfile .

echo "Pushing web image..."
docker push "$WEB_IMAGE"
docker push "$REGISTRY/web:latest"

echo "Deploying web to Cloud Run..."
gcloud run deploy "$WEB_SERVICE" \
  --image "$WEB_IMAGE" \
  --project "$PROJECT" \
  --region "$REGION" \
  --allow-unauthenticated

WEB_URL=$(service_url "$WEB_SERVICE")
echo "Web deployed at: $WEB_URL"

# ── Point the API's CORS at the real web origin (first deploy only) ──────────
# --update-env-vars touches only WEB_URL and leaves the secrets as they are.
if [ "$WEB_URL" != "$API_WEB_URL" ]; then
  echo "Web origin changed; updating API WEB_URL=$WEB_URL..."
  gcloud run services update "$API_SERVICE" \
    --project "$PROJECT" --region "$REGION" \
    --update-env-vars WEB_URL="$WEB_URL" >/dev/null
fi

echo ""
echo "Deploy complete ($GIT_SHA)"
echo "  API: $API_URL"
echo "  Web: $WEB_URL"
