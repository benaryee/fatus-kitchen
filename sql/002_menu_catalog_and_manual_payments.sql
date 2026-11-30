BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS catalog_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  photo_menu_page smallint NOT NULL CHECK (photo_menu_page IN (1, 2)),
  publication_status text NOT NULL CHECK (publication_status IN ('DRAFT', 'ACTIVE', 'AVAILABILITY_APPROVAL_REQUIRED', 'INACTIVE')),
  tier_eligibility_review_required boolean NOT NULL DEFAULT true,
  allergen_review_status text NOT NULL DEFAULT 'PENDING' CHECK (allergen_review_status IN ('PENDING', 'APPROVED')),
  requires_availability_approval boolean NOT NULL DEFAULT false,
  availability_message text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS catalog_product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('MIXED_MEAT', 'SEAFOOD')),
  tray_size text NOT NULL CHECK (tray_size IN ('FULL', 'HALF')),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  is_active boolean NOT NULL DEFAULT false,
  servings_min integer,
  servings_max integer,
  net_weight_oz numeric(8,2),
  pan_dimensions text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, tier, tray_size)
);

CREATE TABLE IF NOT EXISTS catalog_checkout_rules (
  rule_key text PRIMARY KEY,
  rule_value jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shipping_profiles (
  code text PRIMARY KEY,
  carrier text NOT NULL,
  description text NOT NULL,
  ship_weekday smallint NOT NULL CHECK (ship_weekday BETWEEN 1 AND 7),
  flat_rate numeric(12,2) NOT NULL CHECK (flat_rate >= 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  counts_toward_minimum boolean NOT NULL DEFAULT true,
  cutoff_timezone text NOT NULL,
  cutoff_rule jsonb,
  destination_policy jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz
);

CREATE TABLE IF NOT EXISTS manual_payment_methods (
  code text PRIMARY KEY CHECK (code IN ('ZELLE', 'CASH_APP')),
  display_name text NOT NULL,
  verified_identifiers jsonb NOT NULL,
  customer_instructions jsonb NOT NULL,
  qr_asset_key text,
  payment_url text,
  reconciliation_required boolean NOT NULL DEFAULT true,
  reserve_inventory_while_pending boolean NOT NULL DEFAULT false,
  reserve_capacity_while_pending boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

WITH seed(slug, name, page, status, approval, message, metadata) AS (
  VALUES
    ('palm-butter','Palm Butter',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('chicken-gravy','Chicken Gravy',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('cabbage-stew','Cabbage Stew',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('kidney-beans','Kidney Beans',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('potato-greens','Potato Greens',1,'AVAILABILITY_APPROVAL_REQUIRED',true,'Contact Fatu''s Kitchen before ordering or paying. Fresh potato greens are not always available in Texas.','{}'::jsonb),
    ('beans-torboghee','Beans Torboghee',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('okra-sauce','Okra Sauce',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('goat-pepper-soup','Goat Pepper Soup',1,'DRAFT',false,NULL,'{}'::jsonb),
    ('collard-greens','Collard Greens',2,'DRAFT',false,NULL,'{}'::jsonb),
    ('palava-sauce','Palava Sauce',2,'DRAFT',false,NULL,'{}'::jsonb),
    ('kittley-torborgee','Kittley Torborgee',2,'DRAFT',false,NULL,'{}'::jsonb),
    ('fried-rice','Fried Rice',2,'DRAFT',false,NULL,'{}'::jsonb),
    ('pepper-crab','Pepper Crab',2,'DRAFT',false,NULL,'{"allergen_review_hints":["CRUSTACEAN_SHELLFISH"]}'::jsonb),
    ('egusi-soup','Egusi Soup',2,'DRAFT',false,NULL,'{"allergen_review_hints":["RECIPE_AND_CROSS_CONTACT_REVIEW"]}'::jsonb),
    ('cassava-leaf','Cassava Leaf',2,'DRAFT',false,NULL,'{}'::jsonb),
    ('hen-stew','Hen Stew',2,'DRAFT',false,NULL,'{}'::jsonb)
)
INSERT INTO catalog_products (slug, name, photo_menu_page, publication_status, requires_availability_approval, availability_message, metadata)
SELECT slug, name, page, status, approval, message, metadata FROM seed
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  photo_menu_page = EXCLUDED.photo_menu_page,
  publication_status = EXCLUDED.publication_status,
  requires_availability_approval = EXCLUDED.requires_availability_approval,
  availability_message = EXCLUDED.availability_message,
  metadata = EXCLUDED.metadata,
  updated_at = now();

WITH prices(tier, tray_size, price) AS (
  VALUES
    ('MIXED_MEAT','FULL',230.00::numeric),
    ('MIXED_MEAT','HALF',120.00::numeric),
    ('SEAFOOD','FULL',280.00::numeric),
    ('SEAFOOD','HALF',150.00::numeric)
)
INSERT INTO catalog_product_variants (product_id, tier, tray_size, price, is_active, metadata)
SELECT p.id, prices.tier, prices.tray_size, prices.price, false,
       '{"activation_blocker":"CONFIRM_DISH_TIER_ELIGIBILITY_AND_ALLERGENS"}'::jsonb
FROM catalog_products p CROSS JOIN prices
WHERE p.slug IN (
  'palm-butter','chicken-gravy','cabbage-stew','kidney-beans','potato-greens','beans-torboghee','okra-sauce','goat-pepper-soup',
  'collard-greens','palava-sauce','kittley-torborgee','fried-rice','pepper-crab','egusi-soup','cassava-leaf','hen-stew'
)
ON CONFLICT (product_id, tier, tray_size) DO UPDATE SET
  price = EXCLUDED.price,
  is_active = false,
  metadata = EXCLUDED.metadata,
  updated_at = now();

INSERT INTO catalog_checkout_rules (rule_key, rule_value) VALUES
  ('GLOBAL_MINIMUM', '{"amount":"160.00","currency":"USD","includes":["merchandise_after_discounts","shipping","tax","tip","gift_card_purchase"],"discount_floor_enforced":true}'::jsonb),
  ('HALF_TRAY_MINIMUM', '{"minimum_half_tray_units":2,"distinct_dishes_required":false,"owner_confirmation_required":true}'::jsonb),
  ('POTATO_GREENS_AVAILABILITY', '{"staff_approval_required_before_cart":true}'::jsonb)
ON CONFLICT (rule_key) DO UPDATE SET rule_value = EXCLUDED.rule_value, is_active = true, updated_at = now();

INSERT INTO shipping_profiles (code, carrier, description, ship_weekday, flat_rate, cutoff_timezone, cutoff_rule, destination_policy)
VALUES (
  'UPS_FROZEN_TUESDAY_FLAT', 'UPS', 'Frozen meals ship Tuesdays via UPS', 2, 50.00, 'America/Chicago', NULL,
  '{"countries":["US"],"exclude_states":["AK","HI"],"exclude_territories":true,"exclude_po_boxes":true,"exclude_military_addresses":true}'::jsonb
)
ON CONFLICT (code) DO UPDATE SET
  carrier = EXCLUDED.carrier,
  description = EXCLUDED.description,
  ship_weekday = EXCLUDED.ship_weekday,
  flat_rate = EXCLUDED.flat_rate,
  cutoff_timezone = EXCLUDED.cutoff_timezone,
  cutoff_rule = EXCLUDED.cutoff_rule,
  destination_policy = EXCLUDED.destination_policy,
  is_active = true;

INSERT INTO manual_payment_methods (
  code, display_name, verified_identifiers, customer_instructions, reconciliation_required,
  reserve_inventory_while_pending, reserve_capacity_while_pending, is_active
) VALUES
  (
    'ZELLE', 'Zelle',
    '{"phone_e164":"+13466257988","phone_display":"+1 (346) 625-7988","email":"fatuskitchen1@gmail.com"}'::jsonb,
    '["Send the exact checkout amount.","Include the FK order number in the memo.","Payment is not confirmed until staff verifies funds."]'::jsonb,
    true, false, false, true
  ),
  (
    'CASH_APP', 'Cash App',
    '{"cashtag":"$fatuskitchen"}'::jsonb,
    '["Send the exact checkout amount to $fatuskitchen.","Include the FK order number in the note.","Payment is not confirmed until staff verifies funds."]'::jsonb,
    true, false, false, true
  )
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  verified_identifiers = EXCLUDED.verified_identifiers,
  customer_instructions = EXCLUDED.customer_instructions,
  reconciliation_required = true,
  reserve_inventory_while_pending = false,
  reserve_capacity_while_pending = false,
  is_active = true,
  updated_at = now();

COMMIT;
