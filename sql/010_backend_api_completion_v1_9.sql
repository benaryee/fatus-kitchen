BEGIN;

CREATE TABLE IF NOT EXISTS catalog_live_availability(
  product_slug text PRIMARY KEY REFERENCES catalog_products(slug) ON DELETE CASCADE,
  is_available boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO catalog_live_availability(product_slug,is_available)
VALUES('potato-greens',false)
ON CONFLICT(product_slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS order_placement_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  response_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS payment_session_records(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK(provider IN('STRIPE','PAYPAL')),
  provider_session_id text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  client_payload jsonb NOT NULL DEFAULT'{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,provider_session_id)
);
CREATE INDEX IF NOT EXISTS payment_session_records_order_idx ON payment_session_records(order_id,created_at DESC);

CREATE TABLE IF NOT EXISTS cancellation_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL UNIQUE,
  policy_disposition text NOT NULL CHECK(policy_disposition IN('AUTOMATIC_FULL_REFUND','STAFF_ASSISTED_FULL_REFUND','AUTHORIZED_EXCEPTION_REQUIRED')),
  reason text,
  status text NOT NULL CHECK(status IN('APPROVED','STAFF_REVIEW_REQUIRED','MANUAL_REFUND_REQUIRED','PROCESSING','COMPLETED','FAILED')),
  provider_refund_id text,
  failure_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS cancellation_requests_review_idx ON cancellation_requests(status,created_at) WHERE status IN('STAFF_REVIEW_REQUIRED','MANUAL_REFUND_REQUIRED','FAILED');

CREATE INDEX IF NOT EXISTS manual_payment_intents_active_expiry_idx
  ON manual_payment_intents(expires_at)
  WHERE status IN('PENDING_MANUAL_VERIFICATION','UNDERPAID_PENDING_RESOLUTION');

DO $$
DECLARE constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid='manual_payment_intents'::regclass AND contype='c'
      AND (pg_get_constraintdef(oid) ILIKE '%reserve_inventory%' OR pg_get_constraintdef(oid) ILIKE '%reserve_capacity%' OR pg_get_constraintdef(oid) ILIKE '%kitchen_queued%')
  LOOP EXECUTE format('ALTER TABLE manual_payment_intents DROP CONSTRAINT %I',constraint_name); END LOOP;
END $$;
ALTER TABLE manual_payment_intents ADD CONSTRAINT manual_intent_inventory_confirmed_ck CHECK(reserve_inventory=false OR status IN('PAYMENT_CONFIRMED','PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW'));
ALTER TABLE manual_payment_intents ADD CONSTRAINT manual_intent_capacity_confirmed_ck CHECK(reserve_capacity=false OR status IN('PAYMENT_CONFIRMED','PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW'));
ALTER TABLE manual_payment_intents ADD CONSTRAINT manual_intent_queue_confirmed_ck CHECK(kitchen_queued=false OR status IN('PAYMENT_CONFIRMED','PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW'));

CREATE TABLE IF NOT EXISTS customer_email_verification_tokens(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_email_verification_active_idx ON customer_email_verification_tokens(user_id,expires_at) WHERE consumed_at IS NULL;

COMMIT;
