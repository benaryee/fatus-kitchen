BEGIN;

ALTER TABLE catalog_products
  ADD COLUMN IF NOT EXISTS short_description text,
  ADD COLUMN IF NOT EXISTS long_description text;

WITH content(slug,short_description,long_description) AS (VALUES
 ('palm-butter','A rich Liberian palm-fruit stew layered with savory meat or seafood and adjustable pepper heat.','Creamy palm-fruit sauce is slowly simmered with aromatics and selected protein for a deeply savory, earthy Liberian favorite.'),
 ('chicken-gravy','Liberian-style tomato and pepper gravy with aromatic herbs and selected protein.','A glossy, savory gravy built from tomato, peppers, onion, garlic and warming aromatics.'),
 ('cabbage-stew','Tender cabbage and savory protein simmered in a seasoned tomato-forward Liberian stew.','Cabbage, tomato, onion and aromatics cook down with selected meat or seafood into a satisfying stew.'),
 ('kidney-beans','Hearty kidney beans in a thick, savory pepper-and-onion gravy with optional smoked depth.','Creamy beans are simmered with tomato, onion, garlic, pepper and selected protein.'),
 ('potato-greens','Sweet potato leaves slow-cooked with red palm oil, savory protein and bold Liberian seasoning.','Fresh potato greens are cooked with palm oil, aromatics and selected protein; availability must be confirmed before ordering.'),
 ('beans-torboghee','A bold Liberian bean stew with palm-oil richness, pepper heat and smoky savory flavor.','Beans are slowly cooked with torboghee-style palm oil, onion, pepper and selected proteins.'),
 ('okra-sauce','Silky Liberian okra sauce with savory stock, aromatic pepper and selected meat or seafood.','Okra creates a naturally thick sauce enriched with onion, pepper, oil and selected protein.'),
 ('goat-pepper-soup','Aromatic Liberian pepper broth with tender protein, warming spices and adjustable heat.','A light but deeply seasoned broth of onion, garlic, ginger, spices and pepper surrounds tender selected protein.'),
 ('collard-greens','Slow-braised collard greens with savory protein, aromatic onion and Liberian pepper warmth.','Tender collard greens are braised with oil, onion, seasoning and selected protein.'),
 ('palava-sauce','Leafy Liberian palava sauce with palm-oil richness and savory meat or seafood.','Traditional greens cook down with red palm oil, onion, pepper and selected protein.'),
 ('kittley-torborgee','Bold bitterball torboghee with fermented-palm character, smoky protein and pepper heat.','Kittley or bitterball eggplant is cooked with torboghee-style palm oil, aromatics and selected proteins.'),
 ('fried-rice','Colorful Liberian-style fried rice with vegetables, savory seasoning and selected protein.','Rice is wok-fried with vegetables, onion, garlic, seasoning and selected protein.'),
 ('pepper-crab','Sweet crab coated in a bright, garlicky and spicy Liberian-style seasoning.','Crab is seasoned with pepper, garlic, aromatic spices and bright acidity.'),
 ('egusi-soup','Thick, nutty-seed soup with leafy greens, palm-oil richness and savory selected protein.','Ground egusi melon seed creates a rich body around greens, pepper, aromatics and selected protein.'),
 ('cassava-leaf','Deep-green cassava leaf stew slow-cooked with palm oil, smoky protein and Liberian seasoning.','Finely prepared cassava leaves are simmered with palm oil, aromatics and selected proteins.'),
 ('hen-stew','Slow-simmered tomato-and-pepper stew with tender hen or selected protein and aromatic seasoning.','A rich Liberian-style stew of tomato, onion, peppers, garlic and stock surrounds tender selected protein.')
)
UPDATE catalog_products p SET
 short_description=content.short_description,
 long_description=content.long_description,
 metadata=p.metadata||'{"culinary_content_status":"LIVE_PUBLIC_REFERENCE_GUIDANCE","nutrition_estimate_display":"RANGE_WITH_REQUIRED_DISCLAIMER"}'::jsonb,
 updated_at=now()
FROM content WHERE p.slug=content.slug;

CREATE TABLE IF NOT EXISTS catalog_culinary_nutrition_baselines (
  product_id uuid PRIMARY KEY REFERENCES catalog_products(id) ON DELETE CASCADE,
  protein_pairings jsonb NOT NULL,
  ingredient_flavor_profile jsonb NOT NULL,
  flavor_description text NOT NULL,
  nutrition_estimate jsonb NOT NULL,
  serving_basis text NOT NULL,
  required_disclaimer text NOT NULL,
  source_status text NOT NULL DEFAULT 'LIVE_PUBLIC_REFERENCE_GUIDANCE',
  admin_editable boolean NOT NULL DEFAULT true,
  blocks_publication boolean NOT NULL DEFAULT false,
  source_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

WITH baseline(slug,pairings,profile,flavor,nutrition,sources) AS (VALUES
 ('palm-butter','["beef","goat","chicken","smoked or dried fish","shrimp","crab"]'::jsonb,'["palm fruit cream","red palm oil","onion","garlic","hot pepper","stock or bouillon"]'::jsonb,'Rich, earthy and deeply savory palm-fruit stew with smoky protein notes and adjustable heat.','{"caloriesKcal":{"min":400,"max":550},"proteinG":{"min":25,"max":40},"carbohydrateG":{"min":10,"max":20},"fatG":{"min":28,"max":40},"fiberG":{"min":2,"max":5},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://liberiantribune.com/recipe/palm-butter-soup","https://fdc.nal.usda.gov/"]'::jsonb),
 ('chicken-gravy','["chicken","beef","fish","shrimp","crab"]'::jsonb,'["tomato","bell pepper","onion","garlic","ginger","hot pepper","herbs","stock or bouillon","oil"]'::jsonb,'Glossy tomato-and-pepper gravy with aromatic garlic and ginger, savory stock and adjustable heat.','{"caloriesKcal":{"min":300,"max":450},"proteinG":{"min":25,"max":40},"carbohydrateG":{"min":12,"max":25},"fatG":{"min":15,"max":28},"fiberG":{"min":2,"max":5},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://africanvibes.com/recipe/liberian-chicken-gravy/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('cabbage-stew','["beef","chicken","goat","smoked fish","shrimp"]'::jsonb,'["cabbage","tomato","onion","garlic","ginger","hot pepper","oil","stock or bouillon"]'::jsonb,'Tender cabbage in a tomato-forward savory stew with gentle sweetness and pepper heat.','{"caloriesKcal":{"min":250,"max":400},"proteinG":{"min":20,"max":35},"carbohydrateG":{"min":12,"max":25},"fatG":{"min":12,"max":25},"fiberG":{"min":3,"max":6},"sodiumMg":{"min":400,"max":900}}'::jsonb,'["https://bakukitchen.com/cabbage-stew/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('kidney-beans','["beef","chicken","smoked turkey or meat","smoked or dried fish"]'::jsonb,'["kidney beans","tomato paste","onion","garlic","hot pepper","oil","stock or bouillon"]'::jsonb,'Hearty beans in a thick red pepper-and-onion gravy with savory smoked-protein depth.','{"caloriesKcal":{"min":300,"max":450},"proteinG":{"min":15,"max":30},"carbohydrateG":{"min":35,"max":55},"fatG":{"min":8,"max":20},"fiberG":{"min":8,"max":14},"sodiumMg":{"min":400,"max":900}}'::jsonb,'["https://afrifoodnetwork.com/dishes-waiting/fried-kidney-beans/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('potato-greens','["beef","goat","chicken","smoked or dried fish","shrimp","crab"]'::jsonb,'["sweet potato leaves","red palm oil","onion","hot pepper","stock or bouillon"]'::jsonb,'Slow-cooked greens with earthy red palm oil, smoky protein and a bold savory-pepper finish.','{"caloriesKcal":{"min":320,"max":500},"proteinG":{"min":20,"max":35},"carbohydrateG":{"min":10,"max":25},"fatG":{"min":22,"max":36},"fiberG":{"min":4,"max":8},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://www.liberiantribune.com/recipes","https://fdc.nal.usda.gov/"]'::jsonb),
 ('beans-torboghee','["dried or smoked meat","beef","chicken","smoked or dried fish","shrimp or crayfish"]'::jsonb,'["beans or red cowpeas","fermented or red palm oil","country soda or potash","onion","hot pepper"]'::jsonb,'Thick, intensely savory bean stew with fermented-palm character and pepper heat.','{"caloriesKcal":{"min":350,"max":550},"proteinG":{"min":18,"max":32},"carbohydrateG":{"min":35,"max":55},"fatG":{"min":18,"max":35},"fiberG":{"min":8,"max":14},"sodiumMg":{"min":450,"max":1000}}'::jsonb,'["https://www.okrapantry.com/2021/04/21/liberian-beans-torborgee/","https://afrifoodnetwork.com/dishes-waiting/beans-torborgee/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('okra-sauce','["beef","goat","chicken","smoked or dried fish","shrimp","crab"]'::jsonb,'["okra","onion","hot pepper","red palm or vegetable oil","stock or bouillon"]'::jsonb,'Silky okra sauce with savory stock, palm-oil richness and smoky meat or seafood notes.','{"caloriesKcal":{"min":250,"max":420},"proteinG":{"min":18,"max":32},"carbohydrateG":{"min":12,"max":25},"fatG":{"min":15,"max":28},"fiberG":{"min":4,"max":8},"sodiumMg":{"min":450,"max":900}}'::jsonb,'["https://www.okrapantry.com/2024/09/28/experience-the-flavors-of-liberia-freshly-prepared-and-shipped-right-to-your-door/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('goat-pepper-soup','["goat","chicken","fish or seafood adaptation"]'::jsonb,'["goat or selected protein","hot pepper","onion","garlic","ginger","aromatic spices","broth"]'::jsonb,'Light but deeply aromatic broth with tender protein, warming spices and pronounced heat.','{"caloriesKcal":{"min":180,"max":320},"proteinG":{"min":25,"max":40},"carbohydrateG":{"min":5,"max":15},"fatG":{"min":6,"max":18},"fiberG":{"min":1,"max":3},"sodiumMg":{"min":500,"max":1100}}'::jsonb,'["https://bakukitchen.com/pepper-soup/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('collard-greens','["beef","chicken","goat","smoked fish","shrimp"]'::jsonb,'["collard greens","red palm or vegetable oil","onion","hot pepper","stock or bouillon"]'::jsonb,'Slow-braised greens with earthy, smoky and savory notes.','{"caloriesKcal":{"min":250,"max":420},"proteinG":{"min":18,"max":32},"carbohydrateG":{"min":10,"max":25},"fatG":{"min":15,"max":28},"fiberG":{"min":5,"max":9},"sodiumMg":{"min":450,"max":900}}'::jsonb,'["https://www.cooks.com/rec/sch/0,1-0,liberian,FF.html","https://fdc.nal.usda.gov/"]'::jsonb),
 ('palava-sauce','["beef","goat","chicken","smoked fish","shrimp","crab"]'::jsonb,'["jute or leafy greens","red palm oil","onion","tomato","hot pepper","okra or peanut in some variations"]'::jsonb,'Glossy leafy-green sauce with palm-oil richness, savory protein and pepper warmth.','{"caloriesKcal":{"min":350,"max":550},"proteinG":{"min":20,"max":35},"carbohydrateG":{"min":15,"max":30},"fatG":{"min":22,"max":38},"fiberG":{"min":5,"max":10},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://www.okrapantry.com/2024/10/08/savoring-lib-the-flavors-of-palava-sauce-soup/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('kittley-torborgee','["beef","chicken","smoked meat","smoked or dried fish","shrimp","crab"]'::jsonb,'["kittley or bitterball eggplant","fermented or red palm oil","country soda or potash","onion","hot pepper"]'::jsonb,'Bold bitterball stew with pungent fermented-palm depth, smoky protein and assertive heat.','{"caloriesKcal":{"min":300,"max":500},"proteinG":{"min":20,"max":35},"carbohydrateG":{"min":12,"max":25},"fatG":{"min":20,"max":35},"fiberG":{"min":4,"max":8},"sodiumMg":{"min":450,"max":1000}}'::jsonb,'["https://www.okrapantry.com/2022/01/05/liberian-kittley-torborgee/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('fried-rice','["chicken","beef","shrimp","egg in some preparations"]'::jsonb,'["rice","mixed vegetables","onion","garlic","oil","soy sauce or seasoning","hot pepper"]'::jsonb,'Savory fried rice with vegetables, aromatic seasoning and adjustable heat.','{"caloriesKcal":{"min":350,"max":500},"proteinG":{"min":12,"max":25},"carbohydrateG":{"min":45,"max":70},"fatG":{"min":12,"max":25},"fiberG":{"min":2,"max":6},"sodiumMg":{"min":500,"max":1100}}'::jsonb,'["https://liberiantribune.com/recipe/check-rice","https://fdc.nal.usda.gov/"]'::jsonb),
 ('pepper-crab','["crab","shrimp as optional seafood companion"]'::jsonb,'["crab","hot pepper","garlic","paprika or cayenne","spices","lemon or vinegar","oil"]'::jsonb,'Sweet crab with bright, garlicky, spicy seasoning and citrusy acidity.','{"caloriesKcal":{"min":220,"max":380},"proteinG":{"min":25,"max":40},"carbohydrateG":{"min":5,"max":18},"fatG":{"min":8,"max":22},"fiberG":{"min":1,"max":3},"sodiumMg":{"min":600,"max":1200}}'::jsonb,'["https://www.okrapantry.com/2024/04/23/liberian-style-spicy-seasoned-crab/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('egusi-soup','["beef","goat","chicken","smoked fish","shrimp or crayfish"]'::jsonb,'["ground egusi melon seed","leafy greens","red palm oil","onion","hot pepper","stock or bouillon"]'::jsonb,'Thick, nutty-seed soup with greens, palm-oil richness and savory protein.','{"caloriesKcal":{"min":400,"max":600},"proteinG":{"min":20,"max":35},"carbohydrateG":{"min":12,"max":30},"fatG":{"min":30,"max":45},"fiberG":{"min":4,"max":8},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://www.liberiantribune.com/recipes","https://fdc.nal.usda.gov/"]'::jsonb),
 ('cassava-leaf','["beef","goat","chicken","smoked or dried fish","shrimp","crab"]'::jsonb,'["pounded cassava leaves","red palm oil","onion","hot pepper","stock or bouillon","peanut in some variations"]'::jsonb,'Deep-green leaf stew with earthy palm oil, smoky protein and concentrated savory flavor.','{"caloriesKcal":{"min":350,"max":550},"proteinG":{"min":20,"max":35},"carbohydrateG":{"min":15,"max":30},"fatG":{"min":25,"max":40},"fiberG":{"min":4,"max":8},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://www.okrapantry.com/2021/02/27/liberian-cassava-leaf-dish/","https://fdc.nal.usda.gov/"]'::jsonb),
 ('hen-stew','["hen or chicken","fish","shrimp","crab"]'::jsonb,'["hen or selected protein","tomato","onion","bell pepper","hot pepper","garlic","oil","stock or bouillon"]'::jsonb,'Slow-simmered tomato-and-pepper stew with tender poultry and aromatic seasoning.','{"caloriesKcal":{"min":300,"max":450},"proteinG":{"min":25,"max":40},"carbohydrateG":{"min":10,"max":25},"fatG":{"min":15,"max":28},"fiberG":{"min":2,"max":5},"sodiumMg":{"min":500,"max":1000}}'::jsonb,'["https://fdc.nal.usda.gov/"]'::jsonb)
)
INSERT INTO catalog_culinary_nutrition_baselines(
 product_id,protein_pairings,ingredient_flavor_profile,flavor_description,nutrition_estimate,
 serving_basis,required_disclaimer,source_urls
)
SELECT p.id,b.pairings,b.profile,b.flavor,b.nutrition,
 'Approximately 1 cup prepared; weight varies by dish. Separate rice, fufu, dumboy and other sides are excluded.',
 'Approximate public-reference estimate for general guidance only. Not laboratory-tested and not a Nutrition Facts label. Actual values vary by recipe, protein, oil, seasoning, portion and preparation.',
 b.sources
FROM baseline b JOIN catalog_products p ON p.slug=b.slug
ON CONFLICT(product_id) DO UPDATE SET
 protein_pairings=EXCLUDED.protein_pairings,
 ingredient_flavor_profile=EXCLUDED.ingredient_flavor_profile,
 flavor_description=EXCLUDED.flavor_description,
 nutrition_estimate=EXCLUDED.nutrition_estimate,
 serving_basis=EXCLUDED.serving_basis,
 required_disclaimer=EXCLUDED.required_disclaimer,
 source_status='LIVE_PUBLIC_REFERENCE_GUIDANCE',
 admin_editable=true,
 blocks_publication=false,
 source_urls=EXCLUDED.source_urls,
 updated_at=now();

ALTER TABLE order_customer_inputs
  ADD COLUMN IF NOT EXISTS kitchen_review_status text NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS kitchen_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS kitchen_reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL;

DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='order_customer_inputs_kitchen_review_status_check' AND conrelid='order_customer_inputs'::regclass) THEN
  ALTER TABLE order_customer_inputs ADD CONSTRAINT order_customer_inputs_kitchen_review_status_check
   CHECK (kitchen_review_status IN ('NOT_REQUIRED','PENDING_REVIEW','REVIEWED','CANNOT_FULFILL','CUSTOMER_CONTACT_REQUIRED'));
 END IF;
END $$;

CREATE INDEX IF NOT EXISTS order_customer_inputs_pending_kitchen_review_idx
 ON order_customer_inputs(kitchen_review_status)
 WHERE kitchen_review_status IN ('PENDING_REVIEW','CUSTOMER_CONTACT_REQUIRED');

INSERT INTO catalog_checkout_rules(rule_key,rule_value,is_active) VALUES
 ('CUSTOMER_KITCHEN_COMMENTS','{"field":"specialInstructions","label":"Made to Your Satisfaction — Kitchen Comments","max_characters":2000,"optional":true,"kitchen_review_required_when_present":true,"allergy_field_remains_separate_and_required":true,"queue_payload_field":"customerPreferences"}'::jsonb,true),
 ('NUTRITION_ESTIMATE_DISPLAY','{"status":"LIVE_PUBLIC_REFERENCE_GUIDANCE","range_only":true,"serving_basis":"approximately 1 cup prepared","required_disclaimer":true,"not_laboratory_tested":true,"not_nutrition_facts_label":true,"blocks_publication":false}'::jsonb,true)
ON CONFLICT(rule_key) DO UPDATE SET rule_value=EXCLUDED.rule_value,is_active=true,updated_at=now();

INSERT INTO kitchen_ticket_configs(config_key,config_value,is_active) VALUES
 ('MADE_TO_YOUR_SATISFACTION','{"heading":"MADE TO YOUR SATISFACTION — CUSTOMER KITCHEN COMMENTS","review_marker":"KITCHEN REVIEW REQUIRED","print_after_allergy_alert":true,"empty_text":"No optional kitchen comments provided.","fields":["special_instructions","shipping_notes","holiday_request"]}'::jsonb,true),
 ('ALLERGY_ALERT','{"heading":"!!! ALLERGY ALERT — REQUIRED FIELD !!!","priority":"CRITICAL","must_not_merge_into_optional_comments":true,"field":"allergy_input"}'::jsonb,true)
ON CONFLICT(config_key) DO UPDATE SET config_value=EXCLUDED.config_value,is_active=true,updated_at=now();

COMMIT;
