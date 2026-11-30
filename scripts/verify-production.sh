#!/bin/sh
set -eu

ENV_FILE="${1:-.env.production}"
./scripts/validate-production-env.sh "$ENV_FILE"
EXPECTED_IP="$(sed -n 's/^REAL_VPS_PUBLIC_IP=//p' "$ENV_FILE" | tail -n 1)"

echo "Local application health"
curl --fail --silent --show-error http://127.0.0.1:4100/health
curl --fail --silent --show-error --head http://127.0.0.1:3100/

echo "Authoritative and public DNS"
AUTH="$(dig +short @NS45.domaincontrol.com fatukitchens.com A | tail -n 1)"
PUBLIC="$(dig +short @1.1.1.1 fatukitchens.com A | tail -n 1)"
[ "$AUTH" = "$EXPECTED_IP" ] || { echo "ERROR: authoritative DNS is $AUTH, expected $EXPECTED_IP"; exit 1; }
[ "$PUBLIC" = "$EXPECTED_IP" ] || { echo "ERROR: public DNS is $PUBLIC, expected $EXPECTED_IP"; exit 1; }

echo "HTTPS, canonical redirect, and certificate"
curl --fail --silent --show-error --head https://fatukitchens.com/
curl --fail --silent --show-error https://fatukitchens.com/health
curl --fail --silent --show-error --head https://www.fatukitchens.com/
echo | openssl s_client -connect fatukitchens.com:443 -servername fatukitchens.com 2>/dev/null | openssl x509 -noout -issuer -subject -dates -ext subjectAltName
echo "Production DNS, HTTPS, and health checks passed."
