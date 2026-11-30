#!/bin/sh
set -eu
EXPECTED_IP="${EXPECTED_IP:?Export EXPECTED_IP with the real application host address; never use GoDaddy parking IP 15.197.148.33}"
for host in fatukitchens.com preview.fatukitchens.com; do
  printf '\nAuthoritative A record for %s\n' "$host"
  dig +short @NS45.domaincontrol.com "$host" A
  actual="$(dig +short "$host" A | tail -n 1)"
  [ "$actual" = "$EXPECTED_IP" ] || { echo "ERROR: $host resolves to $actual, expected $EXPECTED_IP"; exit 1; }
done
printf '\nwww CNAME\n'
dig +short www.fatukitchens.com CNAME
printf '\nPublic resolver comparison\n'
dig +short @1.1.1.1 fatukitchens.com A
dig +short @8.8.8.8 fatukitchens.com A
printf '\nHTTPS and health\n'
curl --fail --silent --show-error --head https://fatukitchens.com/
curl --fail --silent --show-error https://fatukitchens.com/health
curl --fail --silent --show-error --head https://www.fatukitchens.com/
printf '\nTLS certificate names and dates\n'
echo | openssl s_client -connect fatukitchens.com:443 -servername fatukitchens.com 2>/dev/null | openssl x509 -noout -issuer -subject -dates -ext subjectAltName
echo "Production DNS, HTTPS, redirect, and health checks passed."
