#!/usr/bin/env bash
# Builds and publishes the front to https://battleworld.the-full-stack.com (Cloudflare Worker, static assets only).
# Takes only the two Cloudflare values it needs from .env.prod at the project root; nothing is printed or stored.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE="${ENV_FILE:-../../.env.prod}"
npm run research && npm run build
# For a few minutes some Cloudflare nodes still serve the previous index.html, so its files travel with the new release.
mkdir -p .previous-assets .next-assets && rm -f .next-assets/* && cp dist/assets/* .next-assets/ && cp -n .previous-assets/* dist/assets/ 2>/dev/null || true
value() { sed -nE "s/^(export )?$1=//p" "$ENV_FILE" | tail -1 | tr -d "\r\n\"'"; }
CLOUDFLARE_API_TOKEN=$(value CLOUDFLARE_API_TOKEN) CLOUDFLARE_ACCOUNT_ID=$(value CLOUDFLARE_ACCOUNT_ID) WRANGLER_HIDE_BANNER=true npx -y wrangler@4 deploy "$@"
case " $* " in *" --dry-run "*) ;; *) rm -rf .previous-assets && mv .next-assets .previous-assets ;; esac
