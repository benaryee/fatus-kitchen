import { CheckoutForm } from '@/components/CheckoutForm';
export default function CheckoutPage() {
  return (
    <>
      <section className="pageIntro">
        <p className="eyebrow">SECURE CHECKOUT</p>
        <h1>Complete your frozen Tuesday shipment</h1>
      </section>
      <CheckoutForm />
    </>
  );
}
