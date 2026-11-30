import { CatalogClient } from '@/components/CatalogClient';
export default function Home() {
  const potatoGreensAvailable = process.env.NEXT_PUBLIC_POTATO_GREENS_AVAILABLE === 'true';
  return (
    <>
      <section className="hero">
        <p className="eyebrow">AUTHENTIC LIBERIAN FLAVORS</p>
        <h1>A Taste of Home, Shipped Frozen With Care</h1>
        <p>
          Choose Mixed Meat or Seafood in Full and Half trays. Every order has a strict $160 qualifying
          minimum.
        </p>
        <div className="shippingBanner">
          <strong>Tuesday UPS shipping · $50 flat rate</strong>
          <span>Sunday 12:00 PM Central cutoff</span>
        </div>
      </section>
      <CatalogClient potatoGreensAvailable={potatoGreensAvailable} />
    </>
  );
}
