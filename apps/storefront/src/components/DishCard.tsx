'use client';
import Image from 'next/image';
import { useState } from 'react';
import { priceFor, type ProteinCode, type TraySize, type TrayTier } from '@fatu/domain';
import { proteinsByTier, type Dish } from '@/lib/catalog-data';
import { useCart } from './CartProvider';
import { NutritionPanel } from './NutritionPanel';
const money = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export function DishCard({ dish, potatoGreensAvailable }: { dish: Dish; potatoGreensAvailable: boolean }) {
  const [tier, setTier] = useState<TrayTier>('MIXED_MEAT');
  const [traySize, setTraySize] = useState<TraySize>('FULL');
  const [protein, setProtein] = useState<ProteinCode>('CHICKEN');
  const [quantity, setQuantity] = useState(1);
  const { addLine } = useCart();
  const unavailable = dish.slug === 'potato-greens' && !potatoGreensAvailable;
  function changeTier(next: TrayTier) {
    setTier(next);
    setProtein(proteinsByTier[next][0].code);
  }
  return (
    <article className="dishCard">
      <Image
        src={dish.imageUrl}
        alt={`${dish.name} prepared by Fatu's Kitchen`}
        width={1088}
        height={400}
        className="dishImage"
      />
      <div className="dishBody">
        <h2>{dish.name}</h2>
        <p>{dish.content.shortDescription}</p>
        {unavailable && (
          <div className="availability">
            Check availability first: contact Fatu’s Kitchen before ordering or paying.
          </div>
        )}
        <fieldset>
          <legend>Tray tier</legend>
          <div className="segmented">
            <button
              type="button"
              aria-pressed={tier === 'MIXED_MEAT'}
              onClick={() => changeTier('MIXED_MEAT')}
            >
              Mixed Meat
            </button>
            <button type="button" aria-pressed={tier === 'SEAFOOD'} onClick={() => changeTier('SEAFOOD')}>
              Seafood
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Tray size</legend>
          <div className="segmented">
            <button type="button" aria-pressed={traySize === 'FULL'} onClick={() => setTraySize('FULL')}>
              Full — {money(priceFor(tier, 'FULL'))}
            </button>
            <button type="button" aria-pressed={traySize === 'HALF'} onClick={() => setTraySize('HALF')}>
              Half — {money(priceFor(tier, 'HALF'))}
            </button>
          </div>
          {traySize === 'HALF' && (
            <p className="ruleNote">Half-tray orders require at least two half-tray items.</p>
          )}
        </fieldset>
        <label>
          Protein
          <select value={protein} onChange={(event) => setProtein(event.target.value as ProteinCode)}>
            {proteinsByTier[tier].map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantity
          <input
            type="number"
            min="1"
            max="20"
            value={quantity}
            onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
          />
        </label>
        <NutritionPanel dish={dish} />
        <button
          className="primary"
          type="button"
          disabled={unavailable}
          onClick={() =>
            addLine({
              productSlug: dish.slug,
              name: dish.name,
              imageUrl: dish.imageUrl,
              tier,
              traySize,
              quantity,
              selectedProteins: [protein],
            })
          }
        >
          {unavailable ? 'Availability required' : `Add ${money(priceFor(tier, traySize) * quantity)}`}
        </button>
      </div>
    </article>
  );
}
