#!/bin/sh
# Create a staff audit identity and print its id. Enter that id in the kitchen
# dashboard's "Staff user ID" field so batches, temperature logs, payment
# verifications and status changes record who did them.
#
# Usage: scripts/create-staff-user.sh <production|preview> <email> <role>
# Roles: OWNER_ADMIN KITCHEN_MANAGER PRODUCTION PACKING_SHIPPING
#        CUSTOMER_SERVICE ACCOUNTING COMPLIANCE_AUDITOR
set -eu

[ "$#" -eq 3 ] || { sed -n '2,8p' "$0"; exit 1; }
ENVIRONMENT="$1"; EMAIL="$2"; ROLE="$3"
case "$ENVIRONMENT" in production|preview) ;; *) echo "Environment must be production or preview."; exit 1;; esac

COMPOSE="docker compose -p fatu-$ENVIRONMENT --env-file .env.$ENVIRONMENT -f docker-compose.$ENVIRONMENT.yml"
$COMPOSE exec -T "postgres-$ENVIRONMENT" sh -c 'psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v email="$1" -v role="$2"' sh "$EMAIL" "$ROLE" <<'SQL'
INSERT INTO users(email,user_type,staff_role,status,mfa_enabled)
VALUES (:'email','STAFF',:'role'::staff_role,'ACTIVE',false)
ON CONFLICT (email) DO UPDATE SET staff_role=EXCLUDED.staff_role,updated_at=now()
WHERE users.user_type='STAFF'
RETURNING id;
SQL
