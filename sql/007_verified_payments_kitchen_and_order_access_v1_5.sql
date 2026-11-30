BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS order_operational_state (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  order_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  guest_email text,
  destination_postal_code text NOT NULL,
  order_type text NOT NULL CHECK (order_type IN ('STANDARD','CATERING')),
  amount_due_cents bigint NOT NULL CHECK (amount_due_cents > 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  payment_verification_state text NOT NULL DEFAULT 'PENDING' CHECK (payment_verification_state IN ('PENDING','UNDERPAID','VERIFIED','FAILED','REFUNDED')),
  paid_at timestamptz,
  inventory_reserved_at timestamptz,
  kitchen_capacity_reserved_at timestamptz,
  kitchen_queued_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((payment_verification_state = 'VERIFIED') OR
         (inventory_reserved_at IS NULL AND kitchen_capacity_reserved_at IS NULL AND kitchen_queued_at IS NULL))
);

CREATE INDEX IF NOT EXISTS order_operational_state_customer_idx ON order_operational_state(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_operational_state_guest_idx ON order_operational_state(lower(guest_email), order_number) WHERE guest_email IS NOT NULL;

CREATE TABLE IF NOT EXISTS order_cart_snapshots (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  cart_payload jsonb NOT NULL CHECK (jsonb_typeof(cart_payload) = 'array'),
  customer_preferences jsonb NOT NULL,
  destination_address jsonb NOT NULL,
  quote_payload jsonb NOT NULL,
  dispatch_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('STRIPE','PAYPAL','MANUAL_ZELLE','MANUAL_CASH_APP')),
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  processing_state text NOT NULL DEFAULT 'RECEIVED' CHECK (processing_state IN ('RECEIVED','PROCESSED','IGNORED','FAILED')),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  payload jsonb NOT NULL,
  error_message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS verified_payment_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  webhook_event_id uuid REFERENCES payment_webhook_events(id) ON DELETE SET NULL,
  payment_provider text NOT NULL CHECK (payment_provider IN ('STRIPE','PAYPAL','ZELLE','CASH_APP')),
  provider_transaction_id text NOT NULL,
  amount_verified_cents bigint NOT NULL CHECK (amount_verified_cents > 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verification_source text NOT NULL CHECK (verification_source IN ('SIGNED_WEBHOOK','STAFF_RECONCILIATION')),
  promoted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_provider, provider_transaction_id)
);

CREATE TABLE IF NOT EXISTS fulfillment_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reservation_type text NOT NULL CHECK (reservation_type IN ('INVENTORY','KITCHEN_CAPACITY')),
  reservation_state text NOT NULL DEFAULT 'ACTIVE' CHECK (reservation_state IN ('ACTIVE','RELEASED','CONSUMED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  UNIQUE (order_id, reservation_type)
);

CREATE TABLE IF NOT EXISTS transactional_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  available_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (aggregate_type, aggregate_id, event_type)
);
CREATE INDEX IF NOT EXISTS transactional_outbox_unpublished_idx ON transactional_outbox(available_at, created_at) WHERE published_at IS NULL;

CREATE TABLE IF NOT EXISTS kitchen_queue_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  queue_job_id text NOT NULL UNIQUE,
  stage text NOT NULL DEFAULT 'CONFIRMED' CHECK (stage IN ('CONFIRMED','PREPARING','READY','DISPATCHED','COMPLETED','ON_HOLD')),
  priority integer NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
  rush_requested boolean NOT NULL DEFAULT false,
  capacity_warning boolean NOT NULL DEFAULT false,
  allergy_alert boolean NOT NULL DEFAULT false,
  customer_comment_review_required boolean NOT NULL DEFAULT false,
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kitchen_queue_records_stage_idx ON kitchen_queue_records(stage, priority, queued_at);

CREATE TABLE IF NOT EXISTS kitchen_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kitchen_record_id uuid NOT NULL REFERENCES kitchen_queue_records(id) ON DELETE CASCADE,
  from_stage text,
  to_stage text NOT NULL,
  changed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('PRODUCTION_TICKET_LETTER','PRODUCTION_TICKET_A4','PACKING_LABEL_4X6','PACKING_SLIP')),
  payload jsonb NOT NULL,
  print_state text NOT NULL DEFAULT 'READY' CHECK (print_state IN ('READY','PRINTING','PRINTED','FAILED','CANCELLED')),
  attempts integer NOT NULL DEFAULT 0,
  printer_response jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  printed_at timestamptz,
  UNIQUE (order_id, document_type)
);
-- The original core schema already has a print_jobs table with a narrower
-- document enum and status model. Normalize it here so this migration works
-- both with and without that core table already present.
ALTER TYPE print_document_type ADD VALUE IF NOT EXISTS 'PRODUCTION_TICKET_LETTER';
ALTER TYPE print_document_type ADD VALUE IF NOT EXISTS 'PRODUCTION_TICKET_A4';
ALTER TYPE print_document_type ADD VALUE IF NOT EXISTS 'PACKING_LABEL_4X6';
ALTER TABLE print_jobs
  ADD COLUMN IF NOT EXISTS payload jsonb,
  ADD COLUMN IF NOT EXISTS print_state text NOT NULL DEFAULT 'READY',
  ADD COLUMN IF NOT EXISTS printer_response jsonb;
ALTER TABLE print_jobs DROP CONSTRAINT IF EXISTS print_jobs_print_state_ck;
ALTER TABLE print_jobs ADD CONSTRAINT print_jobs_print_state_ck
  CHECK (print_state IN ('READY','PRINTING','PRINTED','FAILED','CANCELLED'));
CREATE UNIQUE INDEX IF NOT EXISTS print_jobs_order_document_uq
  ON print_jobs(order_id,document_type);
CREATE INDEX IF NOT EXISTS print_jobs_ready_idx ON print_jobs(created_at) WHERE print_state IN ('READY','FAILED');

CREATE TABLE IF NOT EXISTS guest_order_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guest_order_access_tokens_active_idx ON guest_order_access_tokens(order_id, expires_at) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS manual_payment_verification_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manual_payment_intent_id uuid NOT NULL REFERENCES manual_payment_intents(id) ON DELETE CASCADE,
  staff_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  amount_received_cents bigint NOT NULL CHECK (amount_received_cents >= 0),
  provider_transaction_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('UNDERPAID_HOLD','VERIFIED_EXACT','VERIFIED_OVERPAYMENT_REFUND','VERIFIED_OVERPAYMENT_CREDIT','REJECTED')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
