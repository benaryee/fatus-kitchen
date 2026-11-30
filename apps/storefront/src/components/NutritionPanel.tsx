import { estimateDisclaimer, type Dish } from '@/lib/catalog-data';
function range(value: { min: number; max: number }, unit: string) {
  return `${value.min}–${value.max}${unit}`;
}
export function NutritionPanel({ dish }: { dish: Dish }) {
  const n = dish.culinary.nutritionEstimate;
  const signals = Object.entries(dish.allergen.publicBaselineSignals ?? {});
  return (
    <details className="details">
      <summary>Ingredients, allergens & approximate nutrition</summary>
      <div className="detailsBody">
        <p>
          <strong>Traditional flavor baseline:</strong>{' '}
          {dish.culinary.traditionalIngredientFlavorProfile.join(', ')}.
        </p>
        <p>
          <strong>Common protein pairings:</strong> {dish.culinary.proteinPairings.join(', ')}.
        </p>
        <div className="nutritionGrid">
          <span>{range(n.caloriesKcal, ' kcal')}</span>
          <span>{range(n.proteinG, 'g')} protein</span>
          <span>{range(n.carbohydrateG, 'g')} carbs</span>
          <span>{range(n.fatG, 'g')} fat</span>
          <span>{range(n.fiberG, 'g')} fiber</span>
          <span>{range(n.sodiumMg, 'mg')} sodium</span>
        </div>
        <div className="allergenAlert">
          <strong>Allergen review:</strong>{' '}
          {signals.length
            ? signals
                .map(
                  ([name, status]) => `${name.replaceAll('_', ' ')}: ${String(status).replaceAll('_', ' ')}`,
                )
                .join(' • ')
            : 'Recipe and cross-contact review required.'}
        </div>
        <p className="finePrint">
          {estimateDisclaimer} Review the allergen notice and complete the required Allergy Information field
          at checkout.
        </p>
      </div>
    </details>
  );
}
