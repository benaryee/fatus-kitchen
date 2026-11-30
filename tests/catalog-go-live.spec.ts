import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(resolve(root, 'config/catalog.seed.json'), 'utf8'));
const baselines = JSON.parse(
  readFileSync(resolve(root, 'config/ingredient-allergen-baselines.json'), 'utf8'),
);
const culinaryNutrition = JSON.parse(
  readFileSync(resolve(root, 'config/culinary-nutrition-baselines.json'), 'utf8'),
);

test('all 16 products and 64 generated variants are go-live ready', () => {
  assert.equal(catalog.publicationMode, 'GO_LIVE_READY');
  assert.equal(catalog.products.length, 16);
  assert.ok(
    catalog.products.every(
      (product: { publicationStatus: string }) => product.publicationStatus === 'ACTIVE',
    ),
  );
  assert.equal(catalog.variantGeneration.generatedVariantCount, 64);
  assert.equal(catalog.variantGeneration.generatedVariantsActive, true);
  assert.deepEqual(catalog.variantGeneration.activationRequires, []);
});

test('each active product has an extracted official menu image', () => {
  for (const product of catalog.products) {
    assert.ok(product.imageAsset, `${product.slug} needs an imageAsset`);
    assert.ok(existsSync(resolve(root, product.imageAsset)), `${product.slug} image is missing`);
  }
});

test('full and half tray container mappings and shipping cutoff are locked', () => {
  const full = catalog.traySpecifications.find((tray: { traySize: string }) => tray.traySize === 'FULL');
  const half = catalog.traySpecifications.find((tray: { traySize: string }) => tray.traySize === 'HALF');
  assert.equal(full.capacityFluidOunces, 120);
  assert.equal(half.capacityFluidOunces, 60);
  assert.equal(catalog.shipping.computedCutoffWeekday, 'SUNDAY');
  assert.equal(catalog.shipping.cutoffTimeLocal, '12:00');
  assert.equal(catalog.shipping.timezone, 'America/Chicago');
  assert.equal(catalog.shipping.holidayControls.adminToggleEnabled, true);
});

test('public baselines are live, admin-editable, and non-blocking', () => {
  assert.equal(baselines.status, 'LIVE_DEFAULT_EDITABLE_IN_ADMIN');
  assert.equal(baselines.blocksPublication, false);
  assert.equal(baselines.adminEditable, true);
  assert.equal(baselines.dishes.length, 16);
});

test('all products have ranged public-reference nutrition guidance and required disclaimer', () => {
  assert.equal(catalog.productContent.length, 16);
  assert.equal(culinaryNutrition.dishes.length, 16);
  assert.equal(culinaryNutrition.status, 'LIVE_PUBLIC_REFERENCE_GUIDANCE');
  assert.equal(culinaryNutrition.blocksPublication, false);
  assert.match(culinaryNutrition.displayPolicy.requiredDisclaimer, /Not laboratory-tested/);
  for (const dish of culinaryNutrition.dishes) {
    assert.ok(dish.proteinPairings.length > 0, `${dish.slug} needs protein pairings`);
    assert.ok(dish.traditionalIngredientFlavorProfile.length > 0, `${dish.slug} needs a flavor profile`);
    assert.ok(
      dish.nutritionEstimate.caloriesKcal.min < dish.nutritionEstimate.caloriesKcal.max,
      `${dish.slug} needs a calorie range`,
    );
  }
});
