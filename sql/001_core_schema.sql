BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE user_type AS ENUM ('CUSTOMER', 'STAFF');
CREATE TYPE staff_role AS ENUM (
  'OWNER_ADMIN', 'KITCHEN_MANAGER', 'PRODUCTION', 'PACKING_SHIPPING',
  'CUSTOMER_SERVICE', 'ACCOUNTING', 'COMPLIANCE_AUDITOR'
);
CREATE TYPE account_status AS ENUM ('PENDING', 'ACTIVE', 'LOCKED', 'DISABLED');
CREATE TYPE order_type AS ENUM ('STANDARD', 'CATERING');
CREATE TYPE order_status AS ENUM (
  'AWAITING_PAYMENT', 'PAYMENT_REVIEW', 'PAID_CAPACITY_EXCEPTION',
  'CONFIRMED', 'PREPARING', 'READY', 'SHIPPED', 'COMPLETED',
  'CANCELLATION_REQUESTED', 'CANCELLED', 'ON_HOLD'
);
CREATE TYPE payment_status AS ENUM (
  'UNPAID', 'PROCESSING', 'REVIEW_PENDING', 'DEPOSIT_PAID',
  'BALANCE_DUE', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED'
);
CREATE TYPE payment_plan_type AS ENUM ('FULL_UPFRONT', 'CATERING_50_50');
CREATE TYPE payment_installment_type AS ENUM ('FULL', 'DEPOSIT', 'BALANCE');
CREATE TYPE payment_provider AS ENUM ('STRIPE', 'PAYPAL', 'ZELLE', 'CASH_APP');
CREATE TYPE payment_method_type AS ENUM ('CARD', 'APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL', 'MANUAL');
CREATE TYPE payment_transaction_status AS ENUM (
  'CREATED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REVIEW_PENDING',
  'PARTIALLY_REFUNDED', 'REFUNDED', 'CANCELLED'
);
CREATE TYPE manual_reconciliation_status AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');
CREATE TYPE selection_type AS ENUM ('PROTEIN', 'SIDE', 'HEAT', 'VEGETABLE', 'SIZE', 'OTHER');
CREATE TYPE allergy_risk_level AS ENUM ('NONE', 'REVIEW', 'HIGH');
CREATE TYPE allergy_review_status AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE fulfillment_schedule_type AS ENUM ('STANDARD', 'CATERING');
CREATE TYPE rush_status AS ENUM ('NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE delay_status AS ENUM ('ON_TIME', 'AT_RISK', 'DELAYED');
CREATE TYPE batch_status AS ENUM (
  'PLANNED', 'IN_PRODUCTION', 'COOLING', 'FREEZING',
  'RELEASED', 'QUARANTINED', 'DISPOSED'
);
CREATE TYPE temperature_event_type AS ENUM ('RECEIVING', 'COOK', 'COOL', 'FREEZE', 'STORAGE', 'PACK_OUT');
CREATE TYPE webhook_processing_status AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'DEAD_LETTER');
CREATE TYPE outbox_status AS ENUM ('PENDING', 'PUBLISHED', 'FAILED');
CREATE TYPE print_document_type AS ENUM ('PRODUCTION_TICKET', 'PACKING_LABEL', 'CARRIER_LABEL', 'PACKING_SLIP');
CREATE TYPE print_job_status AS ENUM ('QUEUED', 'RENDERING', 'READY', 'PRINTING', 'PRINTED', 'FAILED');

CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE,
  password_hash text,
  user_type user_type NOT NULL,
  staff_role staff_role,
  status account_status NOT NULL DEFAULT 'PENDING',
  email_verified_at timestamptz,
  mfa_enabled boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_staff_role_ck CHECK (
    (user_type = 'STAFF' AND staff_role IS NOT NULL) OR
    (user_type = 'CUSTOMER' AND staff_role IS NULL)
  ),
  CONSTRAINT users_staff_mfa_ck CHECK (user_type <> 'STAFF' OR mfa_enabled)
);

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  email citext NOT NULL,
  phone text NOT NULL,
  is_guest boolean NOT NULL DEFAULT true,
  marketing_consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_account_ck CHECK ((user_id IS NULL) = is_guest)
);
CREATE INDEX customers_email_idx ON customers(email);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  order_type order_type NOT NULL,
  status order_status NOT NULL DEFAULT 'AWAITING_PAYMENT',
  payment_status payment_status NOT NULL DEFAULT 'UNPAID',
  payment_plan payment_plan_type NOT NULL,
  currency char(3) NOT NULL DEFAULT 'USD',
  merchandise_subtotal numeric(12,2) NOT NULL,
  discount_total numeric(12,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  shipping_total numeric(12,2) NOT NULL DEFAULT 0,
  tip_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL,
  qualifying_total numeric(12,2) NOT NULL,
  customer_comments text,
  rush_requested boolean NOT NULL DEFAULT false,
  placed_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_money_nonnegative_ck CHECK (
    merchandise_subtotal >= 0 AND discount_total >= 0 AND tax_total >= 0
    AND shipping_total >= 0 AND tip_total >= 0 AND grand_total >= 0
  ),
  CONSTRAINT orders_minimum_ck CHECK (qualifying_total >= 160.00),
  CONSTRAINT orders_currency_ck CHECK (currency = 'USD'),
  CONSTRAINT orders_plan_ck CHECK (
    (order_type = 'STANDARD' AND payment_plan = 'FULL_UPFRONT') OR
    (order_type = 'CATERING' AND payment_plan = 'CATERING_50_50')
  )
);
CREATE INDEX orders_customer_idx ON orders(customer_id, created_at DESC);
CREATE INDEX orders_dashboard_idx ON orders(status, placed_at);
CREATE INDEX orders_payment_status_idx ON orders(payment_status, placed_at);

CREATE TABLE order_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  address_type text NOT NULL CHECK (address_type IN ('SHIPPING', 'BILLING')),
  recipient_name text NOT NULL,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state_code char(2) NOT NULL,
  postal_code text NOT NULL,
  country_code char(2) NOT NULL DEFAULT 'US' CHECK (country_code = 'US'),
  phone text,
  carrier_standardized jsonb,
  validation_reference text,
  is_po_box boolean NOT NULL DEFAULT false,
  is_military boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, address_type),
  CONSTRAINT order_addresses_contiguous_us_ck CHECK (
    state_code IN (
      'AL','AZ','AR','CA','CO','CT','DE','FL','GA','ID','IL','IN','IA','KS',
      'KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
      'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT',
      'VT','VA','WA','WV','WI','WY','DC'
    ) AND NOT is_po_box AND NOT is_military
  )
);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid,
  variant_id uuid,
  product_name_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  description_snapshot text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_base_price numeric(12,2) NOT NULL CHECK (unit_base_price >= 0),
  option_price_total numeric(12,2) NOT NULL DEFAULT 0,
  unit_final_price numeric(12,2) NOT NULL CHECK (unit_final_price >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  serving_size_snapshot text,
  customer_instructions text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_order_idx ON order_items(order_id);

CREATE TABLE order_item_selections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  option_value_id uuid,
  selection_type selection_type NOT NULL,
  group_name_snapshot text NOT NULL,
  value_name_snapshot text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  price_adjustment numeric(12,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX order_item_selections_item_idx ON order_item_selections(order_item_id, sort_order);

CREATE TABLE order_item_allergy_declarations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE CASCADE,
  has_declared_allergy boolean NOT NULL,
  customer_allergy_text text,
  acknowledgement_version text NOT NULL,
  acknowledged_at timestamptz NOT NULL,
  risk_level allergy_risk_level NOT NULL DEFAULT 'NONE',
  review_status allergy_review_status NOT NULL DEFAULT 'NOT_REQUIRED',
  reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text,
  recipe_allergens_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  label_allergens_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT allergy_text_required_ck CHECK (
    NOT has_declared_allergy OR length(trim(customer_allergy_text)) > 0
  ),
  CONSTRAINT allergy_review_state_ck CHECK (
    (has_declared_allergy AND review_status IN ('PENDING', 'APPROVED', 'REJECTED')) OR
    (NOT has_declared_allergy AND review_status = 'NOT_REQUIRED')
  )
);

CREATE TABLE payment_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  schedule_type payment_plan_type NOT NULL,
  order_total numeric(12,2) NOT NULL CHECK (order_total >= 160.00),
  required_to_confirm numeric(12,2) NOT NULL CHECK (required_to_confirm > 0),
  balance_remaining numeric(12,2) NOT NULL CHECK (balance_remaining >= 0),
  status payment_status NOT NULL DEFAULT 'UNPAID',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payment_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_schedule_id uuid NOT NULL REFERENCES payment_schedules(id) ON DELETE RESTRICT,
  installment_type payment_installment_type NOT NULL,
  sequence_number integer NOT NULL CHECK (sequence_number > 0),
  amount_due numeric(12,2) NOT NULL CHECK (amount_due > 0),
  due_at timestamptz,
  status payment_status NOT NULL DEFAULT 'UNPAID',
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_schedule_id, sequence_number),
  UNIQUE (payment_schedule_id, installment_type)
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  installment_id uuid NOT NULL REFERENCES payment_installments(id) ON DELETE RESTRICT,
  provider payment_provider NOT NULL,
  method_type payment_method_type NOT NULL,
  status payment_transaction_status NOT NULL DEFAULT 'CREATED',
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  provider_transaction_id text,
  provider_customer_id text,
  idempotency_key text NOT NULL UNIQUE,
  is_manual boolean NOT NULL DEFAULT false,
  captured_at timestamptz,
  failure_code text,
  failure_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_manual_provider_ck CHECK (
    is_manual = (provider IN ('ZELLE', 'CASH_APP'))
  ),
  CONSTRAINT payments_manual_method_ck CHECK (
    (is_manual AND method_type = 'MANUAL') OR NOT is_manual
  )
);
CREATE UNIQUE INDEX payments_provider_tx_uq
  ON payments(provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;
CREATE INDEX payments_order_idx ON payments(order_id, created_at DESC);

CREATE TABLE manual_payment_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
  channel payment_provider NOT NULL CHECK (channel IN ('ZELLE', 'CASH_APP')),
  expected_amount numeric(12,2) NOT NULL CHECK (expected_amount > 0),
  business_account_reference text NOT NULL,
  customer_sender_name text NOT NULL,
  customer_reference text,
  verification_status manual_reconciliation_status NOT NULL DEFAULT 'PENDING',
  verified_amount numeric(12,2),
  verified_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  secondary_approval_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE fulfillment_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  schedule_type fulfillment_schedule_type NOT NULL,
  minimum_lead_hours integer NOT NULL,
  earliest_eligible_at timestamptz NOT NULL,
  requested_ship_date date,
  committed_prep_start_at timestamptz,
  committed_freeze_by_at timestamptz,
  committed_pack_at timestamptz,
  committed_ship_at timestamptz,
  estimated_delivery_at timestamptz,
  rush_requested boolean NOT NULL DEFAULT false,
  rush_status rush_status NOT NULL DEFAULT 'NOT_REQUESTED',
  rush_approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  delay_status delay_status NOT NULL DEFAULT 'ON_TIME',
  delay_reason text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fulfillment_lead_ck CHECK (
    (schedule_type = 'STANDARD' AND minimum_lead_hours = 48) OR
    (schedule_type = 'CATERING' AND minimum_lead_hours = 96)
  )
);
CREATE INDEX fulfillment_schedule_queue_idx ON fulfillment_schedules(committed_ship_at, delay_status);

CREATE TABLE production_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  traceability_lot_code text NOT NULL UNIQUE,
  recipe_version_id uuid,
  recipe_name_snapshot text NOT NULL,
  status batch_status NOT NULL DEFAULT 'PLANNED',
  planned_quantity numeric(12,3) NOT NULL CHECK (planned_quantity > 0),
  actual_quantity numeric(12,3) CHECK (actual_quantity >= 0),
  unit text NOT NULL,
  prepared_at timestamptz,
  prepared_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  freeze_started_at timestamptz,
  freeze_completed_at timestamptz,
  best_if_used_by_date date,
  use_by_date date,
  released_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  released_at timestamptz,
  quarantine_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT batch_release_ck CHECK (
    status <> 'RELEASED' OR (released_by_user_id IS NOT NULL AND released_at IS NOT NULL)
  ),
  CONSTRAINT batch_quarantine_ck CHECK (
    status <> 'QUARANTINED' OR length(trim(quarantine_reason)) > 0
  ),
  CONSTRAINT batch_freeze_time_ck CHECK (
    freeze_completed_at IS NULL OR
    (freeze_started_at IS NOT NULL AND freeze_completed_at >= freeze_started_at)
  )
);

CREATE TABLE batch_temperature_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  production_batch_id uuid NOT NULL REFERENCES production_batches(id) ON DELETE RESTRICT,
  event_type temperature_event_type NOT NULL,
  measured_temperature_f numeric(6,2) NOT NULL,
  measured_at timestamptz NOT NULL,
  equipment_id text,
  recorded_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  within_limit boolean NOT NULL,
  corrective_action text,
  supervisor_reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  supervisor_reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT temperature_corrective_action_ck CHECK (
    within_limit OR length(trim(corrective_action)) > 0
  )
);
CREATE INDEX batch_temperature_logs_batch_idx
  ON batch_temperature_logs(production_batch_id, measured_at);

CREATE TABLE order_item_batch_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE RESTRICT,
  production_batch_id uuid NOT NULL REFERENCES production_batches(id) ON DELETE RESTRICT,
  quantity_allocated numeric(12,3) NOT NULL CHECK (quantity_allocated > 0),
  package_identifier text NOT NULL,
  packed_at timestamptz,
  packed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_item_id, production_batch_id, package_identifier)
);
CREATE INDEX allocations_batch_idx ON order_item_batch_allocations(production_batch_id);

CREATE TABLE order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  previous_status order_status,
  new_status order_status NOT NULL,
  changed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_history_order_idx ON order_status_history(order_id, created_at);

CREATE TABLE webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider payment_provider NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  signature_valid boolean NOT NULL,
  processing_status webhook_processing_status NOT NULL DEFAULT 'RECEIVED',
  sanitized_payload jsonb NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  processed_at timestamptz,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  status outbox_status NOT NULL DEFAULT 'PENDING',
  attempt_count integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_pending_idx ON outbox_events(status, available_at);

CREATE TABLE print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  production_batch_id uuid REFERENCES production_batches(id) ON DELETE RESTRICT,
  document_type print_document_type NOT NULL,
  template_version text NOT NULL,
  printer_id text,
  artifact_storage_key text,
  sha256_checksum text,
  requested_copies integer NOT NULL DEFAULT 1 CHECK (requested_copies > 0),
  status print_job_status NOT NULL DEFAULT 'QUEUED',
  attempt_count integer NOT NULL DEFAULT 0,
  last_error text,
  printed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX print_jobs_queue_idx ON print_jobs(status, created_at);

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER customers_updated_at BEFORE UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payment_schedules_updated_at BEFORE UPDATE ON payment_schedules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payment_installments_updated_at BEFORE UPDATE ON payment_installments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER manual_reconciliations_updated_at BEFORE UPDATE ON manual_payment_reconciliations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER fulfillment_schedules_updated_at BEFORE UPDATE ON fulfillment_schedules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER production_batches_updated_at BEFORE UPDATE ON production_batches
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER webhook_events_updated_at BEFORE UPDATE ON webhook_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER outbox_events_updated_at BEFORE UPDATE ON outbox_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER print_jobs_updated_at BEFORE UPDATE ON print_jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
