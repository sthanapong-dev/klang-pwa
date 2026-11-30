#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")"

VERSION="${1:?Please specify version}"
IMAGE="devfrankz/klung-pwa"

docker build \
  --platform linux/amd64 \
  --build-arg BACKEND_URL="${BACKEND_URL:-http://backend:8000}" \
  --build-arg NEXT_PUBLIC_CLIENT_URL="${NEXT_PUBLIC_CLIENT_URL:-}" \
  -t "$IMAGE:$VERSION" \
  .

docker push "$IMAGE:$VERSION"

echo "Successfully pushed $IMAGE:$VERSION"
