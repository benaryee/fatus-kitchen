BEGIN;

ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS supports_mixed_meat boolean NOT NULL DEFAULT true;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS supports_seafood boolean NOT NULL DEFAULT true;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS chef_verification_status text NOT NULL DEFAULT 'PENDING';

ALTER TABLE shipping_profiles ADD COLUMN IF NOT EXISTS multi_box_policy jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE shipping_profiles ADD COLUMN IF NOT EXISTS holiday_controls jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS catalog_protein_options (
  code text PRIMARY KEY,
  label text NOT NULL,
  allowed_tiers text[] NOT NULL,
  major_allergens text[] NOT NULL DEFAULT '{}',
  composition_status text NOT NULL DEFAULT 'CONFIRMED',
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS catalog_tray_specifications (
  code text PRIMARY KEY,
  bottom_length_in numeric(8,2) NOT NULL,
  bottom_width_in numeric(8,2) NOT NULL,
  bottom_length_cm numeric(8,2) NOT NULL,
  bottom_width_cm numeric(8,2) NOT NULL,
  depth_in numeric(8,2) NOT NULL,
  depth_cm numeric(8,2) NOT NULL,
  capacity_fl_oz numeric(8,2) NOT NULL,
  tray_size_mapping text NOT NULL DEFAULT 'PENDING_CHEF_CONFIRMATION',
  servings_min integer,
  servings_max integer,
  net_weight_oz numeric(8,2),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_recipe_drafts (
  product_id uuid PRIMARY KEY REFERENCES catalog_products(id) ON DELETE CASCADE,
  baseline_source text NOT NULL DEFAULT 'PUBLIC_CULINARY_DETAILS',
  draft_ingredients jsonb NOT NULL,
  allergen_review jsonb NOT NULL,
  chef_verified_at timestamptz,
  chef_verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'PENDING_CHEF_VERIFICATION',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_customer_inputs (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  allergy_input text NOT NULL CHECK (length(allergy_input) BETWEEN 1 AND 1000),
  special_instructions text CHECK (length(special_instructions) <= 2000),
  shipping_notes text CHECK (length(shipping_notes) <= 1000),
  holiday_request text CHECK (length(holiday_request) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS manual_payment_policies (
  policy_key text PRIMARY KEY,
  policy_value jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS kitchen_ticket_configs (
  config_key text PRIMARY KEY,
  config_value jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO catalog_protein_options(code,label,allowed_tiers,major_allergens,composition_status) VALUES
 ('CHICKEN','Chicken',ARRAY['MIXED_MEAT'],ARRAY[]::text[],'CONFIRMED'),
 ('GOAT','Goat',ARRAY['MIXED_MEAT'],ARRAY[]::text[],'CONFIRMED'),
 ('BEEF','Beef',ARRAY['MIXED_MEAT'],ARRAY[]::text[],'CONFIRMED'),
 ('MIXED_MEATS','Mixed Meats',ARRAY['MIXED_MEAT'],ARRAY[]::text[],'PENDING_CHEF_CONFIRMATION'),
 ('FISH','Fish',ARRAY['SEAFOOD'],ARRAY['FISH'],'CONFIRMED'),
 ('SMOKED_FISH','Smoked Fish',ARRAY['SEAFOOD'],ARRAY['FISH'],'CONFIRMED'),
 ('SHRIMP','Shrimp',ARRAY['SEAFOOD'],ARRAY['CRUSTACEAN_SHELLFISH'],'CONFIRMED'),
 ('CRAB','Crab',ARRAY['SEAFOOD'],ARRAY['CRUSTACEAN_SHELLFISH'],'CONFIRMED')
ON CONFLICT(code) DO UPDATE SET label=EXCLUDED.label,allowed_tiers=EXCLUDED.allowed_tiers,major_allergens=EXCLUDED.major_allergens,composition_status=EXCLUDED.composition_status,is_active=true,updated_at=now();

INSERT INTO catalog_tray_specifications(code,bottom_length_in,bottom_width_in,bottom_length_cm,bottom_width_cm,depth_in,depth_cm,capacity_fl_oz)
VALUES('ALUMINUM_TRAY_120_FL_OZ',10.50,8.13,26.60,20.60,2.56,6.50,120.00)
ON CONFLICT(code) DO UPDATE SET bottom_length_in=EXCLUDED.bottom_length_in,bottom_width_in=EXCLUDED.bottom_width_in,bottom_length_cm=EXCLUDED.bottom_length_cm,bottom_width_cm=EXCLUDED.bottom_width_cm,depth_in=EXCLUDED.depth_in,depth_cm=EXCLUDED.depth_cm,capacity_fl_oz=EXCLUDED.capacity_fl_oz,updated_at=now();

UPDATE catalog_products SET supports_mixed_meat=true,supports_seafood=true,tier_eligibility_review_required=false,chef_verification_status='PENDING',updated_at=now()
WHERE slug IN ('palm-butter','chicken-gravy','cabbage-stew','kidney-beans','potato-greens','beans-torboghee','okra-sauce','goat-pepper-soup','collard-greens','palava-sauce','kittley-torborgee','fried-rice','pepper-crab','egusi-soup','cassava-leaf','hen-stew');

WITH recipe(slug,ingredients,signals) AS (VALUES
 ('palm-butter','["palm fruit concentrate","onion","hot pepper","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE"}'::jsonb),
 ('chicken-gravy','["chicken or selected seafood","tomato","peppers","onion","garlic","stock or bouillon","oil"]'::jsonb,'{"FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT","SOY":"POSSIBLE","WHEAT":"POSSIBLE"}'::jsonb),
 ('cabbage-stew','["cabbage","tomato","onion","pepper","oil","stock or bouillon","selected meat or seafood"]'::jsonb,'{"FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT","SOY":"POSSIBLE","WHEAT":"POSSIBLE"}'::jsonb),
 ('kidney-beans','["kidney beans","onion","tomato","pepper","oil","stock or bouillon","selected meat or seafood"]'::jsonb,'{"FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT","SOY":"POSSIBLE","WHEAT":"POSSIBLE"}'::jsonb),
 ('potato-greens','["sweet potato leaves","oil","onion","pepper","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE"}'::jsonb),
 ('beans-torboghee','["beans or cowpeas","palm oil","country soda","pepper","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE"}'::jsonb),
 ('okra-sauce','["okra","onion","pepper","oil","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE"}'::jsonb),
 ('goat-pepper-soup','["goat or selected seafood","hot pepper","onion","garlic","ginger or spices","stock"]'::jsonb,'{"FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT"}'::jsonb),
 ('collard-greens','["collard greens","onion","pepper","oil","selected meat or seafood"]'::jsonb,'{"FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT","PEANUT":"UNKNOWN","TREE_NUT":"UNKNOWN"}'::jsonb),
 ('palava-sauce','["greens","palm oil","onion","tomato","pepper","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE","PEANUT":"POSSIBLE_IN_PUBLIC_VARIANTS"}'::jsonb),
 ('kittley-torborgee','["pea eggplant","pepper","country soda","onion","palm oil","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE"}'::jsonb),
 ('fried-rice','["rice","vegetables","oil","seasoning","selected meat or seafood"]'::jsonb,'{"EGG":"POSSIBLE","FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT","SOY":"POSSIBLE","WHEAT":"POSSIBLE","SESAME":"UNKNOWN"}'::jsonb),
 ('pepper-crab','["crab","hot pepper","garlic","spices","citrus or vinegar","oil"]'::jsonb,'{"CRUSTACEAN_SHELLFISH":"EXPECTED_MANDATORY_LABEL","FISH":"POSSIBLE_CROSS_CONTACT"}'::jsonb),
 ('egusi-soup','["egusi melon seed","greens","palm oil","onion","pepper","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE","PEANUT":"REVIEW_REQUIRED","TREE_NUT":"REVIEW_REQUIRED"}'::jsonb),
 ('cassava-leaf','["cassava leaves","palm oil","onion","pepper","selected meat or seafood"]'::jsonb,'{"FISH":"POSSIBLE","CRUSTACEAN_SHELLFISH":"POSSIBLE","PEANUT":"POSSIBLE_IN_PUBLIC_VARIANTS"}'::jsonb),
 ('hen-stew','["hen or selected seafood","tomato","onion","peppers","garlic","oil","stock"]'::jsonb,'{"FISH":"OPTION_DEPENDENT","CRUSTACEAN_SHELLFISH":"OPTION_DEPENDENT"}'::jsonb)
)
INSERT INTO product_recipe_drafts(product_id,draft_ingredients,allergen_review)
SELECT p.id,recipe.ingredients,jsonb_build_object('review_all',ARRAY['MILK','EGG','FISH','CRUSTACEAN_SHELLFISH','TREE_NUT','PEANUT','WHEAT','SOY','SESAME'],'public_baseline_signals',recipe.signals,'default','UNKNOWN_PENDING_CHEF_VERIFICATION')
FROM recipe JOIN catalog_products p ON p.slug=recipe.slug
ON CONFLICT(product_id) DO UPDATE SET draft_ingredients=EXCLUDED.draft_ingredients,allergen_review=EXCLUDED.allergen_review,status='PENDING_CHEF_VERIFICATION',chef_verified_at=NULL,chef_verified_by=NULL,updated_at=now();

UPDATE shipping_profiles SET
 cutoff_rule='{"timezone":"America/Chicago","cutoff_time":"12:00","computed_cutoff_weekday":"SUNDAY","preparation_hours":48,"ship_weekday":"TUESDAY"}'::jsonb,
 holiday_controls='{"blackout_dates":[],"cutoff_overrides":[],"ship_date_overrides":[],"holiday_request_non_binding":true}'::jsonb,
 multi_box_policy='{"base_rate":"50.00","automatic_surcharge_enabled":false,"box_count_threshold":null,"weight_threshold":null,"oversize_threshold":null}'::jsonb,
 flat_rate=50.00,is_active=true
WHERE code='UPS_FROZEN_TUESDAY_FLAT';

INSERT INTO manual_payment_policies(policy_key,policy_value) VALUES
 ('EXPIRATION','{"unclaimed_minutes":240,"warning_minutes":120,"claimed_review_minutes":1440,"reserve_inventory":false,"reserve_capacity":false}'::jsonb),
 ('UNDERPAYMENT','{"status":"UNDERPAID_PENDING_RESOLUTION","resolution_minutes":1440,"reserve_capacity":false,"queue_kitchen":false}'::jsonb),
 ('OVERPAYMENT','{"status":"PAYMENT_CONFIRMED_OVERPAYMENT_REVIEW","may_confirm_when_required_amount_verified":true,"disposition_required":["REFUND","DOCUMENTED_CREDIT"]}'::jsonb)
ON CONFLICT(policy_key) DO UPDATE SET policy_value=EXCLUDED.policy_value,is_active=true,updated_at=now();

INSERT INTO kitchen_ticket_configs(config_key,config_value) VALUES
 ('CUSTOMER_INPUTS','{"print":["allergy_input","special_instructions","shipping_notes","holiday_request"],"allergy_banner":"PROMINENT_RED_OR_MONOCHROME_ALERT"}'::jsonb),
 ('ITEM_DETAILS','{"print":["dish","tier","tray_size","quantity","selected_proteins","add_ons","heat_level","batch_lots"]}'::jsonb)
ON CONFLICT(config_key) DO UPDATE SET config_value=EXCLUDED.config_value,is_active=true,updated_at=now();

UPDATE manual_payment_methods SET verified_identifiers='{"phone_e164":"+13466257988","phone_display":"+1 (346) 625-7988","email":"fatuskitchen1@gmail.com","qr_asset_status":"PENDING_OWNER_UPLOAD"}'::jsonb,updated_at=now() WHERE code='ZELLE';
UPDATE manual_payment_methods SET verified_identifiers='{"cashtag":"$fatuskitchen","qr_asset_status":"PENDING_OWNER_UPLOAD","payment_url_status":"PENDING_OWNER_VERIFICATION"}'::jsonb,updated_at=now() WHERE code='CASH_APP';

COMMIT;
