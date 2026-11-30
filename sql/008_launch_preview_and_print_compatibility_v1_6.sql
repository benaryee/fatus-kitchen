BEGIN;

-- Preview and production use separate databases. These columns make the
-- environment visible in operational records and give staff an unmistakable
-- demo marker if a backup is ever restored into the wrong environment.
ALTER TABLE order_operational_state
  ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT 'production',
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

ALTER TABLE order_operational_state
  DROP CONSTRAINT IF EXISTS order_operational_state_environment_ck;
ALTER TABLE order_operational_state
  ADD CONSTRAINT order_operational_state_environment_ck
  CHECK (
    environment IN ('production', 'preview')
    AND (NOT is_demo OR environment = 'preview')
  );

-- The original core migration already defines print_jobs. Migration 007 was
-- intentionally additive, so normalize the core table for the BullMQ print
-- worker instead of relying on CREATE TABLE IF NOT EXISTS.
ALTER TYPE print_document_type ADD VALUE IF NOT EXISTS 'PRODUCTION_TICKET_LETTER';
ALTER TYPE print_document_type ADD VALUE IF NOT EXISTS 'PRODUCTION_TICKET_A4';
ALTER TYPE print_document_type ADD VALUE IF NOT EXISTS 'PACKING_LABEL_4X6';

ALTER TABLE print_jobs
  ADD COLUMN IF NOT EXISTS payload jsonb,
  ADD COLUMN IF NOT EXISTS print_state text NOT NULL DEFAULT 'READY',
  ADD COLUMN IF NOT EXISTS printer_response jsonb;

ALTER TABLE print_jobs
  DROP CONSTRAINT IF EXISTS print_jobs_print_state_ck;
ALTER TABLE print_jobs
  ADD CONSTRAINT print_jobs_print_state_ck
  CHECK (print_state IN ('READY','PRINTING','PRINTED','FAILED','CANCELLED'));

CREATE UNIQUE INDEX IF NOT EXISTS print_jobs_order_document_uq
  ON print_jobs(order_id, document_type);
CREATE INDEX IF NOT EXISTS print_jobs_worker_ready_idx
  ON print_jobs(created_at) WHERE print_state IN ('READY','FAILED');

-- Synthetic payment promotion is accepted only by application code running
-- with APP_ENVIRONMENT=preview and PREVIEW_DEMO_PAYMENT_ENABLED=true.
ALTER TABLE payment_webhook_events
  DROP CONSTRAINT IF EXISTS payment_webhook_events_provider_check;
ALTER TABLE payment_webhook_events
  ADD CONSTRAINT payment_webhook_events_provider_check
  CHECK (provider IN ('STRIPE','PAYPAL','MANUAL_ZELLE','MANUAL_CASH_APP','PREVIEW_DEMO'));

ALTER TABLE verified_payment_promotions
  DROP CONSTRAINT IF EXISTS verified_payment_promotions_payment_provider_check;
ALTER TABLE verified_payment_promotions
  ADD CONSTRAINT verified_payment_promotions_payment_provider_check
  CHECK (payment_provider IN ('STRIPE','PAYPAL','ZELLE','CASH_APP','PREVIEW_DEMO'));

ALTER TABLE verified_payment_promotions
  DROP CONSTRAINT IF EXISTS verified_payment_promotions_verification_source_check;
ALTER TABLE verified_payment_promotions
  ADD CONSTRAINT verified_payment_promotions_verification_source_check
  CHECK (verification_source IN ('SIGNED_WEBHOOK','STAFF_RECONCILIATION','PREVIEW_SYNTHETIC'));

COMMIT;
