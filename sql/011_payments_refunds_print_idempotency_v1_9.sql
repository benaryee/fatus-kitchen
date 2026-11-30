BEGIN;

-- A catering order can receive a deposit and a later balance payment. Tie every
-- provider session, manual intent, and verified promotion to one installment so
-- replay protection remains strict without limiting an order to one payment.
ALTER TABLE payment_session_records
  ADD COLUMN IF NOT EXISTS installment_id uuid REFERENCES payment_installments(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS installment_type text,
  ADD COLUMN IF NOT EXISTS requested_amount_cents bigint;

ALTER TABLE manual_payment_intents
  ADD COLUMN IF NOT EXISTS installment_id uuid REFERENCES payment_installments(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS intent_kind text NOT NULL DEFAULT 'INITIAL';

ALTER TABLE manual_payment_intents DROP CONSTRAINT IF EXISTS manual_payment_intents_intent_kind_ck;
ALTER TABLE manual_payment_intents ADD CONSTRAINT manual_payment_intents_intent_kind_ck
  CHECK (intent_kind IN ('INITIAL','CATERING_BALANCE'));

ALTER TABLE verified_payment_promotions
  ADD COLUMN IF NOT EXISTS installment_id uuid REFERENCES payment_installments(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS amount_applied_cents bigint;

UPDATE verified_payment_promotions p
SET installment_id=i.id,
    amount_applied_cents=COALESCE(p.amount_applied_cents,p.amount_verified_cents)
FROM payment_schedules s
JOIN payment_installments i ON i.payment_schedule_id=s.id AND i.sequence_number=1
WHERE s.order_id=p.order_id AND p.installment_id IS NULL;

ALTER TABLE verified_payment_promotions
  DROP CONSTRAINT IF EXISTS verified_payment_promotions_order_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS verified_payment_promotions_installment_uq
  ON verified_payment_promotions(order_id,installment_id)
  WHERE installment_id IS NOT NULL;
ALTER TABLE verified_payment_promotions DROP CONSTRAINT IF EXISTS verified_payment_promotions_amount_applied_ck;
ALTER TABLE verified_payment_promotions ADD CONSTRAINT verified_payment_promotions_amount_applied_ck
  CHECK (amount_applied_cents IS NULL OR amount_applied_cents > 0);

-- One durable refund row per captured payment makes retries observable and
-- keeps provider calls idempotent across process crashes.
CREATE TABLE IF NOT EXISTS payment_refunds(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cancellation_request_id uuid NOT NULL REFERENCES cancellation_requests(id) ON DELETE RESTRICT,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  provider payment_provider NOT NULL,
  amount numeric(12,2) NOT NULL CHECK(amount>0),
  status text NOT NULL DEFAULT 'PENDING' CHECK(status IN('PENDING','PROCESSING','MANUAL_ACTION_REQUIRED','COMPLETED','FAILED')),
  provider_refund_id text,
  manual_reference text,
  failure_message text,
  completed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(cancellation_request_id,payment_id)
);
CREATE INDEX IF NOT EXISTS payment_refunds_action_idx
  ON payment_refunds(status,created_at)
  WHERE status IN('PENDING','MANUAL_ACTION_REQUIRED','FAILED');

ALTER TABLE cancellation_requests
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS refund_total numeric(12,2) NOT NULL DEFAULT 0;

-- Retrying a print job requires an idempotency key. The API claims it before
-- publishing to BullMQ, preventing duplicate physical output on client retries.
CREATE TABLE IF NOT EXISTS print_dispatch_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  print_job_id uuid NOT NULL REFERENCES print_jobs(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL UNIQUE,
  queue_job_id text NOT NULL UNIQUE,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
