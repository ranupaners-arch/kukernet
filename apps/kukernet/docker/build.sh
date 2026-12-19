#!/bin/bash
# Build the app image locally for this machine's platform.
#
# Usage: build.sh [canary]
#   canary   tag the image as "canary" instead of the app version
#
# The image name comes from APP_IMAGE (default "kukernet").
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
IMAGE="${APP_IMAGE:-kukernet}"

if [ "${1:-production}" == "canary" ]; then
    TAG="canary"
else
    TAG="$(node -p "require('${ROOT}/apps/kukernet/package.json').version")"
fi

echo "Building ${IMAGE}:${TAG}"
docker build --pull --rm -t "${IMAGE}:${TAG}" -f "${ROOT}/Dockerfile" "${ROOT}"
