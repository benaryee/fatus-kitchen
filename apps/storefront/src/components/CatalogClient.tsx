'use client';
import Link from 'next/link';
import { dishes } from '@/lib/catalog-data';
import { DishCard } from './DishCard';
import { useCart } from './CartProvider';
export function CatalogClient({ potatoGreensAvailable }: { potatoGreensAvailable: boolean }) {
  const { lines } = useCart();
  const units = lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <>
      <div className="catalogGrid">
        {dishes.map((dish) => (
          <DishCard key={dish.slug} dish={dish} potatoGreensAvailable={potatoGreensAvailable} />
        ))}
      </div>
      <Link className="floatingCart" href="/checkout" aria-label={`Checkout with ${units} items`}>
        Cart · {units} →
      </Link>
    </>
  );
}
