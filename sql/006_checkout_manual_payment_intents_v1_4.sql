BEGIN;
CREATE TABLE IF NOT EXISTS manual_payment_intents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 idempotency_key text NOT NULL UNIQUE,
 order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
 method text NOT NULL CHECK(method IN('ZELLE','CASH_APP')),
 status text NOT NULL CHECK(status IN('PENDING_MANUAL_VERIFICATION','UNDERPAID_PENDING_RESOLUTION','PAYMENT_CONFIRMED','PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW','EXPIRED','CANCELLED')),
 order_type text NOT NULL CHECK(order_type IN('STANDARD','CATERING')),
 qualifying_total_cents bigint NOT NULL CHECK(qualifying_total_cents>=16000),
 amount_due_cents bigint NOT NULL CHECK(amount_due_cents>0),
 received_amount_cents bigint CHECK(received_amount_cents>=0),
 currency char(3) NOT NULL DEFAULT'USD' CHECK(currency='USD'),
 customer_payload jsonb NOT NULL,
 cart_payload jsonb NOT NULL,
 tax_quote_id text NOT NULL,
 provider_transaction_id text UNIQUE,
 expires_at timestamptz NOT NULL,
 verified_at timestamptz,
 verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
 reserve_inventory boolean NOT NULL DEFAULT false CHECK(reserve_inventory=false OR status='PAYMENT_CONFIRMED'),
 reserve_capacity boolean NOT NULL DEFAULT false CHECK(reserve_capacity=false OR status='PAYMENT_CONFIRMED'),
 kitchen_queued boolean NOT NULL DEFAULT false CHECK(kitchen_queued=false OR status='PAYMENT_CONFIRMED'),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS manual_payment_intents_pending_expiry_idx ON manual_payment_intents(expires_at) WHERE status='PENDING_MANUAL_VERIFICATION';
COMMIT;
