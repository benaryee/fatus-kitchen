#!/bin/sh
set -eu
: "${PREVIEW_PASSWORD:?Set PREVIEW_PASSWORD for Basic Auth verification}"

echo "Container and local health"
curl --fail --silent --show-error http://127.0.0.1:4100/health
curl --fail --silent --show-error --head http://127.0.0.1:3100/owner-review?release=v1.7.1
curl --fail --silent --show-error --user "chef:${PREVIEW_PASSWORD}" --head http://127.0.0.1:8080/owner-review?release=v1.7.1

echo "Public DNS"
getent ahostsv4 preview.fatukitchens.com || true

echo "Public HTTPS"
curl --fail --silent --show-error --user "chef:${PREVIEW_PASSWORD}" --head https://preview.fatukitchens.com/owner-review?release=v1.7.1
