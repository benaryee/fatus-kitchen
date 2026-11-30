import { KitchenDashboard } from '@/components/KitchenDashboard';
export const metadata = { robots: { index: false, follow: false } };
export default function KitchenPage() {
  return (
    <>
      <section className="pageIntro">
        <p className="eyebrow">KITCHEN OPERATIONS</p>
        <h1>Paid order production queue</h1>
      </section>
      <KitchenDashboard />
    </>
  );
}
