#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")"

export PWA_VERSION="${1:?Usage: ./deploy.sh <version>}"

COMPOSE_FILE="./docker-compose.prod.yml"

if [ ! -f "$COMPOSE_FILE" ]; then
    echo "Error: Compose file not found: $COMPOSE_FILE"
    exit 1
fi

echo "Pulling image..."
docker compose -f "$COMPOSE_FILE" pull pwa

echo "Deploying..."
docker compose -f "$COMPOSE_FILE" up -d --no-deps pwa

docker compose -f "$COMPOSE_FILE" ps pwa

echo "Deployed version: $PWA_VERSION"
