import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const dataTarget = resolve(root, 'apps/storefront/src/data/generated');
const imageTarget = resolve(root, 'apps/storefront/public/menu');
mkdirSync(dataTarget, { recursive: true });
mkdirSync(imageTarget, { recursive: true });
for (const file of [
  'catalog.seed.json',
  'culinary-nutrition-baselines.json',
  'ingredient-allergen-baselines.json',
  'checkout-kitchen-ux-copy.json',
])
  cpSync(resolve(root, 'config', file), resolve(dataTarget, file));
cpSync(resolve(root, 'assets/products'), imageTarget, { recursive: true, force: true });
console.log('Catalog configuration and 16 official menu images synchronized.');
