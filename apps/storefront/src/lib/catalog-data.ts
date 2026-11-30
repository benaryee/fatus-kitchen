import catalog from '@/data/generated/catalog.seed.json';
import culinary from '@/data/generated/culinary-nutrition-baselines.json';
import allergens from '@/data/generated/ingredient-allergen-baselines.json';
import type { ProteinCode, TrayTier } from '@fatu/domain';

const contentBySlug = new Map(catalog.productContent.map((item) => [item.slug, item]));
const culinaryBySlug = new Map(culinary.dishes.map((item) => [item.slug, item]));
const allergenBySlug = new Map(allergens.dishes.map((item) => [item.slug, item]));

export const dishes = catalog.products.map((product) => ({
  ...product,
  imageUrl: `/menu/${product.slug}.jpg`,
  content: contentBySlug.get(product.slug)!,
  culinary: culinaryBySlug.get(product.slug)!,
  allergen: allergenBySlug.get(product.slug)!,
}));

export type Dish = (typeof dishes)[number];
export const proteinsByTier: Record<TrayTier, Array<{ code: ProteinCode; label: string }>> = {
  MIXED_MEAT: catalog.proteinOptions
    .filter((item) => item.allowedTiers.includes('MIXED_MEAT'))
    .map((item) => ({ code: item.code as ProteinCode, label: item.label })),
  SEAFOOD: catalog.proteinOptions
    .filter((item) => item.allowedTiers.includes('SEAFOOD'))
    .map((item) => ({ code: item.code as ProteinCode, label: item.label })),
};
export const estimateDisclaimer = culinary.displayPolicy.requiredDisclaimer;
