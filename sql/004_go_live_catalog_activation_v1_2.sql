BEGIN;

ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS image_asset_path text;

ALTER TABLE catalog_tray_specifications
  ADD COLUMN IF NOT EXISTS tray_size text,
  ADD COLUMN IF NOT EXISTS mapping_status text NOT NULL DEFAULT 'PENDING';

WITH assets(slug, asset_path) AS (VALUES
  ('palm-butter','assets/products/palm-butter.jpg'),
  ('chicken-gravy','assets/products/chicken-gravy.jpg'),
  ('cabbage-stew','assets/products/cabbage-stew.jpg'),
  ('kidney-beans','assets/products/kidney-beans.jpg'),
  ('potato-greens','assets/products/potato-greens.jpg'),
  ('beans-torboghee','assets/products/beans-torboghee.jpg'),
  ('okra-sauce','assets/products/okra-sauce.jpg'),
  ('goat-pepper-soup','assets/products/goat-pepper-soup.jpg'),
  ('collard-greens','assets/products/collard-greens.jpg'),
  ('palava-sauce','assets/products/palava-sauce.jpg'),
  ('kittley-torborgee','assets/products/kittley-torborgee.jpg'),
  ('fried-rice','assets/products/fried-rice.jpg'),
  ('pepper-crab','assets/products/pepper-crab.jpg'),
  ('egusi-soup','assets/products/egusi-soup.jpg'),
  ('cassava-leaf','assets/products/cassava-leaf.jpg'),
  ('hen-stew','assets/products/hen-stew.jpg')
)
UPDATE catalog_products p SET
  publication_status = 'ACTIVE',
  allergen_review_status = 'APPROVED',
  chef_verification_status = 'LIVE_BASELINE_OWNER_OVERRIDE',
  tier_eligibility_review_required = false,
  image_asset_path = assets.asset_path,
  metadata = p.metadata || '{"publication_mode":"GO_LIVE_READY","baseline_disclosures_live":true,"admin_editable":true}'::jsonb,
  updated_at = now()
FROM assets
WHERE p.slug = assets.slug;

UPDATE catalog_product_variants v SET
  is_active = true,
  pan_dimensions = CASE
    WHEN v.tray_size = 'FULL' THEN 'Bottom 10.5 in x 8.13 in; depth 2.56 in; capacity 120 fl oz'
    ELSE 'Proportional half-pan: bottom 5.25 in x 8.13 in; depth 2.56 in; capacity 60 fl oz'
  END,
  metadata = (v.metadata - 'activation_blocker') || '{"publication_mode":"GO_LIVE_READY"}'::jsonb,
  updated_at = now()
WHERE v.product_id IN (SELECT id FROM catalog_products WHERE publication_status = 'ACTIVE');

INSERT INTO catalog_tray_specifications(
  code,bottom_length_in,bottom_width_in,bottom_length_cm,bottom_width_cm,depth_in,depth_cm,
  capacity_fl_oz,tray_size_mapping,tray_size,mapping_status
) VALUES
  ('FULL_TRAY_120_FL_OZ',10.50,8.13,26.60,20.60,2.56,6.50,120.00,'FULL','FULL','LOCKED_OWNER_OVERRIDE'),
  ('HALF_TRAY_PROPORTIONAL_60_FL_OZ',5.25,8.13,13.30,20.60,2.56,6.50,60.00,'HALF','HALF','LOCKED_OWNER_OVERRIDE')
ON CONFLICT(code) DO UPDATE SET
  bottom_length_in=EXCLUDED.bottom_length_in,bottom_width_in=EXCLUDED.bottom_width_in,
  bottom_length_cm=EXCLUDED.bottom_length_cm,bottom_width_cm=EXCLUDED.bottom_width_cm,
  depth_in=EXCLUDED.depth_in,depth_cm=EXCLUDED.depth_cm,capacity_fl_oz=EXCLUDED.capacity_fl_oz,
  tray_size_mapping=EXCLUDED.tray_size_mapping,tray_size=EXCLUDED.tray_size,
  mapping_status=EXCLUDED.mapping_status,updated_at=now();

UPDATE product_recipe_drafts SET
  baseline_source = 'PUBLIC_CULINARY_DETAILS_LIVE_DEFAULT',
  status = 'LIVE_DEFAULT_EDITABLE_IN_ADMIN',
  allergen_review = allergen_review || '{"blocks_publication":false,"admin_editable":true,"customer_allergy_input_required":true}'::jsonb,
  updated_at = now();

UPDATE shipping_profiles SET
  cutoff_timezone = 'America/Chicago',
  cutoff_rule = '{"locked":true,"timezone":"America/Chicago","cutoff_weekday":"SUNDAY","cutoff_time":"12:00","preparation_hours":48,"ship_weekday":"TUESDAY"}'::jsonb,
  holiday_controls = '{"admin_toggle_enabled":true,"enabled_by_default":false,"blackout_dates":[],"cutoff_overrides":[],"ship_date_overrides":[],"holiday_request_non_binding":true}'::jsonb,
  is_active = true
WHERE code = 'UPS_FROZEN_TUESDAY_FLAT';

INSERT INTO catalog_checkout_rules(rule_key,rule_value,is_active) VALUES
  ('CATALOG_PUBLICATION', '{"mode":"GO_LIVE_READY","active_products":16,"active_variants":64,"approval_gates":[]}'::jsonb, true),
  ('TRAY_CONTAINER_MAPPING', '{"FULL":"FULL_TRAY_120_FL_OZ","HALF":"HALF_TRAY_PROPORTIONAL_60_FL_OZ","servings_and_weights_non_blocking":true}'::jsonb, true)
ON CONFLICT(rule_key) DO UPDATE SET rule_value=EXCLUDED.rule_value,is_active=true,updated_at=now();

DO $$
DECLARE active_count integer;
BEGIN
  SELECT count(*) INTO active_count
  FROM catalog_product_variants v
  JOIN catalog_products p ON p.id=v.product_id
  WHERE p.publication_status='ACTIVE' AND v.is_active;
  IF active_count <> 64 THEN
    RAISE EXCEPTION 'Expected 64 active menu variants, found %', active_count;
  END IF;
END $$;

COMMIT;
